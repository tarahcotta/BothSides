import type {
  Case,
  EvidenceFile as EvidenceFileDoc,
  BusinessProfile as BusinessProfileDoc,
} from "@/payload-types"
import type { CaseFile, EvidenceFile, ReviewPlatform } from "./case-types"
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
    evidence: (doc.evidence ?? []).map((item, index) => ({
      id: item.id ?? `${doc.id}-${index}`,
      label: item.label,
      file: toEvidenceFile(item.file),
    })),
    date: dateFormat.format(new Date(doc.createdAt)),
    timeline: doc.timeline ?? "",
  }
}

export async function listRecentCases(limit = 12): Promise<CaseFile[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({
    collection: "cases",
    overrideAccess: false,
    sort: "-createdAt",
    depth: 1,
    limit,
  })
  return result.docs.map(toCaseFile)
}
