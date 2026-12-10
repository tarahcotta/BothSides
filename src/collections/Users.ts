import type { CollectionConfig } from "payload"
import { APIError } from "payload"
import { isPayloadAdmin } from "../lib/access"
import {
  googleCallbackEndpoint,
  googleStartEndpoint,
} from "../lib/google-oauth"
import {
  emailCodeRequestEndpoint,
  emailCodeVerifyEndpoint,
} from "../lib/email-code"

const NO_PASSWORD_OPERATIONS = new Set([
  "login",
  "forgotPassword",
  "resetPassword",
])

/**
 * Business owners and reviewers. They sign in with Google or with a one-time
 * code sent by email (src/lib/email-code.ts). Both find or create the user by
 * email and start a normal Payload session, so `req.user` works everywhere
 * (server actions, access control, REST).
 *
 * Payload's JWT sessions need the local strategy enabled, so each user gets a
 * random password nobody knows, and password login/reset is blocked.
 * This is NOT the Payload Admin collection: `access.admin` keeps owners out of
 * /admin.
 */
export const Users: CollectionConfig = {
  slug: "users",
  // Business owners, and reviewers who reply to a case (no business profile).
  labels: { singular: "App user", plural: "App users" },
  admin: {
    useAsTitle: "email",
    defaultColumns: ["name", "email", "createdAt"],
    group: "BothSides",
  },
  auth: {
    // 30 days, so owners aren't asked to sign in every couple of hours.
    tokenExpiration: 60 * 60 * 24 * 30,
    cookies: { sameSite: "Lax" },
  },
  access: {
    admin: isPayloadAdmin,
    create: () => false,
    read: ({ req }) => {
      if (isPayloadAdmin({ req })) return true
      if (req.user?.collection === "users") {
        return { id: { equals: req.user.id } }
      }
      return false
    },
    update: isPayloadAdmin,
    delete: isPayloadAdmin,
    unlock: isPayloadAdmin,
  },
  endpoints: [
    googleStartEndpoint,
    googleCallbackEndpoint,
    emailCodeRequestEndpoint,
    emailCodeVerifyEndpoint,
  ],
  hooks: {
    beforeOperation: [
      ({ operation, args }) => {
        if (NO_PASSWORD_OPERATIONS.has(operation)) {
          throw new APIError("Sign in with Google or an emailed code.", 403)
        }
        return args
      },
    ],
  },
  fields: [
    // Email is added by `auth`. It is proven by Google or by an emailed code.
    { name: "name", type: "text", maxLength: 120 },
    { name: "avatarUrl", type: "text", maxLength: 500 },
    {
      // Google's stable account id. Emails can change; this can't.
      name: "googleSub",
      type: "text",
      unique: true,
      index: true,
      access: {
        read: isPayloadAdmin,
        create: () => false,
        update: () => false,
      },
      admin: { readOnly: true, position: "sidebar" },
    },
  ],
}
