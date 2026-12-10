/**
 * Shared rules for reports, moderation and reviewer privacy. Used by the
 * collections (server) and the report form (client), so keep it free of
 * server-only imports.
 */

/**
 * Readers see "Dana K." instead of "Dana Kowalski". The review platform
 * already shows the full name; repeating it next to a business's accusations
 * makes the reviewer easier to find and harass, so BothSides doesn't.
 * A single word (usually a username like "FoodieAlex") is kept as is.
 */
export function maskReviewerName(fullName: string | null | undefined) {
  const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "Reviewer"
  if (parts.length === 1) return parts[0].slice(0, 40)
  const first = parts[0].slice(0, 40)
  const lastInitial = parts[parts.length - 1].replace(/[^\p{L}\p{N}]/gu, "")[0]
  return lastInitial ? `${first} ${lastInitial.toUpperCase()}.` : first
}

export const REPORT_REASONS = [
  {
    value: "private-info",
    label: "It shows someone’s private information",
    hint: "Card or account numbers, home address, phone, email, health details, a signature.",
  },
  {
    value: "reviewer-privacy",
    label: "I’m the reviewer and I want my details removed",
    hint: "Your name, photo or anything that identifies you beyond the original review.",
  },
  {
    value: "not-theirs",
    label: "A file or photo isn’t theirs to share",
    hint: "Your photo, your document, or copyrighted work posted without permission.",
  },
  {
    value: "harassment",
    label: "It harasses, threatens or targets someone",
    hint: "Name-calling, threats, or urging people to contact or confront someone.",
  },
  {
    value: "false",
    label: "It contains false or misleading claims",
    hint: "Say which claim is wrong and how you know, for example a record labeled customer-signed that the customer never signed. BothSides doesn’t decide who’s right in a dispute.",
  },
  {
    value: "other",
    label: "Something else",
    hint: "Tell us what’s wrong.",
  },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]["value"]

export const REPORTER_ROLES = [
  { value: "reviewer", label: "I wrote the review" },
  { value: "named", label: "I’m named or shown in the case" },
  { value: "business", label: "I’m from the business" },
  { value: "rights-holder", label: "I own a file or photo in it (or represent the owner)" },
  { value: "reader", label: "I’m a reader" },
] as const

export type ReporterRole = (typeof REPORTER_ROLES)[number]["value"]

/** Reasons where taking down specific files is usually the fix. */
export const FILE_REASONS: readonly ReportReason[] = [
  "private-info",
  "reviewer-privacy",
  "not-theirs",
]

export const REPORT_DETAILS_MIN = 10
export const REPORT_DETAILS_MAX = 2000

export const MODERATION_DECISIONS = [
  { value: "none", label: "No action" },
  { value: "hide-case", label: "Hide the case" },
  { value: "remove-files", label: "Take down the selected files" },
  { value: "hide-case-and-remove-files", label: "Hide the case and take down the files" },
  { value: "restore", label: "Restore the case and files" },
] as const

export type ModerationDecision = (typeof MODERATION_DECISIONS)[number]["value"]
