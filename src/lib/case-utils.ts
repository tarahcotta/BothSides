import { randomBytes } from "crypto"

/** Only allow http(s) links; anything else (javascript:, data:) is rejected. */
export function isSafeHttpUrl(value: unknown) {
  if (typeof value !== "string" || !value) return false
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

/** Payload field validator for optional http(s) URLs. */
export function validateOptionalUrl(value: unknown) {
  if (value === undefined || value === null || value === "") return true
  return isSafeHttpUrl(value) || "Enter a full link starting with https://"
}

export function slugify(value: string) {
  return (
    value
      // "Café" -> "cafe", "Rosa's" -> "rosas" rather than "caf" and "rosa-s".
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/['’]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || "case"
  )
}

/** Words that make a link longer without helping anyone recognize it. */
const FILLER_WORDS = new Set(["the", "and", "llc", "inc", "co", "ltd", "corp"])

/** Letters and digits that can't be misread: no 0/o, 1/l/i. */
const CODE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz"
const SLUG_NAME_MAX = 24
const SLUG_CODE_LENGTH = 5

/**
 * The readable part of a case link: the business name, shortened at a word
 * boundary so the whole link fits on one line in a review reply.
 */
export function slugName(businessName: string) {
  const words = slugify(businessName).split("-").filter(Boolean)
  const kept = words.filter((word) => !FILLER_WORDS.has(word))
  const parts = kept.length ? kept : words
  let name = ""
  for (const word of parts) {
    const next = name ? `${name}-${word}` : word
    if (next.length > SLUG_NAME_MAX) break
    name = next
  }
  return name || parts.join("-").slice(0, SLUG_NAME_MAX) || "case"
}

/**
 * A short, typeable case slug such as `rosas-bakery-k7m3x`. Review sites don't
 * always make links clickable, so readers may have to type it: 5 characters
 * from an alphabet without look-alikes give ~28 million codes per name.
 */
export function caseSlug(businessName: string) {
  const bytes = randomBytes(SLUG_CODE_LENGTH)
  const code = Array.from(
    bytes,
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length],
  ).join("")
  return `${slugName(businessName)}-${code}`
}

/**
 * Clean up a slug a reader typed or pasted: capital letters, and punctuation
 * that stuck to the end of the link in a sentence ("…/cases/abc-k7m3x.").
 */
export function normalizeSlug(value: string) {
  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    // Malformed escapes: clean up the raw text instead.
  }
  return decoded
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+$/, "")
}

/**
 * revalidatePath throws outside a Next.js request (e.g. Payload CLI/seed runs),
 * so collection hooks call it through this guard.
 */
export async function safeRevalidate(paths: Array<string | null | undefined>) {
  try {
    const { revalidatePath } = await import("next/cache")
    for (const path of new Set(paths.filter(Boolean) as string[])) {
      revalidatePath(path)
    }
  } catch {
    // Not running inside Next.js; nothing to invalidate.
  }
}
