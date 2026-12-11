"use server"

import { headers } from "next/headers"
import config from "@payload-config"
import { APIError, Forbidden, ValidationError, getPayload } from "payload"
import type {
  ActionResult,
  DateToCheck,
  OwnReviewerReply,
  RecordToCheck,
  ReviewerState,
} from "@/lib/case-types"
import {
  loadDateChecks,
  loadRecordChecks,
  toCaseFile,
  withDateChecks,
} from "@/lib/cases"
import {
  RECORD_CHECK_ANSWERS,
  type RecordCheckAnswer,
} from "@/lib/evidence-rules"
import {
  REVIEWER_RESPONSE_MAX,
  REVIEWER_RESPONSE_MIN,
} from "@/lib/reviewer-rules"
import type { ReviewerResponse, User } from "@/payload-types"

const SIGN_IN_REQUIRED = {
  ok: false as const,
  error: "Your sign-in expired. Sign in again to continue.",
  code: "signin" as const,
}

async function currentUser() {
  const payload = await getPayload({ config: await config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || user.collection !== "users") return { payload, user: null }
  return { payload, user: user as User & { collection: "users" } }
}

type Payload = Awaited<ReturnType<typeof currentUser>>["payload"]
type AppUser = User & { collection: "users" }

async function findCase(payload: Payload, slug: string) {
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,80}$/.test(slug)) return null
  const result = await payload.find({
    collection: "cases",
    where: { slug: { equals: slug } },
    depth: 1,
    limit: 1,
    overrideAccess: false,
  })
  return result.docs[0] ?? null
}

async function findOwnReply(payload: Payload, user: AppUser, caseId: string) {
  const result = await payload.find({
    collection: "reviewer-responses",
    // `author` has field-level read access, which Payload can't evaluate
    // while validating a query. The id comes from the verified session.
    where: {
      and: [{ case: { equals: caseId } }, { author: { equals: user.id } }],
    },
    depth: 0,
    limit: 1,
    overrideAccess: true,
  })
  return result.docs[0] ?? null
}

function toOwnReply(doc: ReviewerResponse): OwnReviewerReply {
  return {
    id: String(doc.id),
    response: doc.response,
    status: doc.status,
    claimCode: doc.claimCode ?? "",
    codeAdded: Boolean(doc.codeAddedAt),
    declineReason: doc.declineReason || undefined,
  }
}

function toFailure(error: unknown): Extract<ActionResult<object>, { ok: false }> {
  if (error instanceof ValidationError) {
    return {
      ok: false,
      error: "Your reply needs a change.",
      fieldErrors: Object.fromEntries(
        (error.data?.errors ?? []).map((item) => [item.path, item.message]),
      ),
    }
  }
  const status = (error as { status?: number })?.status
  if (
    error instanceof APIError &&
    !(error instanceof Forbidden) &&
    (status === 400 || status === 403 || status === 409)
  ) {
    return { ok: false, error: error.message }
  }
  if (status === 401 || status === 403) return SIGN_IN_REQUIRED
  console.error(error)
  return { ok: false, error: "Something went wrong saving your reply. Try again." }
}

/** Who is looking at the reply page, and their reply to this case if any. */
export async function getReviewerState(slug: string): Promise<ReviewerState> {
  const { payload, user } = await currentUser()
  if (!user) return { signedIn: false }
  const caseDoc = await findCase(payload, slug)
  if (!caseDoc) return { signedIn: false }
  // The owner field is private, so read it server-side; only the comparison
  // leaves this function.
  const businessId =
    typeof caseDoc.business === "object" ? caseDoc.business.id : caseDoc.business
  const business = await payload.findByID({
    collection: "business-profiles",
    id: businessId,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
  })
  const ownerId =
    business?.owner && typeof business.owner === "object"
      ? business.owner.id
      : business?.owner
  if (ownerId === user.id) return { signedIn: true, isOwner: true }
  const own = await findOwnReply(payload, user, String(caseDoc.id))
  const publicReply = await payload.count({
    collection: "reviewer-responses",
    where: {
      and: [
        { case: { equals: caseDoc.id } },
        { status: { equals: "published" } },
      ],
    },
    overrideAccess: false,
  })
  return {
    signedIn: true,
    isOwner: false,
    reply: own ? toOwnReply(own) : null,
    answeredByOther: !own && publicReply.totalDocs > 0,
  }
}

