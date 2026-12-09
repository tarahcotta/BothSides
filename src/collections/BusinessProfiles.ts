import type { CollectionConfig } from "payload"
import { APIError } from "payload"
import {
  editKeyMatches,
  hashEditKey,
  safeRevalidate,
  validateOptionalUrl,
} from "../lib/case-utils"

export const BUSINESS_CATEGORIES = [
  "Restaurant",
  "Auto Services",
  "Home Services",
  "Retail",
] as const

const isAdmin = ({ req }: { req: { user?: unknown } }) => Boolean(req.user)

/**
 * Business owners don't have accounts yet. A profile is created through the
 * app's server action, which generates a random edit key, returns it to the
 * owner's browser once, and stores only its hash here. Updates and new cases
 * must present that key through `req.context` (server-set, so it can't be
 * spoofed over REST). Admins can manage everything.
 */
export const BusinessProfiles: CollectionConfig = {
  slug: "business-profiles",
  labels: { singular: "Business profile", plural: "Business profiles" },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "category", "city", "state", "updatedAt"],
    group: "BothSides",
  },
  access: {
    read: () => true,
    create: ({ req }) => Boolean(req.user) || req.context?.viaApp === true,
    update: ({ req }) =>
      Boolean(req.user) || typeof req.context?.profileKey === "string",
    delete: isAdmin,
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        if (req.user) return data
        if (operation === "create") {
          const key = req.context?.newEditKey
          if (typeof key !== "string" || key.length < 16) {
            throw new APIError("Missing edit key.", 403)
          }
          return { ...data, editKeyHash: hashEditKey(key) }
        }
        // Payload loads originalDoc with hidden fields and access overridden.
        if (
          !editKeyMatches(req.context?.profileKey, originalDoc?.editKeyHash)
        ) {
          throw new APIError("You can't edit this business profile.", 403)
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        // Case pages show the business name/location from this profile.
        const cases = await req.payload.find({
          collection: "cases",
          where: { business: { equals: doc.id } },
          depth: 0,
          limit: 500,
          pagination: false,
          overrideAccess: true,
          select: { slug: true },
          req,
        })
        await safeRevalidate([
          "/",
          ...cases.docs.map((item) => `/cases/${item.slug}`),
        ])
        return doc
      },
    ],
  },
  fields: [
    { name: "name", type: "text", required: true, maxLength: 120 },
    {
      name: "category",
      type: "select",
      required: true,
      options: BUSINESS_CATEGORIES.map((value) => ({ label: value, value })),
    },
    {
      type: "row",
      fields: [
        { name: "city", type: "text", required: true, maxLength: 80 },
        { name: "state", type: "text", required: true, maxLength: 40 },
      ],
    },
    {
      name: "ownerName",
      type: "text",
      required: true,
      maxLength: 120,
      // Not shown on any public page, so keep it out of public API reads.
      access: { read: isAdmin },
    },
    {
      name: "reviewLink",
      type: "text",
      maxLength: 500,
      validate: validateOptionalUrl,
    },
    {
      type: "collapsible",
      label: "Social links",
      fields: [
        {
          name: "instagramUrl",
          type: "text",
          maxLength: 500,
          validate: validateOptionalUrl,
        },
        {
          name: "facebookUrl",
          type: "text",
          maxLength: 500,
          validate: validateOptionalUrl,
        },
        {
          name: "tiktokUrl",
          type: "text",
          maxLength: 500,
          validate: validateOptionalUrl,
        },
      ],
    },
    {
      name: "editKeyHash",
      type: "text",
      hidden: true,
      access: { read: () => false, create: () => false, update: () => false },
    },
  ],
}
