import { createHash, randomBytes, timingSafeEqual } from "crypto"

/** Hash a profile edit key before it is stored. Only the hash is persisted. */
export function hashEditKey(key: string) {
  return createHash("sha256").update(key).digest("hex")
}

export function newEditKey() {
  return randomBytes(24).toString("base64url")
}

export function editKeyMatches(key: unknown, storedHash: unknown) {
  if (typeof key !== "string" || typeof storedHash !== "string") return false
  const a = Buffer.from(hashEditKey(key), "hex")
  const b = Buffer.from(storedHash, "hex")
  return a.length === b.length && timingSafeEqual(a, b)
}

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
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 48) || "case"
  )
}

export function caseSlug(businessName: string) {
  return `${slugify(businessName)}-${randomBytes(4).toString("hex")}`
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