function cleanResponse(input: unknown) {
  const text = typeof input === "string" ? input.trim() : ""
  if (text.length < REVIEWER_RESPONSE_MIN) {
    return {
      error: `Write at least ${REVIEWER_RESPONSE_MIN} characters so readers understand your side.`,
    }
  }
  if (text.length > REVIEWER_RESPONSE_MAX) {
    return {
      error: `Keep it under ${REVIEWER_RESPONSE_MAX.toLocaleString("en-US")} characters.`,
    }
  }
  return { text }
}

/** Create the visitor's reply to a case, or update the text of their own. */
export async function saveReviewerReply(
  slug: string,
  input: { response?: unknown },
): Promise<ActionResult<{ reply: OwnReviewerReply }>> {
  try {
    const { payload, user } = await currentUser()
    if (!user) return SIGN_IN_REQUIRED
    const caseDoc = await findCase(payload, slug)
    if (!caseDoc) return { ok: false, error: "That case doesn’t exist anymore." }
    const cleaned = cleanResponse(input.response)
    if (!("text" in cleaned) || !cleaned.text) {
      const error = cleaned.error ?? "Write your reply first."
      return { ok: false, error, fieldErrors: { response: error } }
    }
    const own = await findOwnReply(payload, user, String(caseDoc.id))
    const doc = own
      ? await payload.update({
          collection: "reviewer-responses",
          id: own.id,
          data: { response: cleaned.text },
          user,
          overrideAccess: false,
          depth: 0,
        })
      : await payload.create({
          collection: "reviewer-responses",
          data: { case: caseDoc.id, response: cleaned.text, status: "pending" },
          user,
          overrideAccess: false,
          depth: 0,
        })
    return { ok: true, reply: toOwnReply(doc) }
  } catch (error) {
    return toFailure(error)
  }
}

/** The reviewer says the claim code is now in their review. */
export async function markClaimCodeAdded(
  slug: string,
): Promise<ActionResult<{ reply: OwnReviewerReply }>> {
  try {
    const { payload, user } = await currentUser()
    if (!user) return SIGN_IN_REQUIRED
    const caseDoc = await findCase(payload, slug)
    const own = caseDoc
      ? await findOwnReply(payload, user, String(caseDoc.id))
      : null
    if (!own) return { ok: false, error: "Write your reply first." }
    const doc = await payload.update({
      collection: "reviewer-responses",
      id: own.id,
      // The collection hook replaces this with the server's time.
      data: { codeAddedAt: new Date().toISOString() },
      user,
      overrideAccess: false,
      depth: 0,
    })
    return { ok: true, reply: toOwnReply(doc) }
  } catch (error) {
    return toFailure(error)
  }
}

/** Delete the visitor's own reply. If it was public, it disappears. */
export async function withdrawReviewerReply(
  slug: string,
): Promise<ActionResult<object>> {
  try {
    const { payload, user } = await currentUser()
    if (!user) return SIGN_IN_REQUIRED
    const caseDoc = await findCase(payload, slug)
    const own = caseDoc
      ? await findOwnReply(payload, user, String(caseDoc.id))
      : null
    if (!own) return { ok: true }
    await payload.delete({
      collection: "reviewer-responses",
      id: own.id,
      user,
      overrideAccess: false,
    })
    return { ok: true }
  } catch (error) {
    return toFailure(error)
  }
}

/**
 * The verified reviewer of a case: signed in, and their reply was published
 * after an admin found its claim code in the original review.
 */
async function verifiedReviewer(slug: string) {
  const { payload, user } = await currentUser()
  if (!user) return { payload, user: null, caseDoc: null, reply: null }
  const caseDoc = await findCase(payload, slug)
  if (!caseDoc) return { payload, user, caseDoc: null, reply: null }
  const own = await findOwnReply(payload, user, String(caseDoc.id))
  return {
    payload,
    user,
    caseDoc,
    reply: own?.status === "published" ? own : null,
  }
}

/** Records the business labeled customer-signed, with a file to look at. */
export async function getRecordsToCheck(
  slug: string,
): Promise<ActionResult<{ records: RecordToCheck[] }>> {
  const { user, caseDoc, reply } = await verifiedReviewer(slug)
  if (!user) return SIGN_IN_REQUIRED
  if (!caseDoc || !reply) return { ok: true, records: [] }
  const checks = await loadRecordChecks(String(caseDoc.id))
  const records = toCaseFile(caseDoc).evidence.flatMap((record) =>
    record.source === "customer" && record.file
      ? [
          {
            fileId: record.file.id,
            label: record.label,
            url: record.file.url,
            kind: record.file.type === "application/pdf" ? ("PDF" as const) : ("Image" as const),
            answer: checks.get(record.file.id),
          },
        ]
      : [],
  )
  return { ok: true, records }
}

