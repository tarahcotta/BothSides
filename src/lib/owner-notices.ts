import { createHmac, timingSafeEqual } from "crypto"
import { after } from "next/server"
import type { Payload } from "payload"
import { REPORT_REASONS } from "./moderation"
import {
  caseReportedEmail,
  moderationEmail,
  replyEditedEmail,
  replyPublishedEmail,
  reviewerAnsweredEmail,
  type ModerationChange,
  type RenderedEmail,
} from "./notice-emails"
import { noticesFrom, sendEmail } from "./send-email"
import { siteUrl } from "./site-url"
import {
  TIMELINE_EVENT_LABELS,
  formatTimelineDate,
  isTimelineEventType,
  type TimelineDate,
} from "./timeline-rules"

/**
 * Emails to a business owner when something happens to one of their cases:
 * the reviewer replies, edits their reply or answers a record/date question;
 * someone reports the case; a moderator hides, takes down or restores.
 *
 * Collection hooks call `notifyOwner`. It never blocks or fails the action
 * that triggered it: the work runs after the response is sent (Next's
 * `after`), and any error is logged and recorded in `owner-notices`.
 *
 * BothSides is on Resend's free plan (100 emails a day, 3,000 a month,
 * shared with sign-in codes), so notices are rate-limited three ways:
 * - per case: at most one "reviewer answered" and one "reviewer edited"
 *   email an hour, and one "reported" email every 12 hours;
 * - per owner: reviewer emails can be turned off (users.reviewerEmails);
 * - site-wide: daily and monthly caps that leave room for sign-in codes.
 *   Reviewer emails stop first; moderation emails have a little more room.
 */

export type NoticeEvent =
  | { kind: "reply-published"; caseId: string | number }
  | { kind: "reply-edited"; caseId: string | number }
  | {
      kind: "reviewer-answer"
      caseId: string | number
      answer: "confirmed" | "disputed"
      record?: { fileId: string | number }
      date?: { eventId: string; date: string }
    }
  | { kind: "case-reported"; caseId: string | number; reason: string }
  | {
      kind: "moderation"
      caseId: string | number
      caseHidden?: boolean
      caseRestored?: boolean
      filesRemoved?: (string | number)[]
      filesRestored?: (string | number)[]
    }

export type NoticeKind = NoticeEvent["kind"]

/** Kinds the owner can turn off. Moderation notices always go out. */
const REVIEWER_KINDS: ReadonlySet<NoticeKind> = new Set([
  "reply-published",
  "reply-edited",
  "reviewer-answer",
])

const HOUR = 60 * 60 * 1000

/** Per-case throttles: one email per group per window. */
const THROTTLES: Partial<Record<NoticeKind, { group: string; windowMs: number }>> = {
  "reply-edited": { group: "reviewer-edit", windowMs: HOUR },
  "reviewer-answer": { group: "reviewer-answer", windowMs: HOUR },
  "case-reported": { group: "reported", windowMs: 12 * HOUR },
}

