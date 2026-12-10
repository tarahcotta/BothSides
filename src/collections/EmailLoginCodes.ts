import type { CollectionConfig } from "payload"
import { isPayloadAdmin } from "../lib/access"

/**
 * One-time sign-in codes sent by email (see src/lib/email-code.ts).
 *
 * Only a keyed hash of each code is stored, never the code. A row lives at
 * most 10 minutes, is deleted the moment it's used, and dies after 5 wrong
 * guesses. Rows also act as the rate-limit log, so nobody but the server can
 * create, read or change them. Admins can read them to investigate abuse.
 */
export const EmailLoginCodes: CollectionConfig = {
  slug: "email-login-codes",
  labels: { singular: "Email sign-in code", plural: "Email sign-in codes" },
  admin: {
    group: "BothSides",
    hidden: true,
    useAsTitle: "email",
  },
  // Codes must really be gone once used or expired: no version history.
  versions: false,
  access: {
    admin: isPayloadAdmin,
    create: () => false,
    read: isPayloadAdmin,
    update: () => false,
    delete: isPayloadAdmin,
  },
  fields: [
    { name: "email", type: "email", required: true, index: true },
    // HMAC of email + code, keyed with the Payload secret.
    { name: "codeHash", type: "text", required: true },
    // HMAC of the requester's IP, for the per-IP rate limit only.
    { name: "ipHash", type: "text", index: true },
    { name: "expiresAt", type: "date", required: true, index: true },
    { name: "attempts", type: "number", defaultValue: 0, min: 0 },
  ],
}
