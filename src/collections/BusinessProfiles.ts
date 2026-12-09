import type { CollectionConfig, FieldAccess } from "payload"
import { APIError } from "payload"
import { appUserId, isPayloadAdmin } from "../lib/access"
import { safeRevalidate, validateOptionalUrl } from "../lib/case-utils"

export const BUSINESS_CATEGORIES = [
  "Restaurant",
  "Auto Services",
  "Home Services",
  "Retail",
] as const

const ownerOrAdmin: FieldAccess = ({ req, doc }) => {
  if (isPayloadAdmin({ req })) return true
  const userId = appUserId(req)
  const owner = doc?.owner
  const ownerId = owner && typeof owner === "object" ? owner.id : owner
  return Boolean(userId) && ownerId === userId
}

/**
 * One profile per business owner. Owners sign in with Google (`users`) and
 * can create one profile and edit only their own. `owner` is set by the
 * server from the signed-in user and can't be changed. Admins manage all.
 */
export const BusinessProfiles: CollectionConfig = {
  slug: "business-profiles",
  labels: { singular: "Business profile", plural: "Business profiles" },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "category", "city", "state", "owner", "updatedAt"],
    group: "BothSides",
  },
  access: {
    read: () => true,
    create: ({ req }) => isPayloadAdmin({ req }) || Boolean(appUserId(req)),
    update: ({ req }) => {
      if (isPayloadAdmin({ req })) return true
      const userId = appUserId(req)
      return userId ? { owner: { equals: userId } } : false
    },
    delete: isPayloadAdmin,
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation !== "create" || isPayloadAdmin({ req })) return data
        const userId = appUserId(req)
        if (!userId) throw new APIError("Sign in to create a profile.", 403)
        const existing = await req.payload.count({
          collection: "business-profiles",
          where: { owner: { equals: userId } },
          overrideAccess: true,
          req,
        })
        if (existing.totalDocs > 0) {
          throw new APIError("You already have a business profile.", 409)
        }
        return { ...data, owner: userId }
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
      access: { read: ownerOrAdmin },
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
      name: "owner",
      type: "relationship",
      relationTo: "users",
      unique: true,
      index: true,
      // Set from the signed-in user in beforeChange; admins can assign it.
      access: {
        read: ownerOrAdmin,
        create: isPayloadAdmin,
        update: isPayloadAdmin,
      },
      admin: { position: "sidebar" },
    },
  ],
}
