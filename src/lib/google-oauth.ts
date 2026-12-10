import * as oidc from "openid-client"
import type { Endpoint, PayloadRequest } from "payload"
import { generateCookie, parseCookies } from "payload/shared"
import {
  findOrCreateUserByEmail,
  isAllowedNext,
  landingRoute,
  locationFor,
  sessionCookieFor,
} from "./auth-session"

/**
 * Google sign-in for business owners (and reviewers replying to a case), as
 * two Payload endpoints on `users`:
 *
 *   GET /api/users/oauth/google           -> redirects to Google
 *   GET /api/users/oauth/google/callback  -> signs the owner in, back to the app
 *
 * openid-client (OpenID Certified) does the OAuth 2.0 + PKCE exchange and
 * checks the ID token's issuer, audience, expiry and the state. We also
 * require that Google has verified the email address.
 *
 * Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (server-only env vars).
 */

const CALLBACK_PATH = "/api/users/oauth/google/callback"
const COOKIE_PATH = "/api/users/oauth"
const STATE_COOKIE = "bothsides-oauth-state"
const VERIFIER_COOKIE = "bothsides-oauth-verifier"
const NEXT_COOKIE = "bothsides-oauth-next"
const GOOGLE_ISSUER = new URL("https://accounts.google.com")

type AuthError =
  | "not_configured"
  | "cancelled"
  | "expired"
  | "failed"
  | "unverified"

function siteOrigin(req: PayloadRequest) {
  // next.config.ts inlines NEXT_PUBLIC_SITE_URL as localhost when
  // FIGMA_PUBLIC_URL is unset, so it is only trusted inside Figma Make. On
  // Vercel the origin comes from the request, so each preview URL works.
  const configured =
    process.env.FIGMA_PUBLIC_URL ||
    (process.env.VERCEL ? undefined : process.env.NEXT_PUBLIC_SITE_URL)
  if (configured) return new URL(configured).origin
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host")
  const proto = req.headers.get("x-forwarded-proto") || "https"
  if (host) return `${proto.split(",")[0]}://${host.split(",")[0]}`
  return new URL(req.url ?? "http://localhost:3000").origin
}

function redirectUri(req: PayloadRequest) {
  return (
    process.env.GOOGLE_REDIRECT_URI ||
    process.env.FIGMA_PREVIEW_OAUTH_REDIRECT_URI ||
    `${siteOrigin(req)}${CALLBACK_PATH}`
  )
}

let discovered: Promise<oidc.Configuration> | null = null

/** Google's OpenID configuration, fetched once per server process. */
function googleConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) return null
  discovered ??= oidc
    .discovery(GOOGLE_ISSUER, clientId, clientSecret)
    .catch((error) => {
      discovered = null // retry on the next request
      throw error
    })
  return discovered
}

function tempCookie(
  req: PayloadRequest,
  name: string,
  value: string,
  maxAge = 600,
) {
  return generateCookie<false>({
    name,
    value,
    path: COOKIE_PATH,
    httpOnly: true,
    sameSite: "Lax",
    secure: siteOrigin(req).startsWith("https:"),
    maxAge,
    returnCookieAsObject: false,
  })
}

function redirect(location: string, cookies: string[] = []) {
  const headers = new Headers({
    Location: location,
    "Cache-Control": "no-store",
  })
  for (const cookie of cookies) headers.append("Set-Cookie", cookie)
  return new Response(null, { status: 302, headers })
}

function clearTempCookies(req: PayloadRequest) {
  return [STATE_COOKIE, VERIFIER_COOKIE, NEXT_COOKIE].map((name) =>
    tempCookie(req, name, "", 0),
  )
}

function appRedirect(
  req: PayloadRequest,
  route: string,
  error?: AuthError,
  cookies: string[] = [],
) {
  const query = error ? `?auth_error=${error}` : ""
  // A reviewer who started from a case's reply page goes back there, even
  // when sign-in fails, instead of to the business setup form.
  const next = error
    ? (req.searchParams?.get("next") ?? parseCookies(req.headers).get(NEXT_COOKIE) ?? "")
    : route
  return redirect(locationFor(next, query), [
    ...clearTempCookies(req),
    ...cookies,
  ])
}

