import type { PayloadRequest } from "payload"

type WithReq = { req: Pick<PayloadRequest, "user"> }

/**
 * Admins (CMS editors) and app users (business owners signed in with Google)
 * share Payload's auth cookie, so "someone is logged in" is not the same as
 * "an admin is logged in". Always check which collection the user came from.
 */
export const isPayloadAdmin = ({ req }: WithReq) =>
  req.user?.collection === "admins"

export const isAppUser = ({ req }: WithReq) => req.user?.collection === "users"

export const appUserId = (req: Pick<PayloadRequest, "user">) =>
  req.user?.collection === "users" ? req.user.id : null
