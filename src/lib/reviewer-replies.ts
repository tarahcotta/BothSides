import type { ReviewerResponse } from "@/payload-types"
import type { ReviewerReply } from "./case-types"
import { isPayloadUnavailable } from "./cases"
import { getPayloadClient } from "./payload"

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

export function toReviewerReply(doc: ReviewerResponse): ReviewerReply {
  return {
    response: doc.response,
    published: dateFormat.format(new Date(doc.publishedAt ?? doc.updatedAt)),
    publishedAt: doc.publishedAt ?? doc.updatedAt,
    updated: doc.editedAt
      ? dateFormat.format(new Date(doc.editedAt))
      : undefined,
    revisions: (doc.revisions ?? [])
      .map((row, index) => ({
        id: row.id ?? `${doc.id}-v${index}`,
        replaced: dateFormat.format(new Date(row.replacedAt)),
        response: row.response ?? "",
      }))
      .reverse(),
  }
}

/** The published reviewer reply for a case, or null if there isn't one. */
export async function loadReviewerReply(
  caseId: string,
): Promise<ReviewerReply | null> {
  try {
    const payload = await getPayloadClient()
    const result = await payload.find({
      collection: "reviewer-responses",
      where: {
        and: [
          { case: { equals: caseId } },
          { status: { equals: "published" } },
        ],
      },
      overrideAccess: false,
      depth: 0,
      limit: 1,
    })
    const doc = result.docs[0]
    return doc ? toReviewerReply(doc) : null
  } catch (error) {
    if (isPayloadUnavailable(error)) return null
    throw error
  }
}
