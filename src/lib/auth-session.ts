import { randomBytes } from "crypto"
import type { PayloadRequest } from "payload"
import { createAuthToken } from "payload"
import { generatePayloadCookie } from "payload/shared"

/**
 * Shared by every way an app user signs in (Google, emailed code): which
 * pages they may come back to, how a user is found or created by email, and
 * how a normal Payload session cookie is issued.
 */

export const NEXT_ROUTES = new Set([
  "setup-profile",
  "new-case",
  "business-profile",
])
/** Reviewers signing in to reply to a case come back to its reply page. */
export const RESPOND_NEXT = /^respond:([a-z0-9-]{1,80})$/
export const isAllowedNext = (value: string) =>
  NEXT_ROUTES.has(value) || RESPOND_NEXT.test(value)

/** Where a route ("setup-profile", "respond:<slug>") lives in the app. */
export function locationFor(route: string, query = "") {
  const respond = RESPOND_NEXT.exec(route)
  return respond ? `/cases/${respond[1]}/respond${query}` : `/#${route}${query}`
}

/** Where to land after signing in, given what the user asked for. */
export async function landingRoute(
  req: PayloadRequest,
  userId: string | number,
  requested: string,
) {
  // Reviewers don't need a business profile to reply.
  if (RESPOND_NEXT.test(requested)) return requested
  const profiles = await req.payload.count({
    collection: "business-profiles",
    where: { owner: { equals: userId } },
    overrideAccess: true,
    req,
  })
  if (!profiles.totalDocs) return "setup-profile"
  return NEXT_ROUTES.has(requested) ? requested : "business-profile"
}

/**
 * Finds the app user with this (already proven) email, or creates one.
 * One email is one account, however the person signs in: an owner who
 * signed up with Google and later uses an emailed code lands in the same
 * account, and the other way round.
 */
export async function findOrCreateUserByEmail(
  req: PayloadRequest,
  rawEmail: string,
  data: Record<string, unknown> = {},
) {
  const email = rawEmail.trim().toLowerCase()
  const existing = (
    await req.payload.find({
      collection: "users",
      where: { email: { equals: email } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      req,
    })
  ).docs[0]
  if (existing) return existing.id

  const created = await req.payload.create({
    collection: "users",
    data: {
      ...data,
      email,
      // Never shown or used: Payload sessions need a local password to exist.
      password: randomBytes(32).toString("base64url"),
    },
    overrideAccess: true,
    req,
  })
  return created.id
}

/** A Payload session cookie for this user, same as a password login gives. */
export async function sessionCookieFor(
  req: PayloadRequest,
  userId: string | number,
  label: string,
) {
  // Raw read so the user's existing sessions (other devices) are kept.
  const user = await req.payload.db.findOne({
    collection: "users",
    where: { id: { equals: userId } },
    req,
  })
  if (!user) throw new Error("User missing after sign-in")
  const collectionConfig = req.payload.collections.users.config
  const { token } = await createAuthToken({
    collectionConfig,
    email: String((user as { email?: unknown }).email),
    req,
    type: "login",
    label,
    user: { ...user, collection: "users" } as Parameters<
      typeof createAuthToken
    >[0]["user"],
  })
  return generatePayloadCookie({
    collectionAuthConfig: collectionConfig.auth,
    cookiePrefix: req.payload.config.cookiePrefix,
    token,
  }) as string
}
