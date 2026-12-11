"use server"

import { headers } from "next/headers"
import { logout } from "@payloadcms/next/auth"
import config from "@payload-config"
import { APIError, Forbidden, ValidationError } from "payload"
import { BUSINESS_CATEGORIES } from "@/collections/BusinessProfiles"
import { REVIEW_PLATFORMS } from "@/collections/Cases"
import { isSafeHttpUrl } from "@/lib/case-utils"
import type {
  ActionResult,
  BusinessProfile,
  CaseFile,
  FieldErrors,
  OwnerSession,
} from "@/lib/case-types"
import { EDIT_REASON_MAX } from "@/lib/case-types"
import { toCaseFile } from "@/lib/cases"
import {
  EVIDENCE_DESCRIPTION_MAX,
  EVIDENCE_MAX_FILES,
  EVIDENCE_MAX_RECORDS,
  isEvidenceSource,
  type EvidenceSource,
} from "@/lib/evidence-rules"
import { getPayloadClient } from "@/lib/payload"
import { validOffToken } from "@/lib/owner-notices"
import {
  TIMELINE_MAX_EVENTS,
  TIMELINE_NOTE_MAX,
  isTimelineEventType,
  timelineProblems,
  type TimelineEventInput,
} from "@/lib/timeline-rules"
import { aiDescriptionsEnabled } from "./describe-actions"
import type {
  BusinessProfile as BusinessProfileDoc,
  User,
} from "@/payload-types"

const SIGN_IN_REQUIRED = {
  ok: false as const,
  error: "Your sign-in expired. Sign in again to continue.",
  code: "signin" as const,
}

/** The signed-in business owner, or null. Admin sessions don't count. */
async function currentOwner() {
  const payload = await getPayloadClient()
  const { user } = await payload.auth({ headers: await headers() })
  if (!user || user.collection !== "users") return { payload, user: null }
  return { payload, user: user as User & { collection: "users" } }
}

async function findOwnProfile(
  payload: Awaited<ReturnType<typeof getPayloadClient>>,
  user: User,
) {
  const result = await payload.find({
    collection: "business-profiles",
    where: { owner: { equals: user.id } },
    limit: 1,
    depth: 0,
    // `owner` has doc-level read access, which Payload can't evaluate while
    // validating a query, so it rejects `where: { owner }` as "cannot be
    // queried". The id comes from the verified session, so skip that check.
    overrideAccess: true,
  })
  return result.docs[0] ?? null
}

function toProfile(doc: BusinessProfileDoc): BusinessProfile {
  return {
    id: doc.id,
    name: doc.name,
    category: doc.category,
    city: doc.city,
    state: doc.state,
    ownerName: doc.ownerName ?? "",
    reviewLink: doc.reviewLink ?? "",
    instagramUrl: doc.instagramUrl ?? "",
    facebookUrl: doc.facebookUrl ?? "",
    tiktokUrl: doc.tiktokUrl ?? "",
  }
}

/** Who is signed in, their profile, and the cases they've published. */
export async function getOwnerSession(): Promise<OwnerSession | null> {
  const { payload, user } = await currentOwner()
  if (!user) return null
  const profileDoc = await findOwnProfile(payload, user)
  const cases = profileDoc
    ? await payload.find({
        collection: "cases",
        where: { business: { equals: profileDoc.id } },
        sort: "-createdAt",
        depth: 1,
        limit: 50,
        overrideAccess: false,
        user,
      })
    : null
  return {
    user: {
      name: user.name ?? "",
      email: user.email,
      avatarUrl: user.avatarUrl ?? undefined,
      reviewerEmails: user.reviewerEmails !== false,
    },
    profile: profileDoc ? toProfile(profileDoc) : null,
    cases: cases ? cases.docs.map(toCaseFile) : [],
    aiDescriptions: await aiDescriptionsEnabled(),
  }
}

/** The owner turns emails about reviewer replies on or off. */
export async function setReviewerEmails(
  on: boolean,
): Promise<ActionResult<{ reviewerEmails: boolean }>> {
  const { payload, user } = await currentOwner()
  if (!user) return SIGN_IN_REQUIRED
  try {
    // users.update is admin-only over the API; the id comes from the
    // verified session and only this one field changes.
    await payload.update({
      collection: "users",
      id: user.id,
      data: { reviewerEmails: on === true },
      overrideAccess: true,
      depth: 0,
    })
    return { ok: true, reviewerEmails: on === true }
  } catch (error) {
    return toFailure(error)
  }
}

/**
 * The "turn off" link in a notice email: works without signing in, using
 * the signed token in the link.
 */
