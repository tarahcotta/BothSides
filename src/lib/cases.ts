import type {
  Case,
  EvidenceFile as EvidenceFileDoc,
  BusinessProfile as BusinessProfileDoc,
} from "@/payload-types"
import type {
  CaseFile,
  CaseRevision,
  EvidenceFile,
  EvidenceItem,
  ReviewPlatform,
  TimelineEvent,
} from "./case-types"
import { isEvidenceSource, type RecordCheckAnswer } from "./evidence-rules"
import { maskReviewerName } from "./moderation"
import { isTimelineDate, isTimelineEventType } from "./timeline-rules"
import { findBySlug, getPayloadClient } from "./payload"

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

/**
 * Only a populated, public file with a URL counts. A taken-down file is
 * either unpopulated (readers can't load it) or flagged (its owner can).
 */
function isRemovedFile(value: string | EvidenceFileDoc | null | undefined) {
  if (!value) return false
  if (typeof value !== "object") return true
  return Boolean(value.takenDown)
}

function toEvidenceFile(
  value: string | EvidenceFileDoc | null | undefined,
): EvidenceFile | undefined {
  if (!value || typeof value !== "object" || !value.url) return undefined
  if (value.takenDown) return undefined
  return {
    id: String(value.id),
    url: value.url,
    name: value.filename ?? "file",
    type: value.mimeType ?? "",
    size: value.filesize ?? 0,
    sha256: value.sha256 ?? "",
  }
}

function toEvidenceItems(
  rows:
    | {
        id?: string | null
        label?: string | null
        description?: string | null
        source?: string | null
        file?: string | EvidenceFileDoc | null
      }[]
    | null
    | undefined,
  prefix: string,
): EvidenceItem[] {
  return (rows ?? []).map((item, index) => ({
    id: item.id ?? `${prefix}-${index}`,
    label: item.label ?? "Record",
    description: item.description?.trim() || undefined,
    source: isEvidenceSource(item.source) ? item.source : undefined,
    file: toEvidenceFile(item.file),
    removed: isRemovedFile(item.file) || undefined,
  }))
}

function toTimelineEvents(
  rows:
    | {
        id?: string | null
        type?: string | null
        date?: string | null
        note?: string | null
        file?: string | EvidenceFileDoc | null
      }[]
    | null
    | undefined,
  prefix: string,
): TimelineEvent[] {
  return (rows ?? []).flatMap((row, index) => {
    if (!isTimelineEventType(row.type) || !isTimelineDate(row.date)) return []
    // A taken-down file can't back a date any more.
    const file = toEvidenceFile(row.file)
    return [
      {
        id: row.id ?? `${prefix}-e${index}`,
        type: row.type,
        date: row.date,
        note: row.note?.trim() || undefined,
        fileId: file?.id,
      },
    ]
  })
}

/** Map a Payload case (with `business` populated) to the shape the UI renders. */
export function toCaseFile(doc: Case): CaseFile {
  const business =
    doc.business && typeof doc.business === "object"
      ? (doc.business as BusinessProfileDoc)
      : null
  return {
    id: String(doc.id),
    slug: doc.slug ?? undefined,
    businessName: business?.name ?? "Business",
    category: business?.category ?? "",
    location: business
      ? `${business.city}, ${business.state.toUpperCase()}`
      : "",
    platform: doc.platform as ReviewPlatform,
    reviewUrl: doc.reviewUrl || undefined,
    // The full name is admin-only; readers get the short form.
    reviewer: doc.reviewerDisplay || maskReviewerName(doc.reviewer),
    rating: doc.rating,
    review: doc.review,
    statement: doc.statement,
    toneEdited: doc.toneEdited || undefined,
    evidence: toEvidenceItems(doc.evidence, String(doc.id)),
    date: dateFormat.format(new Date(doc.createdAt)),
    publishedAt: doc.createdAt,
    timeline: doc.timeline ?? "",
    events: doc.events?.length
      ? toTimelineEvents(doc.events, String(doc.id))
      : undefined,
    updated: doc.editedAt
      ? dateFormat.format(new Date(doc.editedAt))
      : undefined,
    updatedAt: doc.editedAt ?? undefined,
    updateReason: doc.revisions?.at(-1)?.reason || undefined,
    revisions: (doc.revisions ?? [])
      .map(
        (row, index): CaseRevision => ({
          id: row.id ?? `${doc.id}-v${index}`,
          replaced: dateFormat.format(new Date(row.replacedAt)),
          replacedAt: row.replacedAt,
          reason: row.reason || undefined,
          platform: (row.platform ?? doc.platform) as ReviewPlatform,
          rating: row.rating ?? doc.rating,
          reviewer: doc.reviewerDisplay || maskReviewerName(row.reviewer),
          review: row.review ?? "",
          reviewUrl: row.reviewUrl || undefined,
          statement: row.statement ?? "",
          timeline: row.timeline ?? "",
          events: toTimelineEvents(row.events, `${doc.id}-v${index}`),
          evidence: toEvidenceItems(row.evidence, `${doc.id}-v${index}`),
        }),
      )
      .reverse(),
    hidden: doc.moderationStatus === "hidden" || undefined,
    unpublished: doc.ownerStatus === "unpublished" || undefined,
  }
}

