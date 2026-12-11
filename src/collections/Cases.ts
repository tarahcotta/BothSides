import type {
  Access,
  CollectionConfig,
  Field,
  FieldAccess,
  PayloadRequest,
  Where,
} from "payload"
import { APIError } from "payload"
import { notifyOwner } from "../lib/owner-notices"
import { appUserId, isPayloadAdmin } from "../lib/access"
import {
  caseSlug,
  safeRevalidate,
  validateOptionalUrl,
} from "../lib/case-utils"
import { EDIT_REASON_MAX } from "../lib/case-types"
import { maskReviewerName } from "../lib/moderation"
import {
  EVIDENCE_DESCRIPTION_MAX,
  EVIDENCE_MAX_RECORDS,
  EVIDENCE_SOURCE_LABELS,
  EVIDENCE_SOURCES,
} from "../lib/evidence-rules"
import {
  TIMELINE_EVENT_LABELS,
  TIMELINE_EVENT_TYPES,
  TIMELINE_NOTE_MAX,
  TIMELINE_MAX_EVENTS,
  isTimelineDate,
  timelineProblems,
  type TimelineEventInput,
} from "../lib/timeline-rules"

export const REVIEW_PLATFORMS = ["Google", "Yelp", "Other"] as const

const serverOwned = { create: () => false, update: () => false }

/**
 * The customer's review is quoted evidence, not the owner's words, so only an
 * admin can change it after publishing. Owners correct their own side.
 */
const adminUpdateOnly: { update: FieldAccess } = {
  update: ({ req }) => isPayloadAdmin({ req }),
}

const adminOnly: FieldAccess = ({ req }) => isPayloadAdmin({ req })

/**
 * The reviewer's full name never leaves the server except to admins. Readers
 * (and the API) get `reviewerDisplay`, e.g. "Dana K.".
 */
const reviewerNameAccess = { read: adminOnly, update: adminOnly }

/**
 * Cases readers can see: everything moderators haven't hidden and the
 * business hasn't unpublished.
 */