export async function turnOffReviewerEmailsByLink(
  userId: string,
  token: string,
): Promise<ActionResult<object>> {
  const payload = await getPayloadClient()
  if (
    typeof userId !== "string" ||
    typeof token !== "string" ||
    !validOffToken(payload.secret, userId, token)
  ) {
    return { ok: false, error: "This link isn’t valid. Sign in and change it on your business page." }
  }
  try {
    await payload.update({
      collection: "users",
      id: userId,
      data: { reviewerEmails: false },
      overrideAccess: true,
      depth: 0,
    })
    return { ok: true }
  } catch (error) {
    return toFailure(error)
  }
}

export async function signOut() {
  await logout({ config })
}

function text(input: Record<string, unknown>, key: string, max: number) {
  const value = input[key]
  return typeof value === "string" ? value.trim().slice(0, max) : ""
}

function requireText(
  errors: FieldErrors,
  key: string,
  value: string,
  label: string,
) {
  if (!value) errors[key] = `${label} is required.`
}

function optionalUrl(errors: FieldErrors, key: string, value: string) {
  if (value && !isSafeHttpUrl(value)) {
    errors[key] = "Enter a full link starting with https://"
  }
}

/** Turn Payload/unknown errors into something the form can show. */
function toFailure(
  error: unknown,
): Extract<ActionResult<object>, { ok: false }> {
  if (error instanceof ValidationError) {
    const fieldErrors: FieldErrors = {}
    for (const item of error.data?.errors ?? []) {
      fieldErrors[item.path] = item.message
    }
    return { ok: false, error: "Some fields need attention.", fieldErrors }
  }
  const status = (error as { status?: number })?.status
  // Messages our collection hooks throw (e.g. "One of the attached files
  // isn't yours.") are written for the owner, so show them as they are.
  if (
    error instanceof APIError &&
    !(error instanceof Forbidden) &&
    (status === 400 || status === 403 || status === 413)
  ) {
    return { ok: false, error: error.message }
  }
  if (status === 401 || status === 403) return SIGN_IN_REQUIRED
  if (status === 409) {
    return { ok: false, error: (error as Error).message }
  }
  console.error(error)
  return {
    ok: false,
    error: "Something went wrong saving to the server. Try again.",
  }
}

export async function saveBusinessProfile(
  input: Record<string, unknown>,
): Promise<ActionResult<{ profile: BusinessProfile }>> {
  const errors: FieldErrors = {}
  const data = {
    name: text(input, "name", 120),
    category: text(input, "category", 40),
    city: text(input, "city", 80),
    state: text(input, "state", 40),
    ownerName: text(input, "ownerName", 120),
    reviewLink: text(input, "reviewLink", 500),
    instagramUrl: text(input, "instagramUrl", 500),
    facebookUrl: text(input, "facebookUrl", 500),
    tiktokUrl: text(input, "tiktokUrl", 500),
  }
  requireText(errors, "name", data.name, "Business name")
  requireText(errors, "city", data.city, "City")
  requireText(errors, "state", data.state, "State")
  requireText(errors, "ownerName", data.ownerName, "Owner name")
  if (!(BUSINESS_CATEGORIES as readonly string[]).includes(data.category)) {
    errors.category = "Choose a category."
  }
  for (const key of [
    "reviewLink",
    "instagramUrl",
    "facebookUrl",
    "tiktokUrl",
  ] as const) {
    optionalUrl(errors, key, data[key])
  }
  if (Object.keys(errors).length) {
    return {
      ok: false,
      error: "Some fields need attention.",
      fieldErrors: errors,
    }
  }

  const { payload, user } = await currentOwner()
  if (!user) return SIGN_IN_REQUIRED
  try {
    const typedData = data as typeof data & {
      category: (typeof BUSINESS_CATEGORIES)[number]
    }
    const existing = await findOwnProfile(payload, user)
    const doc = existing
      ? await payload.update({
          collection: "business-profiles",
          id: existing.id,
          data: typedData,
          overrideAccess: false,
          user,
        })
      : await payload.create({
          collection: "business-profiles",
          data: typedData,
          overrideAccess: false,
          user,
        })
    return { ok: true, profile: toProfile(doc) }
  } catch (error) {
    return toFailure(error)
  }
}

/**
 * Timeline dates from the form, allowlisted. Row ids are kept so the
 * reviewer's answer about a date survives edits to other dates.
 */
