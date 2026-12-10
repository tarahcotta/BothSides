import type {
  Access,
  CollectionConfig,
  FieldAccess,
  PayloadRequest,
} from "payload"
import { APIError } from "payload"
import { appUserId, isPayloadAdmin } from "../lib/access"
import {
  caseSlug,
  safeRevalidate,
  validateOptionalUrl,
} from "../lib/case-utils"
import { EVIDENCE_MAX_RECORDS } from "../lib/evidence-rules"
import { EDIT_REASON_MAX } from "../lib/case-types"

export const REVIEW_PLATFORMS = ["Google", "Yelp", "Other"] as const

const serverOwned = { create: () => false, update: () => false }

/**
 * The customer's review is quoted evidence, not the owner's words, so only an
 * admin can change it after publishing. Owners correct their own side.
 */
const adminUpdateOnly: { update: FieldAccess } = {
  update: ({ req }) => isPayloadAdmin({ req }),
}

/** The fields a revision snapshot keeps, in display order. */
const SNAPSHOT_FIELDS = [
  "platform",
  "rating",
  "reviewer",
  "review",
  "reviewUrl",
  "statement",
  "timeline",
] as const

const idOf = (value: unknown) =>
  value && typeof value === "object"
    ? (value as { id: string | number }).id
    : (value as string | number | null | undefined)

/** A fresh short slug; retries in the rare case the code is already taken. */
async function uniqueSlug(businessName: string, req: PayloadRequest) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = caseSlug(businessName)
    const taken = await req.payload.count({
      collection: "cases",
      where: { slug: { equals: slug } },
      overrideAccess: true,
      req,
    })
    if (!taken.totalDocs) return slug
  }
  throw new APIError("Couldn't create a link for this case. Try again.", 500)
}

/** Optional note from the owner on why they edited, passed via req.context. */
function editReasonFrom(req: PayloadRequest) {
  const value = req.context?.editReason
  if (typeof value !== "string") return null
  const reason = value.replace(/\s+/g, " ").trim().slice(0, EDIT_REASON_MAX)
  return reason || null
}

/**
 * Owners may only attach files they uploaded themselves, so nobody can borrow
 * another business's records to earn a verified badge.
 */
async function assertOwnsEvidence(
  evidence: unknown,
  ownerId: unknown,
  req: PayloadRequest,
) {
  if (isPayloadAdmin({ req }) || !Array.isArray(evidence)) return
  const fileIds = evidence
    .map((row) => idOf((row as { file?: unknown })?.file))
    .filter((id): id is string | number => id != null && id !== "")
  if (!fileIds.length) return
  if (new Set(fileIds.map(String)).size !== fileIds.length) {
    throw new APIError("Each file can be attached only once.", 400)
  }
  const files = await req.payload.find({
    collection: "evidence-files",
    where: { id: { in: fileIds } },
    depth: 0,
    limit: fileIds.length,
    overrideAccess: true,
    req,
  })
  const allOwned =
    files.docs.length === fileIds.length &&
    files.docs.every((file) => idOf(file.owner) === ownerId)
  if (!allOwned) {
    throw new APIError("One of the attached files isn't yours.", 403)
  }
}

async function ownProfileId(req: PayloadRequest) {
  const userId = appUserId(req)
  if (!userId) return null
  const profiles = await req.payload.find({
    collection: "business-profiles",
    where: { owner: { equals: userId } },
    depth: 0,
    limit: 1,
    overrideAccess: true,
    req,
  })
  return profiles.docs[0]?.id ?? null
}

/** Owners can update cases of their own business profile; admins any case. */
const ownerOrAdminUpdate: Access = async ({ req }) => {
  if (isPayloadAdmin({ req })) return true
  const profileId = await ownProfileId(req)
  return profileId ? { business: { equals: profileId } } : false
}

type EvidenceRow = { label?: string | null; file?: unknown }

