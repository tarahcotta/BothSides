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

export type VerificationLevel = "verified" | "partial" | "unverified"

/**
 * A case is "verified" only when every record it lists has a file behind it.
 * Computed from the data on every read, never stored, so it can't drift.
 */
export function verificationOf(evidence: { file?: unknown }[]) {
  const total = evidence.length
  const attached = evidence.filter((item) => item.file).length
  const level: VerificationLevel =
    total > 0 && attached === total
      ? "verified"
      : attached > 0
        ? "partial"
        : "unverified"
  return { level, total, attached }
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