/** The verified reviewer says whether they signed a record. */
export async function checkRecord(
  slug: string,
  fileId: string,
  answer: string,
): Promise<ActionResult<object>> {
  if (!(RECORD_CHECK_ANSWERS as readonly string[]).includes(answer)) {
    return { ok: false, error: "Choose yes or no." }
  }
  const { payload, user, caseDoc, reply } = await verifiedReviewer(slug)
  if (!user) return SIGN_IN_REQUIRED
  if (!caseDoc || !reply) {
    return {
      ok: false,
      error: "Only the reviewer, once BothSides has checked their reply, can answer this.",
    }
  }
  const record = toCaseFile(caseDoc).evidence.find(
    (item) => item.source === "customer" && item.file?.id === fileId,
  )
  if (!record) {
    return { ok: false, error: "That record isn’t on this case any more." }
  }
  try {
    // Record checks are admin-only over the API; this action is the one
    // path for reviewers, after the checks above.
    const existing = await payload.find({
      collection: "record-checks",
      where: {
        and: [
          { case: { equals: caseDoc.id } },
          { file: { equals: fileId } },
        ],
      },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    const data = {
      case: caseDoc.id,
      file: fileId,
      answer: answer as RecordCheckAnswer,
      reviewerResponse: reply.id,
      checkedAt: new Date().toISOString(),
    }
    if (existing.docs[0]) {
      await payload.update({
        collection: "record-checks",
        id: existing.docs[0].id,
        data,
        overrideAccess: true,
      })
    } else {
      await payload.create({
        collection: "record-checks",
        data,
        overrideAccess: true,
      })
    }
    return { ok: true }
  } catch (error) {
    return toFailure(error)
  }
}

/** Dates the business put on the timeline, with the reviewer's answers. */
export async function getDatesToCheck(
  slug: string,
): Promise<ActionResult<{ dates: DateToCheck[] }>> {
  const { user, caseDoc, reply } = await verifiedReviewer(slug)
  if (!user) return SIGN_IN_REQUIRED
  if (!caseDoc || !reply) return { ok: true, dates: [] }
  const checks = await loadDateChecks(String(caseDoc.id))
  const dates = (withDateChecks(toCaseFile(caseDoc), checks).events ?? []).map(
    (event) => ({
      eventId: event.id,
      type: event.type,
      date: event.date,
      note: event.note,
      answer: event.check,
      disputedEarlier: event.disputedEarlier,
    }),
  )
  return { ok: true, dates }
}

/**
 * The verified reviewer says whether a timeline date is right. The answer is
 * stored with the date it was about, so a later change by the business
 * doesn't inherit it.
 */
export async function checkDate(
  slug: string,
  eventId: string,
  answer: string,
): Promise<ActionResult<object>> {
  if (!(RECORD_CHECK_ANSWERS as readonly string[]).includes(answer)) {
    return { ok: false, error: "Choose yes or no." }
  }
  const { payload, user, caseDoc, reply } = await verifiedReviewer(slug)
  if (!user) return SIGN_IN_REQUIRED
  if (!caseDoc || !reply) {
    return {
      ok: false,
      error: "Only the reviewer, once BothSides has checked their reply, can answer this.",
    }
  }
  const event = (toCaseFile(caseDoc).events ?? []).find(
    (item) => item.id === eventId,
  )
  if (!event) {
    return { ok: false, error: "That date isn’t on this case any more." }
  }
  try {
    // Date checks are admin-only over the API; this action is the one path
    // for reviewers, after the checks above.
    const existing = await payload.find({
      collection: "date-checks",
      where: {
        and: [
          { case: { equals: caseDoc.id } },
          { eventId: { equals: event.id } },
          { date: { equals: event.date } },
        ],
      },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    const data = {
      case: caseDoc.id,
      eventId: event.id,
      date: event.date,
      answer: answer as RecordCheckAnswer,
      reviewerResponse: reply.id,
      checkedAt: new Date().toISOString(),
    }
    if (existing.docs[0]) {
      await payload.update({
        collection: "date-checks",
        id: existing.docs[0].id,
        data,
        overrideAccess: true,
      })
    } else {
      await payload.create({
        collection: "date-checks",
        data,
        overrideAccess: true,
      })
    }
    return { ok: true }
  } catch (error) {
    return toFailure(error)
  }
}