const normalizeEvidence = (rows: unknown) =>
  (Array.isArray(rows) ? (rows as EvidenceRow[]) : []).map((row) => ({
    label: row.label ?? "",
    file: idOf(row.file) ?? null,
  }))

/**
 * The content of a case as readers saw it. Two snapshots that serialize the
 * same mean nothing a reader can see has changed.
 */
function snapshotOf(source: Record<string, unknown>) {
  const snapshot: Record<string, unknown> = {}
  for (const key of SNAPSHOT_FIELDS) snapshot[key] = source[key] ?? null
  snapshot.evidence = normalizeEvidence(source.evidence)
  return snapshot
}

/**
 * A published case file: the customer's review next to the owner's response.
 * Public read, so shared links work for anyone. Created by an admin, or by a
 * signed-in owner for their own business profile.
 */
export const Cases: CollectionConfig = {
  slug: "cases",
  labels: { singular: "Case", plural: "Cases" },
  admin: {
    useAsTitle: "slug",
    defaultColumns: ["slug", "business", "platform", "rating", "createdAt"],
    group: "BothSides",
  },
  defaultSort: "-createdAt",
  access: {
    read: () => true,
    create: ({ req }) => isPayloadAdmin({ req }) || Boolean(appUserId(req)),
    update: ownerOrAdminUpdate,
    delete: isPayloadAdmin,
  },
  hooks: {
    beforeValidate: [
      async ({ data, operation, originalDoc, req }) => {
        if (operation === "update" && data && originalDoc) {
          // Edits may add records; the files must still be the owner's own.
          const business = await req.payload.findByID({
            collection: "business-profiles",
            id: idOf(originalDoc.business) as string,
            depth: 0,
            overrideAccess: true,
            disableErrors: true,
            req,
          })
          await assertOwnsEvidence(data.evidence, idOf(business?.owner), req)
          return data
        }
        if (operation !== "create" || !data) return data
        const businessId =
          typeof data.business === "object" && data.business
            ? (data.business as { id: string | number }).id
            : data.business
        if (!businessId) return data
        const business = await req.payload.findByID({
          collection: "business-profiles",
          id: businessId,
          depth: 0,
          overrideAccess: true,
          disableErrors: true,
          req,
        })
        if (!business) throw new APIError("Business profile not found.", 400)
        const ownerId =
          business.owner && typeof business.owner === "object"
            ? business.owner.id
            : business.owner
        if (!isPayloadAdmin({ req }) && ownerId !== appUserId(req)) {
          throw new APIError("You can't publish cases for this business.", 403)
        }
        await assertOwnsEvidence(data.evidence, ownerId, req)
        return { ...data, slug: await uniqueSlug(business.name, req) }
      },
    ],
    beforeChange: [
      ({ data, operation, originalDoc, req }) => {
        if (operation !== "update" || !originalDoc) return data
        // Payload passes only the submitted fields; fill the rest from the
        // stored document before comparing.
        const before = snapshotOf(originalDoc)
        const after = snapshotOf({ ...originalDoc, ...data })
        if (JSON.stringify(before) === JSON.stringify(after)) return data
        // Keep what readers saw before this edit, so a shared link can't be
        // quietly rewritten. Revisions are append-only and server-owned.
        const now = new Date().toISOString()
        return {
          ...data,
          editedAt: now,
          revisions: [
            ...(originalDoc.revisions ?? []).map((row: { id?: string }) => ({
              ...row,
              evidence: normalizeEvidence(
                (row as { evidence?: unknown }).evidence,
              ),
            })),
            // The reason belongs to the edit that replaced this version.
            { ...before, replacedAt: now, reason: editReasonFrom(req) },
          ],
        }
      },
    ],
    afterChange: [
      async ({ doc, req }) => {
        // Publishing makes the attached files public (see EvidenceFiles).
        const fileIds = (doc.evidence ?? [])
          .map((row: { file?: unknown }) => idOf(row.file))
          .filter((id: unknown): id is string | number => id != null)
        if (fileIds.length) {
          await req.payload.update({
            collection: "evidence-files",
            where: { id: { in: fileIds } },
            data: { attached: true },
            overrideAccess: true,
            depth: 0,
            req,
          })
        }
        return doc
      },
      async ({ doc, previousDoc }) => {
        await safeRevalidate([
          "/",
          `/cases/${doc.slug}`,
          previousDoc?.slug ? `/cases/${previousDoc.slug}` : null,
        ])
        return doc
      },
    ],
    afterDelete: [
      async ({ doc }) => {
        await safeRevalidate(["/", `/cases/${doc.slug}`])
        return doc
      },
    ],
  },
  fields: [
    {
      // Generated by the beforeValidate hook; not `required` so the admin
      // form doesn't block on an empty read-only field.
      name: "slug",
      type: "text",
      unique: true,
      index: true,
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "business",
      type: "relationship",
      relationTo: "business-profiles",
      required: true,
      // Set once at publish time; a case can't be moved to another business.
      access: { update: () => false },
      admin: { position: "sidebar" },
    },
    {
      type: "row",
      fields: [
        {
          name: "platform",
          type: "select",
          required: true,
          options: REVIEW_PLATFORMS.map((value) => ({ label: value, value })),
          access: adminUpdateOnly,
        },
        {
          name: "rating",
          type: "number",
          required: true,
          min: 1,
          max: 5,
          access: adminUpdateOnly,
        },
      ],
    },
    {
      name: "reviewer",
      type: "text",
      required: true,
      maxLength: 120,
      access: adminUpdateOnly,
    },
    {
      name: "review",
      type: "textarea",
      required: true,
      maxLength: 5000,
      access: adminUpdateOnly,
    },
    {
      name: "reviewUrl",
      type: "text",
      maxLength: 500,
      validate: validateOptionalUrl,
      access: adminUpdateOnly,
    },
    { name: "statement", type: "textarea", required: true, maxLength: 5000 },
    {
      name: "evidence",
      type: "array",
      maxRows: EVIDENCE_MAX_RECORDS,
      labels: { singular: "Record", plural: "Supporting records" },
      fields: [
        { name: "label", type: "text", required: true, maxLength: 200 },
        {
          // Optional: a record without a file still shows, but the case only
          // counts as verified when every record has one.
          name: "file",
          type: "upload",
          relationTo: "evidence-files",
        },
      ],
    },
    { name: "timeline", type: "text", maxLength: 500 },
    {
      // Set by the beforeChange hook whenever readers would see a change.
      name: "editedAt",
      type: "date",
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      // Earlier versions of this case, oldest first. Shown publicly on the
      // case page so readers can see what changed after the link was shared.
      name: "revisions",
      type: "array",
      access: serverOwned,
      admin: { readOnly: true, initCollapsed: true },
      labels: { singular: "Earlier version", plural: "Earlier versions" },
      fields: [
        { name: "replacedAt", type: "date", required: true },
        {
          // Optional, owner-written: why they made the edit that replaced
          // this version. Shown publicly as the business's own words.
          name: "reason",
          type: "text",
          maxLength: EDIT_REASON_MAX,
        },
        {
          name: "platform",
          type: "select",
          options: REVIEW_PLATFORMS.map((value) => ({ label: value, value })),
        },
        { name: "rating", type: "number" },
        { name: "reviewer", type: "text" },
        { name: "review", type: "textarea" },
        { name: "reviewUrl", type: "text" },
        { name: "statement", type: "textarea" },
        { name: "timeline", type: "text" },
        {
          name: "evidence",
          type: "array",
          fields: [
            { name: "label", type: "text" },
            { name: "file", type: "upload", relationTo: "evidence-files" },
          ],
        },
      ],
    },
  ],
}
