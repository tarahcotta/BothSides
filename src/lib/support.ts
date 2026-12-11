/**
 * The optional "Buy me a coffee" support link.
 *
 * Set NEXT_PUBLIC_SUPPORT_URL (for example https://buymeacoffee.com/yourname)
 * and redeploy: Next.js inlines NEXT_PUBLIC_* values at build time. Unset, or
 * not an https URL, and every support link stays hidden.
 *
 * The link is a plain anchor. No Buy Me a Coffee widget or script is loaded,
 * so there are no third-party trackers and no layout shift. It only appears
 * on Home (footer) and About (end of page), never on case pages, forms or
 * policy pages, so support never sits next to a case.
 */
export function supportUrl(
  value: string | undefined = process.env.NEXT_PUBLIC_SUPPORT_URL,
): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    return url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}