function timelineEvents(
  input: Record<string, unknown>,
  fileIds: string[],
  requireAnchors: boolean,
  errors: FieldErrors,
) {
  const rows = Array.isArray(input.events) ? input.events : []
  const events = rows
    .slice(0, TIMELINE_MAX_EVENTS + 1)
    .flatMap((row): (TimelineEventInput & { id?: string })[] => {
      if (!row || typeof row !== "object") return []
      const { id, type, date, note, fileId } = row as Record<string, unknown>
      if (!isTimelineEventType(type)) return []
      return [
        {
          id:
            typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id)
              ? id
              : undefined,
          type,
          date: typeof date === "string" ? date.trim() : "",
          note:
            typeof note === "string"
              ? note.replace(/\s+/g, " ").trim().slice(0, TIMELINE_NOTE_MAX)
              : undefined,
          file:
            typeof fileId === "string" && fileIds.includes(fileId)
              ? fileId
              : undefined,
        },
      ]
    })
  // An older case can stay without dates, but a timeline, once it has any
  // date, needs its anchors.
  const problems = timelineProblems(events, {
    requireAnchors: requireAnchors || events.length > 0,
    fileIds,
  })
  if (Object.keys(problems).length) {
    Object.assign(errors, problems)
    errors.timeline = problems.events ?? "Check the dates marked below."
  }
  return events.map(({ id, type, date, note, file }) => ({
    ...(id ? { id } : {}),
    type,
    date,
    note: note || undefined,
    file: typeof file === "string" ? file : null,
  }))
}

/** Statement and records, validated the same way for publishing and edits. */
function ownerSide(input: Record<string, unknown>, errors: FieldErrors) {
  const statement = text(input, "statement", 5000)
  const evidence = (Array.isArray(input.evidence) ? input.evidence : [])
    .flatMap(
      (
        item,
      ): {
        label: string
        description?: string
        source?: EvidenceSource
        file?: string
      }[] => {
        if (!item || typeof item !== "object") return []
        const { label, description, source, fileId } = item as {
          label?: unknown
          description?: unknown
          source?: unknown
          fileId?: unknown
        }
        const cleanLabel =
          typeof label === "string" ? label.trim().slice(0, 200) : ""
        const cleanDescription =
          typeof description === "string"
            ? description.trim().slice(0, EVIDENCE_DESCRIPTION_MAX)
            : ""
        const file =
          typeof fileId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(fileId)
            ? fileId
            : undefined
        return cleanLabel
          ? [
              {
                label: cleanLabel,
                description: cleanDescription || undefined,
                source: isEvidenceSource(source) ? source : undefined,
                file,
              },
            ]
          : []
      },
    )
  if (evidence.length > EVIDENCE_MAX_RECORDS) {
    errors.evidence = `A case can list up to ${EVIDENCE_MAX_RECORDS} records.`
  }
  if (evidence.filter((item) => item.file).length > EVIDENCE_MAX_FILES) {
    errors.evidence = `A case can have up to ${EVIDENCE_MAX_FILES} files.`
  }
  if (evidence.some((item) => item.file && !item.description)) {
    // The description is the file's only text alternative on the case page.
    errors.evidenceDescription =
      "Describe what each file shows. People using screen readers hear only the file's name without it."
  }
  if (evidence.some((item) => !item.source)) {
    // Provenance is the reader's first question about any record.
    errors.evidence = "Say who made each record: your business, the customer, or someone else."
  }
  requireText(errors, "statement", statement, "Your statement")
  // The client reports whether the tone fixes were used; the Cases
  // collection never lets the flag go back to false.
  const toneEdited = input.toneEdited === true
  return { statement, evidence, toneEdited }
}

/**
 * Save an owner's corrections to a published case. Only the owner's side
 * (statement and records) can change; the customer's review stays as it was
 * quoted. The Cases collection keeps the previous version and marks the case
 * as updated, so readers of a shared link can see what changed.
 */
export async function updateCaseFile(
  input: Record<string, unknown>,
): Promise<ActionResult<{ caseFile: CaseFile }>> {
  const errors: FieldErrors = {}
  const slug = text(input, "slug", 80)
  const { statement, evidence, toneEdited } = ownerSide(input, errors)
  const editReason = text(input, "editReason", EDIT_REASON_MAX + 50).replace(
    /\s+/g,
    " ",
  )
  if (editReason.length > EDIT_REASON_MAX) {
    errors.editReason = `Keep the reason under ${EDIT_REASON_MAX} characters.`
  }
  if (Object.keys(errors).length) {
    return {
      ok: false,
      error: "Some fields need attention.",
      fieldErrors: errors,
    }
  }
  const { payload, user } = await currentOwner()
  if (!user) return SIGN_IN_REQUIRED
  try {
    // Owner-only: the update below runs with the owner's access, which only
    // matches cases of their own business; a stranger's slug finds nothing.
    const existing = await payload.find({
      collection: "cases",
      where: { slug: { equals: slug } },
      depth: 0,
      limit: 1,
      overrideAccess: true,
    })
    const doc = existing.docs[0]
    if (!doc) return { ok: false, error: "This case no longer exists." }
    const profile = await findOwnProfile(payload, user)
    const businessId =
      doc.business && typeof doc.business === "object"
        ? doc.business.id
        : doc.business
    if (!profile || businessId !== profile.id) {
      return { ok: false, error: "You can only edit cases your business published." }
    }
    // Older cases have no timeline; adding one is optional, but once a
    // case has dates the two anchors have to stay.
    const timelineErrors: FieldErrors = {}
    const editEvents = Array.isArray(input.events)
      ? timelineEvents(
          input,
          evidence.flatMap((item) => (item.file ? [item.file] : [])),
          Boolean(doc.events?.length),
          timelineErrors,
        )
      : undefined
    if (Object.keys(timelineErrors).length) {
      return {
        ok: false,
        error: "Some fields need attention.",
        fieldErrors: timelineErrors,
      }
    }
    const updated = await payload.update({
      collection: "cases",
      id: doc.id,
      data: {
        statement,
        evidence,
        ...(editEvents ? { events: editEvents } : {}),
        ...(toneEdited ? { toneEdited } : {}),
      },
      overrideAccess: false,
      user,
      depth: 1,
      // Stored on the revision this edit creates (see the Cases hook).
      context: { editReason },
    })
    return { ok: true, caseFile: toCaseFile(updated) }
  } catch (error) {
    return toFailure(error)
  }
}

