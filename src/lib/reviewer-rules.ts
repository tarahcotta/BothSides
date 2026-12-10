import type { ReviewPlatform } from "./case-types"

/** Longest reply a reviewer can post. About a page of text. */
export const REVIEWER_RESPONSE_MAX = 3000
export const REVIEWER_RESPONSE_MIN = 20

/**
 * Where a reply is in its life:
 * - pending: posted by someone who says they wrote the review. Not public.
 * - published: an admin found the claim code in the original review.
 * - declined: an admin couldn't find the code (reason is shown to the author).
 */
export const REVIEWER_STATUSES = ["pending", "published", "declined"] as const
export type ReviewerStatus = (typeof REVIEWER_STATUSES)[number]

/** No 0/O or 1/I/L, so the code survives being read off a phone and retyped. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

export function claimCodeFrom(bytes: Uint8Array) {
  let code = ""
  for (const byte of bytes.slice(0, 6)) {
    code += CODE_ALPHABET[byte % CODE_ALPHABET.length]
  }
  return `BS-${code}`
}

/** The exact line reviewers paste into their review. */
export const claimLine = (code: string) => `BothSides code: ${code}`

/** How to edit a review on each platform, in the reviewer's words. */
export const editReviewSteps: Record<ReviewPlatform, string[]> = {
  Google: [
    "Open Google Maps, find the business, and go to your review.",
    "Choose ⋮ (More), then Edit review.",
    "Paste the line below at the end of your review and choose Post.",
  ],
  Yelp: [
    "Open the business on Yelp and find your review.",
    "Choose Edit (on the app: ⋯, then Edit review).",
    "Paste the line below at the end of your review and choose Post.",
  ],
  Other: [
    "Open the site where you posted the review.",
    "Edit your review.",
    "Paste the line below at the end of your review and save it.",
  ],
}
