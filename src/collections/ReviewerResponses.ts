import { randomBytes } from "crypto"
import type { Access, CollectionConfig, FieldAccess, Where } from "payload"
import { APIError } from "payload"
import { appUserId, isPayloadAdmin } from "../lib/access"
import { safeRevalidate } from "../lib/case-utils"
import { notifyOwner } from "../lib/owner-notices"
import {
  REVIEWER_RESPONSE_MAX,
  REVIEWER_RESPONSE_MIN,
  REVIEWER_STATUSES,
  claimCodeFrom,
} from "../lib/reviewer-rules"

const serverOwned = { create: () => false, update: () => false }

const idOf = (value: unknown) =>
  value && typeof value === "object"
    ? (value as { id: string | number }).id
    : (value as string | number | null | undefined)

/** Admins, or the person who wrote this reply. */
const adminOrAuthorField: FieldAccess = ({ req, doc }) =>
  isPayloadAdmin({ req }) ||
  Boolean(appUserId(req) && idOf(doc?.author) === appUserId(req))

const ownReplies: Access = ({ req }) => {
  if (isPayloadAdmin({ req })) return true
  const userId = appUserId(req)
  return userId ? { author: { equals: userId } } : false
}

const published: Where = { status: { equals: "published" } }

async function caseSlugOf(req: Parameters<Access>[0]["req"], caseId: unknown) {
  if (caseId == null) return null
  const found = await req.payload.findByID({
    collection: "cases",
    id: caseId as string,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  return found?.slug ?? null
}

/**
 * The reviewer's side of a case. Anyone signed in with Google can say they
 * wrote the review and post a reply, but it stays private until an admin
 * finds that reply's claim code in the original Google/Yelp review. Only the
 * real reviewer can edit that review, so the business can't fake this side.
 */
export const ReviewerResponses: CollectionConfig = {
  slug: "reviewer-responses",
  labels: { singular: "Reviewer reply", plural: "Reviewer replies" },
  admin: {
    useAsTitle: "claimCode",
    defaultColumns: ["claimCode", "case", "status", "codeAddedAt", "createdAt"],
    group: "BothSides",
    description:
      "To check a reply: open its case, follow “View the original review”, and look for the claim code in the review text. Publish only if it’s there.",
  },
  defaultSort: "-createdAt",
  access: {
    read: ({ req }) => {
      if (isPayloadAdmin({ req })) return true
      const userId = appUserId(req)
      return userId
        ? { or: [published, { author: { equals: userId } }] }
        : published
    },
    create: ({ req }) => Boolean(appUserId(req)),
    update: ownReplies,
    // The author can withdraw their reply; admins can remove any.
    delete: ownReplies,
  },
  hooks: {
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (operation !== "create" || !data) return data
        const userId = appUserId(req)
        if (!userId) throw new APIError("Sign in with Google to reply.", 403)
        const caseId = idOf(data.case)
        const caseDoc = caseId
          ? await req.payload.findByID({
              collection: "cases",
              id: caseId,
              depth: 1,
              overrideAccess: true,
              disableErrors: true,
              req,
            })
          : null
        if (!caseDoc) throw new APIError("That case doesn’t exist.", 400)
        const business = caseDoc.business as { owner?: unknown } | null
        if (idOf(business?.owner) === userId) {
          throw new APIError(
            "You published this case, so you can’t reply as the reviewer.",
            403,
          )
        }
        const existing = await req.payload.find({
          collection: "reviewer-responses",
          where: {
            and: [
              { case: { equals: caseId } },
              {
                or: [
                  { author: { equals: userId } },
                  { status: { equals: "published" } },
                ],
              },
            ],
          },
          depth: 0,
          limit: 1,
          overrideAccess: true,
          req,
        })
        if (existing.docs.length) {
          const mine = idOf(existing.docs[0].author) === userId
          throw new APIError(
            mine
              ? "You’ve already replied to this case. Edit that reply instead."
              : "The reviewer has already replied to this case.",
            409,
          )
        }
        return {
          ...data,
          case: caseId,
          author: userId,
          status: "pending",
          claimCode: claimCodeFrom(randomBytes(6)),
        }
      },
    ],
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        if (operation !== "update" || !originalDoc) return data
        const next = { ...data }
        const now = new Date().toISOString()
        // The author says "I've added the code": the server sets the time,
        // and a declined reply goes back in the queue for another look.
        if (data.codeAddedAt !== undefined && !isPayloadAdmin({ req })) {
          next.codeAddedAt = now
          if (originalDoc.status === "declined") {
            next.status = "pending"
            next.declineReason = null
          }
        }
        if (data.status === "published" && originalDoc.status !== "published") {
          const other = await req.payload.find({
            collection: "reviewer-responses",
            where: {
              and: [
                { case: { equals: idOf(originalDoc.case) } },
                published,
                { id: { not_equals: originalDoc.id } },
              ],
            },
            depth: 0,
            limit: 1,
            overrideAccess: true,
            req,
          })
          if (other.docs.length) {
            throw new APIError(
              "This case already has a published reviewer reply.",
              409,
            )
          }
          next.publishedAt = now
        }
        // Once readers have seen a reply, keep every earlier wording public,
        // the same rule the business follows when it edits its case.
        const text = typeof data.response === "string" ? data.response : null
        if (
          originalDoc.status === "published" &&
          text !== null &&
          text.trim() !== String(originalDoc.response).trim()
        ) {
          next.editedAt = now
          next.revisions = [
            ...(originalDoc.revisions ?? []),
            { response: originalDoc.response, replacedAt: now },
          ]
        }
        return next
      },
    ],
    afterChange: [
      ({ doc, previousDoc, req }) => {
        // Tell the business when the reply goes public, and when the
        // reviewer later rewords it.
        if (doc.status !== "published") return doc
        if (previousDoc?.status !== "published") {
          notifyOwner(req.payload, { kind: "reply-published", caseId: idOf(doc.case)! })
        } else if (doc.editedAt && doc.editedAt !== previousDoc.editedAt) {
          notifyOwner(req.payload, { kind: "reply-edited", caseId: idOf(doc.case)! })
        }
        return doc
      },
      async ({ doc, previousDoc, req }) => {
        if (doc.status !== "published" && previousDoc?.status !== "published")
          return doc
        const slug = await caseSlugOf(req, idOf(doc.case))
        if (slug) await safeRevalidate(["/", `/cases/${slug}`])
        return doc
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        if (doc.status !== "published") return doc
        const slug = await caseSlugOf(req, idOf(doc.case))
        if (slug) await safeRevalidate(["/", `/cases/${slug}`])
        return doc
      },
    ],
  },
  fields: [
    {
      name: "case",
      type: "relationship",
      relationTo: "cases",
      required: true,
      index: true,
      access: { update: () => false },
      admin: { position: "sidebar" },
    },
    {
      // Never shown publicly: readers see the reviewer name from the review.
      name: "author",
      type: "relationship",
      relationTo: "users",
      index: true,
      access: { ...serverOwned, read: adminOrAuthorField },
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "pending",
      index: true,
      options: REVIEWER_STATUSES.map((value) => ({
        label: value[0].toUpperCase() + value.slice(1),
        value,
      })),
      access: {
        create: () => false,
        update: ({ req }) => isPayloadAdmin({ req }),
      },
      admin: { position: "sidebar" },
    },
    {
      name: "claimCode",
      type: "text",
      index: true,
      access: { ...serverOwned, read: adminOrAuthorField },
      admin: {
        readOnly: true,
        position: "sidebar",
        description: "Must appear in the original review before you publish.",
      },
    },
    {
      // Set by the server when the author says the code is in their review.
      name: "codeAddedAt",
      type: "date",
      access: { create: () => false, read: adminOrAuthorField },
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "declineReason",
      type: "text",
      maxLength: 300,
      access: {
        create: () => false,
        update: ({ req }) => isPayloadAdmin({ req }),
        read: adminOrAuthorField,
      },
      admin: {
        description: "Shown to the reviewer if you decline, e.g. “Code not found in the review.”",
      },
    },
    {
      name: "response",
      type: "textarea",
      required: true,
      minLength: REVIEWER_RESPONSE_MIN,
      maxLength: REVIEWER_RESPONSE_MAX,
    },
    {
      name: "publishedAt",
      type: "date",
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "editedAt",
      type: "date",
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      // Earlier wordings after publishing, oldest first. Public, like the
      // business's case history.
      name: "revisions",
      type: "array",
      access: serverOwned,
      admin: { readOnly: true, initCollapsed: true },
      labels: { singular: "Earlier version", plural: "Earlier versions" },
      fields: [
        { name: "replacedAt", type: "date", required: true },
        { name: "response", type: "textarea" },
      ],
    },
  ],
}