const envNumber = (name: string, fallback: number) => {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

/**
 * Site-wide caps on notices sent. Resend's free plan allows 100 a day and
 * 3,000 a month in total; these leave the rest for sign-in codes.
 */
export function noticeCaps() {
  const daily = envNumber("NOTICE_DAILY_CAP", 60)
  const monthly = envNumber("NOTICE_MONTHLY_CAP", 2000)
  return {
    moderation: { daily, monthly },
    // Reviewer emails stop at two-thirds, so moderation emails still fit.
    reviewer: { daily: Math.floor((daily * 2) / 3), monthly: Math.floor((monthly * 2) / 3) },
  }
}

const idOf = (value: unknown) =>
  value && typeof value === "object"
    ? (value as { id: string | number }).id
    : (value as string | number | null | undefined)

// ---------------------------------------------------------------------------
// Turning reviewer emails off without signing in (link in every such email).

const tokenFor = (secret: string, userId: string | number) =>
  createHmac("sha256", secret)
    .update(`reviewer-emails-off:${userId}`)
    .digest("base64url")
    .slice(0, 32)

/**
 * The footer link opens a page with a button (link scanners can't turn
 * emails off by following it); mail apps' one-click unsubscribe POSTs to the
 * API endpoint in users.ts.
 */
export function reviewerEmailsOffUrl(
  secret: string,
  userId: string | number,
  target: "page" | "one-click" = "page",
) {
  const params = new URLSearchParams({ u: String(userId), t: tokenFor(secret, userId) })
  const path = target === "page" ? "/notices/off" : "/api/users/notices/off"
  return `${siteUrl()}${path}?${params}`
}

export function validOffToken(secret: string, userId: string, token: string) {
  const expected = Buffer.from(tokenFor(secret, userId))
  const given = Buffer.from(token)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

// ---------------------------------------------------------------------------

/** Queue a notice. Returns at once; never throws. */
export function notifyOwner(payload: Payload, event: NoticeEvent) {
  const task = () =>
    deliver(payload, event).catch((error) => {
      payload.logger.error({ err: error, kind: event.kind }, "[owner notice] failed")
    })
  try {
    // Runs after the response, so the reviewer or moderator doesn't wait.
    after(task)
  } catch {
    // Outside a request (e.g. `payload run` scripts) there is no `after`.
    void task()
  }
}

type CaseDoc = {
  id: string | number
  slug?: string | null
  reviewerDisplay?: string | null
  business?: unknown
  evidence?: { file?: unknown; label?: string | null }[] | null
  revisions?: { evidence?: { file?: unknown; label?: string | null }[] | null }[] | null
  events?: { id?: string | null; type?: string | null; date?: string | null }[] | null
}

type Outcome = { status: "sent" | "skipped" | "failed"; detail?: string; subject?: string }

async function deliver(payload: Payload, event: NoticeEvent) {
  const caseDoc = (await payload.findByID({
    collection: "cases",
    id: event.caseId,
    depth: 1,
    overrideAccess: true,
    disableErrors: true,
  })) as CaseDoc | null
  if (!caseDoc?.slug) return

  const business = caseDoc.business as
    | { name?: string; ownerName?: string | null; owner?: unknown }
    | null
  const ownerId = idOf(business?.owner)
  if (!business || ownerId == null) return
  const owner = await payload.findByID({
    collection: "users",
    id: ownerId,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
  })

  const record = (outcome: Outcome) =>
    payload.create({
      collection: "owner-notices",
      data: {
        owner: String(ownerId),
        case: String(caseDoc.id),
        kind: event.kind,
        throttleGroup: THROTTLES[event.kind]?.group ?? event.kind,
        status: outcome.status,
        subject: outcome.subject?.slice(0, 200),
        detail: outcome.detail?.slice(0, 300),
      },
      overrideAccess: true,
      depth: 0,
    })

  if (!owner?.email) return record({ status: "skipped", detail: "Owner has no email address." })

  const reviewerKind = REVIEWER_KINDS.has(event.kind)
  if (reviewerKind && owner.reviewerEmails === false) {
    return record({ status: "skipped", detail: "Owner turned off reviewer emails." })
  }

  const throttle = THROTTLES[event.kind]
  if (throttle) {
    const recent = await payload.count({
      collection: "owner-notices",
      where: {
        and: [
          { case: { equals: caseDoc.id } },
          { throttleGroup: { equals: throttle.group } },
          { status: { equals: "sent" } },
          { createdAt: { greater_than: new Date(Date.now() - throttle.windowMs).toISOString() } },
        ],
      },
      overrideAccess: true,
    })
    if (recent.totalDocs > 0) {
      return record({ status: "skipped", detail: "Throttled: a similar email went out recently." })
    }
  }

  const caps = noticeCaps()[reviewerKind ? "reviewer" : "moderation"]
  const sentSince = async (ms: number) =>
    (
      await payload.count({
        collection: "owner-notices",
        where: {
          and: [
            { status: { equals: "sent" } },
            { createdAt: { greater_than: new Date(Date.now() - ms).toISOString() } },
          ],
        },
        overrideAccess: true,
      })
    ).totalDocs
  if ((await sentSince(24 * HOUR)) >= caps.daily || (await sentSince(30 * 24 * HOUR)) >= caps.monthly) {
    return record({ status: "skipped", detail: "Site-wide email cap reached (Resend free plan)." })
  }

  const info = {
    // "Hi Olive," when the profile has the owner's name, else the business.
    greetingName: business.ownerName?.trim().split(/\s+/)[0] || business.name || "there",
    reviewerName: caseDoc.reviewerDisplay || "The reviewer",
    caseUrl: `${siteUrl()}/cases/${caseDoc.slug}`,
  }
  const offUrl = reviewerKind ? reviewerEmailsOffUrl(payload.secret, owner.id) : undefined
  const email = render(event, caseDoc, info, offUrl)

  try {
    await sendEmail(
      {
        to: owner.email,
        ...email,
        from: noticesFrom(),
        headers: offUrl
          ? {
              // One-click unsubscribe (RFC 8058), which Gmail and Yahoo expect.
              "List-Unsubscribe": `<${reviewerEmailsOffUrl(payload.secret, owner.id, "one-click")}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            }
          : undefined,
      },
      { info: (message) => payload.logger.info(message) },
    )
  } catch (error) {
    payload.logger.error({ err: error, kind: event.kind }, "[owner notice] send failed")
    return record({
      status: "failed",
      subject: email.subject,
      detail: error instanceof Error ? error.message : String(error),
    })
  }
  return record({ status: "sent", subject: email.subject })
}

function fileLabels(caseDoc: CaseDoc, ids: (string | number)[] = []) {
  const rows = [
    ...(caseDoc.evidence ?? []),
    ...(caseDoc.revisions ?? []).flatMap((revision) => revision.evidence ?? []),
  ]
  return ids.map((id) => {
    const row = rows.find((item) => String(idOf(item.file)) === String(id))
    return row?.label?.trim() || "A file on your case"
  })
}

function dateItem(caseDoc: CaseDoc, eventId: string, date: string) {
  const row = (caseDoc.events ?? []).find((item) => item.id === eventId)
  const title =
    row?.type && isTimelineEventType(row.type)
      ? TIMELINE_EVENT_LABELS[row.type].title
      : "A timeline date"
  return `${title}, ${formatTimelineDate(date as TimelineDate)}`
}

function render(
  event: NoticeEvent,
  caseDoc: CaseDoc,
  info: Parameters<typeof replyPublishedEmail>[0],
  offUrl: string | undefined,
): RenderedEmail {
  switch (event.kind) {
    case "reply-published":
      return replyPublishedEmail(info, { offUrl })
    case "reply-edited":
      return replyEditedEmail(info, { offUrl })
    case "reviewer-answer":
      return reviewerAnsweredEmail(
        info,
        {
          what: event.record ? "record" : "date",
          answer: event.answer,
          item: event.record
            ? fileLabels(caseDoc, [event.record.fileId])[0]
            : dateItem(caseDoc, event.date?.eventId ?? "", event.date?.date ?? ""),
        },
        { offUrl },
      )
    case "case-reported":
      return caseReportedEmail(
        info,
        REPORT_REASONS.find((item) => item.value === event.reason)?.label ?? "Something else",
      )
    case "moderation": {
      const change: ModerationChange = {
        caseHidden: event.caseHidden,
        caseRestored: event.caseRestored,
        filesRemoved: fileLabels(caseDoc, event.filesRemoved),
        filesRestored: fileLabels(caseDoc, event.filesRestored),
      }
      return moderationEmail(info, change)
    }
  }
}

/** Does this moderation event change anything worth an email? */
export const hasModerationChange = (event: Extract<NoticeEvent, { kind: "moderation" }>) =>
  Boolean(
    event.caseHidden ||
      event.caseRestored ||
      event.filesRemoved?.length ||
      event.filesRestored?.length,
  )