/**
 * True when there is no Payload backend to talk to: buildFigmaConfig() throws
 * FigmaEnvironmentError outside Figma Make, and the standalone (Vercel) config
 * throws PayloadBackendUnavailableError while its env vars are missing.
 */
export function isPayloadUnavailable(error: unknown) {
  const name = (error as Error)?.name
  return (
    name === "FigmaEnvironmentError" ||
    name === "PayloadBackendUnavailableError"
  )
}

export async function listRecentCases(limit = 12): Promise<CaseFile[]> {
  let payload: Awaited<ReturnType<typeof getPayloadClient>>
  try {
    payload = await getPayloadClient()
  } catch (error) {
    // Without a backend the home page shows sample cases only.
    if (isPayloadUnavailable(error)) {
      console.warn("Payload unavailable; listing no server cases.")
      return []
    }
    throw error
  }
  const result = await payload.find({
    collection: "cases",
    overrideAccess: false,
    sort: "-createdAt",
    depth: 1,
    limit,
  })
  return result.docs.map(toCaseFile)
}

/**
 * A case as readers see it, or null when it doesn't exist, was hidden by
 * moderators, or there is no backend (Vercel previews without a database).
 */
/** File id -> the verified reviewer's answer, for one case. */
export async function loadRecordChecks(
  caseId: string,
): Promise<Map<string, RecordCheckAnswer>> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: "record-checks",
    where: { case: { equals: caseId } },
    depth: 0,
    limit: 100,
    overrideAccess: false,
  })
  return new Map(
    result.docs.map((doc) => [
      String(typeof doc.file === "object" ? doc.file.id : doc.file),
      doc.answer,
    ]),
  )
}

/** Mark each customer-signed file with the reviewer's answer, if any. */
export function withRecordChecks(
  item: CaseFile,
  checks: Map<string, RecordCheckAnswer>,
): CaseFile {
  if (!checks.size) return item
  return {
    ...item,
    evidence: item.evidence.map((record) => {
      const answer =
        record.source === "customer" && record.file
          ? checks.get(record.file.id)
          : undefined
      return answer ? { ...record, check: answer } : record
    }),
  }
}

/** "eventId date" -> the verified reviewer's answer, for one case. */
export async function loadDateChecks(
  caseId: string,
): Promise<Map<string, RecordCheckAnswer>> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: "date-checks",
    where: { case: { equals: caseId } },
    depth: 0,
    limit: 100,
    overrideAccess: false,
  })
  return new Map(
    result.docs.map((doc) => [`${doc.eventId} ${doc.date}`, doc.answer]),
  )
}

/**
 * Mark each timeline date with the reviewer's answer. An answer only counts
 * for the date it was given about, so a changed date is unchecked again. But
 * if the reviewer disputed an earlier date on the same row, readers are told,
 * so changing a date can't quietly erase a dispute.
 */
export function withDateChecks(
  item: CaseFile,
  checks: Map<string, RecordCheckAnswer>,
): CaseFile {
  if (!checks.size || !item.events) return item
  return {
    ...item,
    events: item.events.map((event) => {
      const answer = checks.get(`${event.id} ${event.date}`)
      if (answer) return { ...event, check: answer }
      const disputedEarlier = [...checks].some(
        ([key, value]) =>
          value === "disputed" && key.startsWith(`${event.id} `),
      )
      return disputedEarlier ? { ...event, disputedEarlier } : event
    }),
  }
}

export async function loadPublicCase(slug: string): Promise<CaseFile | null> {
  try {
    const doc = await findBySlug("cases", slug, { depth: 1 })
    if (!doc) return null
    const item = toCaseFile(doc as Case)
    const [records, dates] = await Promise.all([
      loadRecordChecks(item.id),
      loadDateChecks(item.id),
    ])
    return withDateChecks(withRecordChecks(item, records), dates)
  } catch (error) {
    if (isPayloadUnavailable(error)) return null
    throw error
  }
}