export const googleStartEndpoint: Endpoint = {
  path: "/oauth/google",
  method: "get",
  disableAuth: true,
  handler: async (req) => {
    const configPromise = googleConfig()
    if (!configPromise)
      return appRedirect(req, "setup-profile", "not_configured")
    let config: oidc.Configuration
    try {
      config = await configPromise
    } catch (error) {
      req.payload.logger.error({
        err: error,
        msg: "Google sign-in: discovery failed",
      })
      return appRedirect(req, "setup-profile", "failed")
    }

    const requested = req.searchParams?.get("next") ?? ""
    const next = isAllowedNext(requested) ? requested : ""
    // In Figma Make preview the platform relays the callback by state prefix.
    const state = `${process.env.FIGMA_PREVIEW_OAUTH_STATE_PREFIX ?? ""}${oidc.randomState()}`
    const verifier = oidc.randomPKCECodeVerifier()
    const url = oidc.buildAuthorizationUrl(config, {
      redirect_uri: redirectUri(req),
      scope: "openid email profile",
      code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
      state,
      prompt: "select_account",
    })

    return redirect(url.toString(), [
      tempCookie(req, STATE_COOKIE, state),
      tempCookie(req, VERIFIER_COOKIE, verifier),
      tempCookie(req, NEXT_COOKIE, next),
    ])
  },
}

type GoogleClaims = {
  sub?: string
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
}

export const googleCallbackEndpoint: Endpoint = {
  path: "/oauth/google/callback",
  method: "get",
  disableAuth: true,
  handler: async (req) => {
    const configPromise = googleConfig()
    if (!configPromise)
      return appRedirect(req, "setup-profile", "not_configured")

    const params = req.searchParams
    if (params?.get("error"))
      return appRedirect(req, "setup-profile", "cancelled")

    const cookies = parseCookies(req.headers)
    const state = params?.get("state")
    const code = params?.get("code")
    const verifier = cookies.get(VERIFIER_COOKIE)
    if (!state || !code || !verifier || state !== cookies.get(STATE_COOKIE)) {
      return appRedirect(req, "setup-profile", "expired")
    }

    let claims: GoogleClaims | undefined
    try {
      const config = await configPromise
      const callbackUrl = new URL(redirectUri(req))
      callbackUrl.search = params?.toString() ?? ""
      const tokens = await oidc.authorizationCodeGrant(config, callbackUrl, {
        pkceCodeVerifier: verifier,
        expectedState: state,
        idTokenExpected: true,
      })
      claims = tokens.claims() as GoogleClaims | undefined
    } catch (error) {
      req.payload.logger.error({
        err: error,
        msg: "Google sign-in: code exchange failed",
      })
      return appRedirect(req, "setup-profile", "failed")
    }

    if (typeof claims?.sub !== "string" || typeof claims.email !== "string") {
      return appRedirect(req, "setup-profile", "failed")
    }
    if (claims.email_verified !== true) {
      return appRedirect(req, "setup-profile", "unverified")
    }

    try {
      const userId = await findOrCreateUser(
        req,
        claims as Required<GoogleClaims>,
      )
      const authCookie = await sessionCookieFor(req, userId, "Google sign-in")
      const route = await landingRoute(
        req,
        userId,
        cookies.get(NEXT_COOKIE) ?? "",
      )
      return appRedirect(req, route, undefined, [authCookie])
    } catch (error) {
      req.payload.logger.error({
        err: error,
        msg: "Google sign-in: session failed",
      })
      return appRedirect(req, "setup-profile", "failed")
    }
  },
}

async function findOrCreateUser(
  req: PayloadRequest,
  claims: Required<GoogleClaims>,
) {
  const email = claims.email.toLowerCase()
  const profileData = {
    name: claims.name?.slice(0, 120) || undefined,
    avatarUrl: claims.picture?.startsWith("https://")
      ? claims.picture.slice(0, 500)
      : undefined,
  }

  const bySub = await req.payload.find({
    collection: "users",
    where: { googleSub: { equals: claims.sub } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  // Otherwise match by email, so an owner who signed up with an emailed
  // code (or was added by an admin) keeps one account.
  const userId =
    bySub.docs[0]?.id ??
    (await findOrCreateUserByEmail(req, email, {
      ...profileData,
      googleSub: claims.sub,
    }))

  await req.payload.update({
    collection: "users",
    id: userId,
    data: { ...profileData, email, googleSub: claims.sub },
    overrideAccess: true,
    req,
  })
  return userId
}
