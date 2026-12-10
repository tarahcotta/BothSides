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

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