/**
 * The business takes its own case down, or puts it back. Readers who open
 * the link get "page not found" while it's down. Moderation is separate:
 * publishing again doesn't undo a moderator's hide.
 */
export async function setCaseUnpublished(
  input: Record<string, unknown>,
): Promise<ActionResult<{ caseFile: CaseFile }>> {
  const slug = text(input, "slug", 80)
  if (typeof input.unpublished !== "boolean") {
    return { ok: false, error: "Choose whether to unpublish or publish again." }
  }
  const { payload, user } = await currentOwner()
  if (!user) return SIGN_IN_REQUIRED
  try {
    const profile = await findOwnProfile(payload, user)
    if (!profile) {
      return { ok: false, error: "You can only change cases your business published." }
    }
    // Owner access only matches the business's own cases, so a stranger's
    // slug finds nothing.
    const existing = await payload.find({
      collection: "cases",
      where: {
        and: [
          { slug: { equals: slug } },
          { business: { equals: profile.id } },
        ],
      },
      depth: 0,
      limit: 1,
      overrideAccess: false,
      user,
    })
    const doc = existing.docs[0]
    if (!doc) return { ok: false, error: "This case no longer exists." }
    const updated = await payload.update({
      collection: "cases",
      id: doc.id,
      data: { ownerStatus: input.unpublished ? "unpublished" : "published" },
      overrideAccess: false,
      user,
      depth: 1,
    })
    return { ok: true, caseFile: toCaseFile(updated) }
  } catch (error) {
    return toFailure(error)
  }
}

export async function publishCaseFile(
  input: Record<string, unknown>,
): Promise<ActionResult<{ caseFile: CaseFile }>> {
  const errors: FieldErrors = {}
  const platform = text(input, "platform", 20)
  const rating = Number(input.rating)
  const reviewer = text(input, "reviewer", 120)
  const review = text(input, "review", 5000)
  const reviewUrl = text(input, "reviewUrl", 500)
  const timeline = text(input, "timeline", 500)
  const { statement, evidence, toneEdited } = ownerSide(input, errors)
  const events = timelineEvents(
    input,
    evidence.flatMap((item) => (item.file ? [item.file] : [])),
    true,
    errors,
  )

  if (!(REVIEW_PLATFORMS as readonly string[]).includes(platform)) {
    errors.platform = "Choose where the review was posted."
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = "Choose a star rating from 1 to 5."
  }
  requireText(errors, "reviewer", reviewer, "Reviewer name")
  requireText(errors, "review", review, "The review")
  optionalUrl(errors, "reviewUrl", reviewUrl)
  if (Object.keys(errors).length) {
    return {
      ok: false,
      error: "Some fields need attention.",
      fieldErrors: errors,
    }
  }

  const { payload, user } = await currentOwner()
  if (!user) return SIGN_IN_REQUIRED
  const profile = await findOwnProfile(payload, user)
  if (!profile) {
    return {
      ok: false,
      error: "Set up your business profile before publishing.",
    }
  }
  try {
    const doc = await payload.create({
      collection: "cases",
      data: {
        business: profile.id,
        platform: platform as (typeof REVIEW_PLATFORMS)[number],
        rating,
        reviewer,
        review,
        reviewUrl: reviewUrl || undefined,
        statement,
        toneEdited,
        timeline: timeline || undefined,
        events,
        // Ownership of each file is checked by the Cases collection.
        evidence,
      },
      overrideAccess: false,
      user,
      depth: 1,
    })
    return { ok: true, caseFile: toCaseFile(doc) }
  } catch (error) {
    return toFailure(error)
  }
}