const VISIBLE_CASES: Where = {
  and: [
    {
      or: [
        { moderationStatus: { equals: "visible" } },
        { moderationStatus: { exists: false } },
      ],
    },
    {
      or: [
        { ownerStatus: { equals: "published" } },
        { ownerStatus: { exists: false } },
      ],
    },
  ],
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

/**
 * Every attached file needs the owner's description: it is the file's text
 * alternative on the case page. Checked only when an owner sends records, so
 * admins can still moderate older cases published before it was required;
 * an owner editing one of those cases has to describe its files to save.
 */
function assertDescribedEvidence(evidence: unknown, req: PayloadRequest) {
  if (isPayloadAdmin({ req }) || !Array.isArray(evidence)) return
  const undescribed = evidence.some((row) => {
    const { file, description } = (row ?? {}) as EvidenceRow
    const fileId = idOf(file)
    return fileId != null && fileId !== "" && !description?.trim()
  })
  if (undescribed) {
    throw new APIError("Describe what each attached file shows before saving.", 400)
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

type EvidenceRow = {
  label?: string | null
  description?: string | null
  source?: string | null
  file?: unknown
}

type EventRow = {
  type?: string | null
  date?: string | null
  note?: string | null
  file?: unknown
}

const normalizeEvents = (rows: unknown) =>
  (Array.isArray(rows) ? (rows as EventRow[]) : []).map((row) => ({
    type: row.type ?? null,
    date: row.date ?? null,
    note: row.note || null,
    file: idOf(row.file) ?? null,
  }))

/**
 * Timeline rules at the collection boundary, so the API can't skip what the
 * form checks. Anchors (service and review dates) are required for new cases
 * and for any timeline with dates; older cases can be edited without adding
 * one. Admins may fix data without the anchor rule.
 */
function assertTimeline(
  data: Record<string, unknown>,
  originalDoc: Record<string, unknown> | undefined,
  req: PayloadRequest,
) {
  if (data.events === undefined) return
  const events = normalizeEvents(data.events)
  const evidence = data.evidence ?? originalDoc?.evidence
  const fileIds = normalizeEvidence(evidence)
    .map((row) => row.file)
    .filter((id) => id != null)
    .map(String)
  const hadTimeline =
    Array.isArray(originalDoc?.events) && originalDoc.events.length > 0
  const problems = timelineProblems(events as TimelineEventInput[], {
    requireAnchors:
      !isPayloadAdmin({ req }) &&
      (!originalDoc || hadTimeline || events.length > 0),
    fileIds,
  })
  const first = Object.values(problems)[0]
  if (first) throw new APIError(`Timeline: ${first}`, 400)
}

const normalizeEvidence = (rows: unknown) =>
  (Array.isArray(rows) ? (rows as EvidenceRow[]) : []).map((row) => ({
    label: row.label ?? "",
    description: row.description || null,
    source: row.source || null,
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
  snapshot.events = normalizeEvents(source.events)
  return snapshot
}

const eventFields = (forRevision: boolean) =>
  [
    {
      name: "type",
      type: "select",
      required: !forRevision,
      options: TIMELINE_EVENT_TYPES.map((value) => ({
        label: TIMELINE_EVENT_LABELS[value].option,
        value,
      })),
    },
    {
      // "2026-03-14", or "2026-03" when the business only knows the month.
      name: "date",
      type: "text",
      required: !forRevision,
      maxLength: 10,
      ...(forRevision
        ? {}
        : {
            validate: (value: unknown) =>
              isTimelineDate(value) ||
              "Use YYYY-MM-DD, or YYYY-MM for a month.",
          }),
    },
    { name: "note", type: "text", maxLength: TIMELINE_NOTE_MAX },
    {
      // The record the business says shows this date. Must be one of this
      // case's files. Without one, readers see "Business says".
      name: "file",
      type: "upload",
      relationTo: "evidence-files",
    },
  ] as const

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
    defaultColumns: [
      "slug",
      "business",
      "platform",
      "moderationStatus",
      "ownerStatus",
      "createdAt",
    ],
    group: "BothSides",
  },
  defaultSort: "-createdAt",
  access: {
    // Hidden cases disappear for readers; the business still sees its own
    // (with a "hidden by moderators" notice) so it can fix and appeal.
    read: async ({ req }) => {
      if (isPayloadAdmin({ req })) return true
      const profileId = await ownProfileId(req)
      return profileId
        ? { or: [VISIBLE_CASES, { business: { equals: profileId } }] }
        : VISIBLE_CASES
    },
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
          assertTimeline(data, originalDoc, req)
          assertDescribedEvidence(data.evidence, req)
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
        assertTimeline({ events: [], ...data }, undefined, req)
        assertDescribedEvidence(data.evidence, req)
        return { ...data, slug: await uniqueSlug(business.name, req) }
      },
    ],
    beforeChange: [
      ({ data, originalDoc }) => {
        const reviewer = data.reviewer ?? originalDoc?.reviewer
        const showFull =
          data.showFullReviewerName ?? originalDoc?.showFullReviewerName
        const reviewerDisplay = showFull
          ? String(reviewer ?? "").trim().slice(0, 120)
          : maskReviewerName(reviewer)
        const hiding =
          data.moderationStatus === "hidden" &&
          originalDoc?.moderationStatus !== "hidden"
        return {
          ...data,
          reviewerDisplay,
          ...(hiding ? { hiddenAt: new Date().toISOString() } : {}),
          ...(data.moderationStatus === "visible" ? { hiddenAt: null } : {}),
          ...(data.ownerStatus === "unpublished" &&
          originalDoc?.ownerStatus !== "unpublished"
            ? { unpublishedAt: new Date().toISOString() }
            : {}),
          ...(data.ownerStatus === "published" ? { unpublishedAt: null } : {}),
        }
      },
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
              events: normalizeEvents((row as { events?: unknown }).events),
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
      ({ doc, previousDoc, operation, req }) => {
        // An admin hid or restored the case directly (not through a report
        // decision, which sends its own email): tell the business.
        if (operation !== "update" || req.context.ownerNoticeHandled) return doc
        const before = previousDoc?.moderationStatus ?? "visible"
        const after = doc.moderationStatus ?? "visible"
        if (before !== after) {
          notifyOwner(req.payload, {
            kind: "moderation",
            caseId: doc.id,
            caseHidden: after === "hidden",
            caseRestored: after === "visible",
          })
        }
        return doc
      },
      async ({ doc, previousDoc, operation, req }) => {
        // A business that fixes a hidden case goes back into the moderation
        // queue automatically; that is how it asks to be restored.
        if (
          operation === "update" &&
          doc.moderationStatus === "hidden" &&
          !isPayloadAdmin({ req }) &&
          doc.editedAt &&
          doc.editedAt !== previousDoc?.editedAt
        ) {
          await req.payload.create({
            collection: "case-reports",
            data: {
              case: doc.id,
              reason: "other",
              reporterRole: "business",
              details:
                "The business edited this case after it was hidden. Check whether the reported problem is fixed. If it is, choose Restore.",
              goodFaith: true,
            },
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
          `/cases/${doc.slug}/report`,
          previousDoc?.slug ? `/cases/${previousDoc.slug}` : null,
        ])
        return doc
      },
    ],
    afterDelete: [
      async ({ doc }) => {
        await safeRevalidate([
          "/",
          `/cases/${doc.slug}`,
          `/cases/${doc.slug}/report`,
        ])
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
      label: "Reviewer's full name (private)",
      type: "text",
      required: true,
      maxLength: 120,
      access: reviewerNameAccess,
      admin: {
        description:
          "Only admins see this. Readers see the shortened name below.",
      },
    },
    {
      // Set by the beforeChange hook from `reviewer`.
      name: "reviewerDisplay",
      label: "Name readers see",
      type: "text",
      access: serverOwned,
      admin: { readOnly: true },
    },
    {
      name: "showFullReviewerName",
      label: "Show the reviewer's full name",
      type: "checkbox",
      defaultValue: false,
      access: { create: adminOnly, update: adminOnly },
      admin: {
        description:
          "Leave off unless the reviewer asked for their full name to be shown.",
      },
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
      // Set when the owner published after applying the tone fixes in
      // "Check my statement". The case page tells readers. Once set it stays
      // set: later edits can't quietly drop the disclosure.
      name: "toneEdited",
      label: "Statement edited for tone",
      type: "checkbox",
      defaultValue: false,
      admin: {
        readOnly: true,
        description:
          "The business used BothSides' tone fixes (capitals and punctuation only). Shown on the case page.",
      },
      hooks: {
        beforeChange: [
          ({ value, originalDoc }) =>
            Boolean(originalDoc?.toneEdited) || Boolean(value),
        ],
      },
    },
    {
      name: "evidence",
      type: "array",
      maxRows: EVIDENCE_MAX_RECORDS,
      labels: { singular: "Record", plural: "Supporting records" },
      fields: [
        { name: "label", type: "text", required: true, maxLength: 200 },
        {
          // What the file shows, in words. Shown on the case page next to
          // the file, so screen reader users (and anyone who can't open a
          // flattened PDF) get its content. Edits count as changes readers
          // can see, so they land in the public history. Not `required`
          // here so older cases stay valid; owners must send one for every
          // row with a file (see assertDescribedEvidence).
          name: "description",
          type: "textarea",
          maxLength: EVIDENCE_DESCRIPTION_MAX,
        },
        {
          // Who made the record, as the business states it. Shown on the
          // case page as the business's claim. Optional here so cases
          // published before this field existed stay valid; the publish
          // and edit actions require it.
          name: "source",
          type: "select",
          options: EVIDENCE_SOURCES.map((value) => ({
            label: EVIDENCE_SOURCE_LABELS[value].badge,
            value,
          })),
        },
        {
          // Optional: a record without a file still shows, but the case only
          // counts as verified when every record has one.
          name: "file",
          type: "upload",
          relationTo: "evidence-files",
        },
      ],
    },
    {
      // Older cases only: free text, now just "Published <date>". New cases
      // use `events`.
      name: "timeline",
      type: "text",
      maxLength: 500,
    },
    {
      // Dated events the business adds: service, review, contacts, refunds.
      // Each date shows where it comes from: a record on this case, or the
      // business's word. Dates BothSides records itself (published, edited,
      // reviewer replied) come from their own fields, not from here. Edits
      // land in the public history like any other change.
      name: "events",
      type: "array",
      maxRows: TIMELINE_MAX_EVENTS,
      labels: { singular: "Timeline date", plural: "Timeline" },
      fields: [...eventFields(false)] as Field[],
    },
    {
      // Moderators hide a case after a report; restoring sets it back.
      // Changing this doesn't count as an edit by the business.
      name: "moderationStatus",
      label: "Visibility",
      type: "select",
      defaultValue: "visible",
      index: true,
      options: [
        { label: "Visible to everyone", value: "visible" },
        { label: "Hidden by moderators", value: "hidden" },
      ],
      access: { create: adminOnly, update: adminOnly },
      admin: { position: "sidebar" },
    },
    {
      // The business can take its own case down and put it back. Readers
      // then get "page not found"; the business and admins still see it.
      // Separate from moderation: publishing again doesn't undo a moderator's
      // hide. Not an edit, so it adds no revision.
      name: "ownerStatus",
      label: "Business visibility",
      type: "select",
      defaultValue: "published",
      index: true,
      options: [
        { label: "Published by the business", value: "published" },
        { label: "Unpublished by the business", value: "unpublished" },
      ],
      access: { create: adminOnly },
      admin: { position: "sidebar" },
    },
    {
      name: "unpublishedAt",
      type: "date",
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
    {
      name: "moderationNote",
      type: "textarea",
      maxLength: 2000,
      access: { read: adminOnly, create: adminOnly, update: adminOnly },
      admin: {
        position: "sidebar",
        description: "Internal. Why the case was hidden or restored.",
      },
    },
    {
      name: "hiddenAt",
      type: "date",
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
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
        { name: "reviewer", type: "text", access: { read: adminOnly } },
        { name: "review", type: "textarea" },
        { name: "reviewUrl", type: "text" },
        { name: "statement", type: "textarea" },
        { name: "timeline", type: "text" },
        {
          name: "events",
          type: "array",
          fields: [...eventFields(true)] as Field[],
        },
        {
          name: "evidence",
          type: "array",
          fields: [
            { name: "label", type: "text" },
            { name: "description", type: "textarea" },
            {
              name: "source",
              type: "select",
              options: EVIDENCE_SOURCES.map((value) => ({
                label: EVIDENCE_SOURCE_LABELS[value].badge,
                value,
              })),
            },
            { name: "file", type: "upload", relationTo: "evidence-files" },
          ],
        },
      ],
    },
  ],
}
