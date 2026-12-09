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
