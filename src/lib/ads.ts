/**
 * Display ads (Google AdSense), off unless a publisher ID is set.
 *
 * Guardrails, decided Dec 11 2026:
 * - Ads only render where <AdSlot> is placed: Home and About. Never on case
 *   pages, forms, sign-in, policy pages or the reviewer reply page, so an ad
 *   can't sit next to a dispute and look like it takes a side.
 * - Non-personalized ads only (npa=1). Visitors in the EEA, UK and
 *   Switzerland get Google's own consent message, switched on in AdSense
 *   (Privacy & messaging), not built here.
 * - AdSense Auto ads must stay OFF: the script stays loaded while the visitor
 *   moves to other hash views (#new-case etc.), and Auto ads would place ads
 *   there.
 *
 * These values are public by design (they appear in the page and in ads.txt),
 * so NEXT_PUBLIC_ is right here. They are read at build time: redeploy after
 * changing them.
 */

const CLIENT_PATTERN = /^ca-pub-\d{10,20}$/
const SLOT_PATTERN = /^\d{6,20}$/

export type AdPlacement = "home" | "about"

function clean(value: string | undefined, pattern: RegExp) {
  const trimmed = value?.trim()
  return trimmed && pattern.test(trimmed) ? trimmed : null
}

// Literal process.env reads so Next.js can inline them into the client bundle.
export const adsenseClient = clean(
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT,
  CLIENT_PATTERN,
)

const slots: Record<AdPlacement, string | null> = {
  home: clean(process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME, SLOT_PATTERN),
  about: clean(process.env.NEXT_PUBLIC_ADSENSE_SLOT_ABOUT, SLOT_PATTERN),
}

/** The ad unit ID for a placement, or null when ads are off there. */
export function adSlotFor(placement: AdPlacement) {
  return adsenseClient ? slots[placement] : null
}

/** The ads.txt line Google expects, or null when ads are off. */
export function adsTxtLine() {
  if (!adsenseClient) return null
  const publisherId = adsenseClient.replace(/^ca-/, "")
  // f08c47fec0942fa0 is Google's fixed certification authority ID.
  return `google.com, ${publisherId}, DIRECT, f08c47fec0942fa0`
}
