import { createHmac, randomInt, timingSafeEqual } from "crypto"
import type { Endpoint, PayloadRequest } from "payload"
import {
  findOrCreateUserByEmail,
  isAllowedNext,
  landingRoute,
  locationFor,
  sessionCookieFor,
} from "./auth-session"
import { EmailNotConfiguredError, sendEmail } from "./send-email"

/**
 * Passwordless sign-in and sign-up with a code sent by email, as two Payload
 * endpoints on `users`:
 *
 *   POST /api/users/email-code          { email }               -> emails a code
 *   POST /api/users/email-code/verify   { email, code, next }   -> starts a session
 *
 * - The answer to a request is the same whether or not the email has an
 *   account, so the form can't be used to find out who uses BothSides. The
 *   account is only created once the code is verified.
 * - Codes are 6 digits, live 10 minutes, work once, and only the newest code
 *   for an email counts. 5 wrong guesses kill a code.
 * - Only an HMAC (keyed with the Payload secret) of each code is stored.
 * - Rate limits: one code per email per 30 s, 5 per email per hour, 20 per
 *   IP per hour. With 5 guesses per code that caps guessing at 25 tries per
 *   email per hour out of a million codes.
 * - An existing account with the same email (e.g. from Google) is reused.
 */

const CODE_TTL_MS = 10 * 60 * 1000
const MAX_ATTEMPTS = 5
const RESEND_COOLDOWN_MS = 30 * 1000
const PER_EMAIL_PER_HOUR = 5
const PER_IP_PER_HOUR = 20
const HOUR_MS = 60 * 60 * 1000
const KEEP_ROWS_MS = 24 * HOUR_MS
const COLLECTION = "email-login-codes" as const
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Result =
  | { ok: true; redirect?: string }
  | {
      ok: false
      error: string
      code?: "invalid_email" | "rate_limited" | "wrong_code" | "expired" | "unavailable"
      retryAfter?: number
    }

function json(body: Result, status = 200, cookies: string[] = []) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  })
  for (const cookie of cookies) headers.append("Set-Cookie", cookie)
  return new Response(JSON.stringify(body), { status, headers })
}

const hmac = (req: PayloadRequest, value: string) =>
  createHmac("sha256", req.payload.secret).update(value).digest("hex")

const codeHash = (req: PayloadRequest, email: string, code: string) =>
  hmac(req, `email-code:${email}:${code}`)

function clientIp(req: PayloadRequest) {
  const header =
    req.headers.get("x-vercel-forwarded-for") ||
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for") ||
    ""
  return header.split(",")[0].trim() || "unknown"
}

/** Blocks cross-site posts (login CSRF). Browsers always send Origin on POST. */
function sameOrigin(req: PayloadRequest) {
  const origin = req.headers.get("origin")
  if (!origin) return true
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host")
  try {
    return new URL(origin).host === host?.split(",")[0].trim()
  } catch {
    return false
  }
}

