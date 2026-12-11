/**
 * Sends transactional email through Resend's HTTP API (installed from the
 * Vercel Marketplace, which provides RESEND_API_KEY). No SDK: one fetch.
 *
 *   RESEND_API_KEY  server-only key
 *   EMAIL_FROM      e.g. "BothSides <sign-in@bothsides.business>"; the domain
 *                   must be verified in Resend.
 *
 * Without a key, outside production, the email is written to the server log
 * so the flow can be tested locally. In production a missing key is an error.
 */

export type OutgoingEmail = {
  to: string
  subject: string
  text: string
  html: string
  /** Overrides EMAIL_FROM, e.g. the notices sender. */
  from?: string
  /** Extra headers, e.g. List-Unsubscribe. */
  headers?: Record<string, string>
}

export class EmailNotConfiguredError extends Error {}

export const emailConfigured = () =>
  Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)

const isProduction = () =>
  process.env.VERCEL_ENV === "production" ||
  (!process.env.VERCEL_ENV && process.env.NODE_ENV === "production")

export async function sendEmail(
  email: OutgoingEmail,
  log: { info: (msg: string) => void },
) {
  const key = process.env.RESEND_API_KEY
  const from = email.from || process.env.EMAIL_FROM
  if (!key || !from) {
    if (isProduction()) throw new EmailNotConfiguredError("RESEND_API_KEY or EMAIL_FROM missing")
    log.info(`[dev email, not sent] to=${email.to} subject="${email.subject}"\n${email.text}`)
    return
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email.to],
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.headers ? { headers: email.headers } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    // Resend's error body names the problem (unverified domain, bad key) and
    // never contains the code, so it's safe to log.
    const detail = await response.text().catch(() => "")
    throw new Error(`Resend ${response.status}: ${detail.slice(0, 300)}`)
  }
}

/**
 * Sender for case notices: NOTICES_FROM, or EMAIL_FROM with its mailbox
 * swapped for "notices" ("BothSides <sign-in@mail.x>" becomes
 * "BothSides <notices@mail.x>"). Same verified domain, so no new DNS.
 */
export function noticesFrom() {
  if (process.env.NOTICES_FROM) return process.env.NOTICES_FROM
  const base = process.env.EMAIL_FROM
  if (!base) return undefined
  return base.includes("<")
    ? base.replace(/<[^@<>]+@/, "<notices@")
    : base.replace(/^[^@\s]+@/, "notices@")
}
