import { createHash } from "crypto"
import type { CollectionConfig, FieldAccess, Where } from "payload"
import { APIError } from "payload"
import { appUserId, isPayloadAdmin } from "../lib/access"
import { safeRevalidate } from "../lib/case-utils"
import {
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MIME_TYPES,
} from "../lib/evidence-rules"

const serverOwned = { create: () => false, update: () => false }
const adminOnly: FieldAccess = ({ req }) => isPayloadAdmin({ req })

/** Public files: attached to a published case and not taken down. */
const PUBLIC_FILES: Where = {
  and: [
    { attached: { equals: true } },
    {
      or: [
        { takenDown: { equals: false } },
        { takenDown: { exists: false } },
      ],
    },
  ],
}

const ownerOrAdmin: FieldAccess = ({ req, doc }) => {
  if (isPayloadAdmin({ req })) return true
  const owner = doc?.owner
  const ownerId = owner && typeof owner === "object" ? owner.id : owner
  return Boolean(appUserId(req)) && ownerId === appUserId(req)
}

/**
 * Files a business owner uploads to back up a case (receipts, call logs,
 * photos). Kept apart from Media so owners can upload here without getting
 * write access to site media.
 *
 * A file is private to its owner until it's attached to a published case;
 * then anyone with the case link can open it. Owners can delete a file they
 * uploaded by mistake, but only while it isn't attached to a case.
 * `owner`, `sha256` and `attached` are set by the server only.
 *
 * Moderators can take a file down after a report (`takenDown`). It then stops
 * being served to anyone but its owner and admins, and the case shows
 * "File removed by BothSides" in its place.
 */
export const EvidenceFiles: CollectionConfig = {
  slug: "evidence-files",
  labels: { singular: "Evidence file", plural: "Evidence files" },
  admin: {
    useAsTitle: "filename",
    defaultColumns: ["filename", "owner", "mimeType", "filesize", "createdAt"],
    group: "BothSides",
  },
  access: {
    read: ({ req }) => {
      if (isPayloadAdmin({ req })) return true
      const userId = appUserId(req)
      // Owners still see their own taken-down files, so they know what
      // was removed.
      return userId
        ? { or: [PUBLIC_FILES, { owner: { equals: userId } }] }
        : PUBLIC_FILES
    },
    create: ({ req }) => isPayloadAdmin({ req }) || Boolean(appUserId(req)),
    update: isPayloadAdmin,
    delete: ({ req }) => {
      if (isPayloadAdmin({ req })) return true
      const userId = appUserId(req)
      return userId
        ? { owner: { equals: userId }, attached: { not_equals: true } }
        : false
    },
  },
  upload: {
    mimeTypes: [...EVIDENCE_MIME_TYPES],
  },
  hooks: {
    beforeOperation: [
      ({ operation, req, args }) => {
        if (operation !== "create" && operation !== "update") return args
        const file = req.file
        if (file && file.size > EVIDENCE_MAX_BYTES) {
          throw new APIError(
            `Files must be ${EVIDENCE_MAX_BYTES / (1024 * 1024)} MB or smaller.`,
            413,
          )
        }
        return args
      },
    ],
    beforeChange: [
      ({ data, operation, req }) => {
        const next = { ...data }
        if (req.file?.data) {
          next.sha256 = createHash("sha256").update(req.file.data).digest("hex")
        }
        if (operation === "create" && !isPayloadAdmin({ req })) {
          const userId = appUserId(req)
          if (!userId) throw new APIError("Sign in to upload files.", 403)
          next.owner = userId
        }
        return next
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (Boolean(doc.takenDown) === Boolean(previousDoc?.takenDown)) {
          return doc
        }
        // Clear the cached pages of every case that shows this file.
        const cases = await req.payload.find({
          collection: "cases",
          where: {
            or: [
              { "evidence.file": { equals: doc.id } },
              { "revisions.evidence.file": { equals: doc.id } },
            ],
          },
          depth: 0,
          limit: 50,
          overrideAccess: true,
          select: { slug: true },
          req,
        })
        await safeRevalidate([
          "/",
          ...cases.docs.flatMap((item) => [
            `/cases/${item.slug}`,
            `/cases/${item.slug}/report`,
          ]),
        ])
        return doc
      },
    ],
  },
  fields: [
    {
      name: "owner",
      type: "relationship",
      relationTo: "users",
      index: true,
      access: { ...serverOwned, read: ownerOrAdmin },
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      // Fingerprint of the stored bytes, so a copy can be matched later.
      name: "sha256",
      type: "text",
      index: true,
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      // Set by the Cases collection: true only while a case readers can see
      // uses this file (see refreshFileVisibility in src/lib/case-files.ts).
      name: "attached",
      type: "checkbox",
      defaultValue: false,
      index: true,
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "takenDown",
      label: "Taken down by moderators",
      type: "checkbox",
      defaultValue: false,
      index: true,
      access: { create: adminOnly, update: adminOnly },
      admin: {
        position: "sidebar",
        description:
          "Stops serving the file to readers. To erase it for good, delete the file.",
      },
    },
    {
      name: "takedownNote",
      type: "textarea",
      maxLength: 2000,
      access: { read: adminOnly, create: adminOnly, update: adminOnly },
      admin: { position: "sidebar" },
    },
  ],
}
