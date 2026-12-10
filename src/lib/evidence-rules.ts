// Shared by the EvidenceFiles collection (server) and the upload form
// (client), so both enforce the same limits. No server-only imports here.

export const EVIDENCE_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const
export const EVIDENCE_ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp"

// Published Figma Make sites run on AWS Lambda, which rejects request bodies
// over about 6 MB, so keep uploads well under that. The form shrinks large
// photos before upload so phone pictures still fit.
export const EVIDENCE_MAX_BYTES = 4 * 1024 * 1024
export const EVIDENCE_MAX_RECORDS = 20
export const EVIDENCE_MAX_FILES = 10
/** Room for a few sentences: enough to describe a receipt or a photo. */
export const EVIDENCE_DESCRIPTION_MAX = 1000

/**
 * Describes what the business shared, not whether it's true: BothSides
 * doesn't review the files, so nothing here is called "verified".
 * - attached: at least one record has a file readers can open
 * - named: records are listed, but none has a file
 * - statement: no records at all, only the owner's statement
 * Computed from the data on every read, never stored, so it can't drift.
 */
export type EvidenceLevel = "attached" | "named" | "statement"

export function evidenceStatusOf(evidence: { file?: unknown }[]) {
  const total = evidence.length
  const attached = evidence.filter((item) => item.file).length
  const level: EvidenceLevel =
    attached > 0 ? "attached" : total > 0 ? "named" : "statement"
  return { level, total, attached }
}

/**
 * Where a record came from, as the business states it. BothSides can't
 * confirm a signature, so the case page always says this is the business's
 * claim, and owner-written records never get a stronger label than that.
 */
export const EVIDENCE_SOURCES = ["owner", "customer", "third-party"] as const
export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number]

export const EVIDENCE_SOURCE_LABELS: Record<
  EvidenceSource,
  { option: string; hint: string; badge: string }
> = {
  owner: {
    option: "Written by us",
    hint: "Notes, logs, or messages your team wrote",
    badge: "Owner-written",
  },
  customer: {
    option: "Signed or sent by the customer",
    hint: "A signed estimate or work order, or the customer's own message",
    badge: "Customer-signed",
  },
  "third-party": {
    option: "From someone else",
    hint: "A bank, carrier, inspector, or other outside source",
    badge: "Third-party",
  },
}

/** The verified reviewer's answer about a record labeled customer-signed. */
export const RECORD_CHECK_ANSWERS = ["confirmed", "disputed"] as const
export type RecordCheckAnswer = (typeof RECORD_CHECK_ANSWERS)[number]

export const isEvidenceSource = (value: unknown): value is EvidenceSource =>
  typeof value === "string" &&
  (EVIDENCE_SOURCES as readonly string[]).includes(value)

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