async function readBody(req: PayloadRequest) {
  try {
    const body = typeof req.json === "function" ? await req.json() : {}
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function normalizeEmail(value: unknown) {
  if (typeof value !== "string") return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : null
}

async function countSince(
  req: PayloadRequest,
  field: "email" | "ipHash",
  value: string,
  sinceMs: number,
) {
  const { totalDocs } = await req.payload.count({
    collection: COLLECTION,
    where: {
      [field]: { equals: value },
      createdAt: { greater_than: new Date(Date.now() - sinceMs).toISOString() },
    },
    overrideAccess: true,
    req,
  })
  return totalDocs
}

function codeEmail(code: string) {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`
  return {
    // No code in the subject: subjects show on locked phones and in
    // notification previews.
    subject: "Your BothSides sign-in code",
    text: [
      `Your BothSides sign-in code is ${spaced}.`,
      "",
      "Type it on the page where you asked for it. It works once and expires in 10 minutes.",
      "",
      "If you didn't ask for this code, you can ignore this email. Nobody can sign in without it.",
    ].join("\n"),
    html: `<div style="font-family:system-ui,-apple-system,sans-serif;color:#1c1917;line-height:1.5;max-width:480px">
<p>Your BothSides sign-in code is</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:8px 0 16px">${spaced}</p>
<p>Type it on the page where you asked for it. It works once and expires in 10 minutes.</p>
<p style="color:#57534e;font-size:14px">If you didn't ask for this code, you can ignore this email. Nobody can sign in without it.</p>
</div>`,
  }
}

export const emailCodeRequestEndpoint: Endpoint = {
  path: "/email-code",
  method: "post",
  disableAuth: true,
  handler: async (req) => {
    if (!sameOrigin(req)) return json({ ok: false, error: "Forbidden." }, 403)
    const body = await readBody(req)
    const email = normalizeEmail(body.email)
    if (!email) {
      return json(
        { ok: false, code: "invalid_email", error: "Enter a full email address, like name@example.com." },
        400,
      )
    }
    const ipHash = hmac(req, `ip:${clientIp(req)}`)

    // Housekeeping: rows older than a day are no use even for rate limits.
    await req.payload.delete({
      collection: COLLECTION,
      where: { createdAt: { less_than: new Date(Date.now() - KEEP_ROWS_MS).toISOString() } },
      overrideAccess: true,
      req,
    })

    const last = (
      await req.payload.find({
        collection: COLLECTION,
        where: { email: { equals: email } },
        sort: "-createdAt",
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
    ).docs[0]
    const sinceLast = last ? Date.now() - new Date(last.createdAt).getTime() : Infinity
    if (sinceLast < RESEND_COOLDOWN_MS) {
      const retryAfter = Math.ceil((RESEND_COOLDOWN_MS - sinceLast) / 1000)
      return json(
        { ok: false, code: "rate_limited", retryAfter, error: `We just sent a code. You can ask for another in ${retryAfter} seconds.` },
        429,
      )
    }
    if (
      (await countSince(req, "email", email, HOUR_MS)) >= PER_EMAIL_PER_HOUR ||
      (await countSince(req, "ipHash", ipHash, HOUR_MS)) >= PER_IP_PER_HOUR
    ) {
      return json(
        { ok: false, code: "rate_limited", retryAfter: 900, error: "Too many codes asked for. Wait 15 minutes, or continue with Google." },
        429,
      )
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, "0")
    const row = await req.payload.create({
      collection: COLLECTION,
      data: {
        email,
        codeHash: codeHash(req, email, code),
        ipHash,
        expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
        attempts: 0,
      },
      overrideAccess: true,
      req,
    })

    try {
      await sendEmail({ to: email, ...codeEmail(code) }, req.payload.logger)
    } catch (error) {
      // Don't count a code that never arrived against the limits.
      await req.payload.delete({ collection: COLLECTION, id: row.id, overrideAccess: true, req })
      req.payload.logger.error({ err: error, msg: "Email sign-in: sending failed" })
      return json(
        {
          ok: false,
          code: "unavailable",
          error:
            error instanceof EmailNotConfiguredError
              ? "Email sign-in isn't switched on yet. Continue with Google for now."
              : "We couldn't send the email just now. Try again in a minute, or continue with Google.",
        },
        503,
      )
    }
    return json({ ok: true })
  },
}

export const emailCodeVerifyEndpoint: Endpoint = {
  path: "/email-code/verify",
  method: "post",
  disableAuth: true,
  handler: async (req) => {
    if (!sameOrigin(req)) return json({ ok: false, error: "Forbidden." }, 403)
    const body = await readBody(req)
    const email = normalizeEmail(body.email)
    const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : ""
    const requested = typeof body.next === "string" ? body.next : ""
    const next = isAllowedNext(requested) ? requested : ""
    if (!email || code.length !== 6) {
      return json({ ok: false, code: "wrong_code", error: "Enter the 6-digit code from the email." }, 400)
    }

    const expired = () =>
      json({ ok: false, code: "expired", error: "That code has expired. Send a new one." }, 400)

    // Only the newest code counts, so asking for a new one retires the old.
    const row = (
      await req.payload.find({
        collection: COLLECTION,
        where: { email: { equals: email } },
        sort: "-createdAt",
        limit: 1,
        depth: 0,
        overrideAccess: true,
        req,
      })
    ).docs[0]
    const attempts = row?.attempts ?? 0
    if (!row || new Date(row.expiresAt).getTime() < Date.now() || attempts >= MAX_ATTEMPTS) {
      return expired()
    }

    const expected = Buffer.from(row.codeHash, "hex")
    const actual = Buffer.from(codeHash(req, email, code), "hex")
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await req.payload.update({
        collection: COLLECTION,
        id: row.id,
        data: { attempts: attempts + 1 },
        overrideAccess: true,
        req,
      })
      if (attempts + 1 >= MAX_ATTEMPTS) {
        return json({ ok: false, code: "expired", error: "Too many wrong tries. Send a new code." }, 400)
      }
      return json({ ok: false, code: "wrong_code", error: "That code isn't right. Check the email and try again." }, 400)
    }

    // Single use: whoever deletes the row first wins a race between two
    // requests with the same code.
    const used = await req.payload.delete({
      collection: COLLECTION,
      where: { id: { equals: row.id } },
      overrideAccess: true,
      req,
    })
    if (used.docs.length !== 1) return expired()
    await req.payload.delete({
      collection: COLLECTION,
      where: { email: { equals: email } },
      overrideAccess: true,
      req,
    })

    try {
      const userId = await findOrCreateUserByEmail(req, email)
      const cookie = await sessionCookieFor(req, userId, "Email code")
      const route = await landingRoute(req, userId, next)
      return json({ ok: true, redirect: locationFor(route) }, 200, [cookie])
    } catch (error) {
      req.payload.logger.error({ err: error, msg: "Email sign-in: session failed" })
      return json(
        { ok: false, code: "unavailable", error: "Something went wrong signing you in. Send a new code and try again." },
        500,
      )
    }
  },
}
