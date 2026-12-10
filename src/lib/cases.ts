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
} from "./case-types"
import { getPayloadClient } from "./payload"

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

/** Only a populated file with a URL counts; a dangling id is treated as no file. */
function toEvidenceFile(
  value: string | EvidenceFileDoc | null | undefined,
): EvidenceFile | undefined {
  if (!value || typeof value !== "object" || !value.url) return undefined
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
  rows: { id?: string | null; label?: string | null; file?: string | EvidenceFileDoc | null }[] | null | undefined,
  prefix: string,
): EvidenceItem[] {
  return (rows ?? []).map((item, index) => ({
    id: item.id ?? `${prefix}-${index}`,
    label: item.label ?? "Record",
    file: toEvidenceFile(item.file),
  }))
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
    reviewer: doc.reviewer,
    rating: doc.rating,
    review: doc.review,
    statement: doc.statement,
    evidence: toEvidenceItems(doc.evidence, String(doc.id)),
    date: dateFormat.format(new Date(doc.createdAt)),
    publishedAt: doc.createdAt,
    timeline: doc.timeline ?? "",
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
          reviewer: row.reviewer ?? "",
          review: row.review ?? "",
          reviewUrl: row.reviewUrl || undefined,
          statement: row.statement ?? "",
          timeline: row.timeline ?? "",
          evidence: toEvidenceItems(row.evidence, `${doc.id}-v${index}`),
        }),
      )
      .reverse(),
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
