import type {
  Case,
  BusinessProfile as BusinessProfileDoc,
} from "@/payload-types"
import type { CaseFile, ReviewPlatform } from "./case-types"
import { getPayloadClient } from "./payload"

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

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
    evidence: (doc.evidence ?? []).map((item) => item.label),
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
