import type { CollectionConfig, FieldAccess, PayloadRequest } from "payload"
import { APIError } from "payload"
import { isPayloadAdmin } from "../lib/access"
import { safeRevalidate } from "../lib/case-utils"
import { hasModerationChange, notifyOwner, type NoticeEvent } from "../lib/owner-notices"
import {
  MODERATION_DECISIONS,
  REPORTER_ROLES,
  REPORT_DETAILS_MAX,
  REPORT_DETAILS_MIN,
  REPORT_REASONS,
  type ModerationDecision,
} from "../lib/moderation"

const adminOnly: FieldAccess = ({ req }) => isPayloadAdmin({ req })
const adminWrite = { create: adminOnly, update: adminOnly }
const serverOwned = { create: () => false, update: () => false }

const idOf = (value: unknown) =>
  value && typeof value === "object"
    ? (value as { id: string | number }).id
    : (value as string | number | null | undefined)

type EvidenceRow = { file?: unknown }

/** Every file a case has ever shown, including in its public earlier versions. */
function fileIdsOfCase(doc: {
  evidence?: EvidenceRow[] | null
  revisions?: { evidence?: EvidenceRow[] | null }[] | null
}) {
  const rows = [
    ...(doc.evidence ?? []),
    ...(doc.revisions ?? []).flatMap((revision) => revision.evidence ?? []),
  ]
  return new Set(
    rows
      .map((row) => idOf(row.file))
      .filter((id): id is string | number => id != null && id !== "")
      .map(String),
  )
}

/**
 * Apply a moderator's decision to the reported case and files. Runs as an
 * admin through the Local API, so access rules don't block it, and the Cases
 * and EvidenceFiles hooks clear the cached public pages.
 */
async function applyDecision(
  decision: ModerationDecision,
  report: { id: string | number; case?: unknown; files?: unknown[] | null },
  req: PayloadRequest,
) {
  const caseId = idOf(report.case)
  const fileIds = (report.files ?? [])
    .map(idOf)
    .filter((id): id is string | number => id != null)
  const note = `Report ${report.id}`

  const hide = decision === "hide-case" || decision === "hide-case-and-remove-files"
  const removeFiles =
    decision === "remove-files" || decision === "hide-case-and-remove-files"

  // What actually changes, for the email to the business.
  const before = caseId
    ? await req.payload.findByID({
        collection: "cases",
        id: caseId,
        depth: 0,
        overrideAccess: true,
        disableErrors: true,
        req,
      })
    : null
  const wasHidden = before?.moderationStatus === "hidden"
  const filesBefore = fileIds.length
    ? await req.payload.find({
        collection: "evidence-files",
        where: { id: { in: fileIds } },
        depth: 0,
        limit: fileIds.length,
        overrideAccess: true,
        req,
      })
    : { docs: [] }
  const takenDownBefore = new Set(
    filesBefore.docs.filter((file) => file.takenDown).map((file) => String(file.id)),
  )
  const notice: Extract<NoticeEvent, { kind: "moderation" }> = {
    kind: "moderation",
    caseId: caseId ?? "",
    caseHidden: hide && !wasHidden,
    caseRestored: decision === "restore" && wasHidden,
    filesRemoved: removeFiles
      ? fileIds.filter((id) => !takenDownBefore.has(String(id)))
      : [],
    filesRestored:
      decision === "restore"
        ? fileIds.filter((id) => takenDownBefore.has(String(id)))
        : [],
  }
  // This decision sends one email; the Cases hook mustn't send another.
  req.context.ownerNoticeHandled = true

  if (caseId && (hide || decision === "restore")) {
    await req.payload.update({
      collection: "cases",
      id: caseId,
      data: {
        moderationStatus: hide ? "hidden" : "visible",
        moderationNote: hide ? `Hidden after ${note}` : `Restored after ${note}`,
      },
      overrideAccess: true,
      depth: 0,
      req,
    })
  }
  if (fileIds.length && (removeFiles || decision === "restore")) {
    await req.payload.update({
      collection: "evidence-files",
      where: { id: { in: fileIds } },
      data: {
        takenDown: removeFiles,
        takedownNote: removeFiles
          ? `Taken down after ${note}`
          : `Restored after ${note}`,
      },
      overrideAccess: true,
      depth: 0,
      req,
    })
  }
  if (caseId && hasModerationChange(notice)) notifyOwner(req.payload, notice)
}

/**
 * Reports from anyone (signed in or not) about a published case: private
 * information, a reviewer asking to be removed, files that aren't the
 * business's to share, harassment, or false claims.
 *
 * This is the moderation queue. Only admins can read or change reports.
 * Setting a decision hides or restores the case and takes down or restores
 * the reported files.
 */
export const CaseReports: CollectionConfig = {
  slug: "case-reports",
  labels: { singular: "Report", plural: "Reports" },
  admin: {
    group: "Moderation",
    useAsTitle: "summary",
    defaultColumns: ["summary", "status", "decision", "case", "createdAt"],
    listSearchableFields: ["summary", "details"],
    description:
      "Reports from readers, reviewers and rights holders. Open reports need a decision: pick one, set the status to Resolved, and save. Hiding a case or taking down files happens as soon as you save.",
  },
  defaultSort: "-createdAt",
  access: {
    read: isPayloadAdmin,
    // Anyone can report. Server-owned fields are locked below, and the
    // hooks check that the reported files belong to the case.
    create: () => true,
    update: isPayloadAdmin,
    delete: isPayloadAdmin,
  },
  hooks: {
    beforeValidate: [
      async ({ data, operation, req }) => {
        if (operation !== "create" || !data) return data
        const caseId = idOf(data.case)
        if (!caseId) throw new APIError("Choose the case you’re reporting.", 400)
        const caseDoc = await req.payload.findByID({
          collection: "cases",
          id: caseId,
          depth: 0,
          overrideAccess: true,
          disableErrors: true,
          req,
        })
        if (!caseDoc) throw new APIError("That case doesn’t exist.", 400)
        const allowed = fileIdsOfCase(caseDoc)
        const files = (Array.isArray(data.files) ? data.files : [])
          .map(idOf)
          .filter((id): id is string | number => id != null && id !== "")
        if (files.some((id) => !allowed.has(String(id)))) {
          throw new APIError("One of the selected files isn’t in this case.", 400)
        }
        const reason =
          REPORT_REASONS.find((item) => item.value === data.reason)?.label ??
          "Report"
        return {
          ...data,
          files: [...new Set(files.map(String))],
          summary: `${reason} · ${caseDoc.slug ?? caseId}`.slice(0, 200),
        }
      },
    ],
    beforeChange: [
      ({ data, operation, originalDoc }) => {
        if (operation !== "update" || !originalDoc) return data
        const status = data.status ?? originalDoc.status
        if (status !== "open" && originalDoc.status === "open") {
          return { ...data, resolvedAt: new Date().toISOString() }
        }
        if (status === "open") return { ...data, resolvedAt: null }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, operation, req }) => {
        if (operation !== "update") return doc
        const decision = doc.decision as ModerationDecision | undefined
        if (!decision || decision === "none") return doc
        if (decision === previousDoc?.decision) return doc
        await applyDecision(decision, doc, req)
        return doc
      },
      ({ doc, operation, req }) => {
        // Tell the business a report came in. Not when the business itself
        // is the reporter (that is how it appeals a hidden case).
        const caseId = idOf(doc.case)
        if (operation === "create" && caseId && doc.reporterRole !== "business") {
          notifyOwner(req.payload, { kind: "case-reported", caseId, reason: doc.reason })
        }
        return doc
      },
      async ({ doc, operation }) => {
        // A new report doesn't change any public page.
        if (operation === "create") return doc
        await safeRevalidate(["/"])
        return doc
      },
    ],
  },
  fields: [
    {
      // Built by the server from the reason and case; the list's title.
      name: "summary",
      type: "text",
      access: serverOwned,
      admin: { readOnly: true },
    },
    {
      type: "row",
      fields: [
        {
          name: "status",
          type: "select",
          defaultValue: "open",
          index: true,
          options: [
            { label: "Open", value: "open" },
            { label: "Resolved", value: "resolved" },
            { label: "Dismissed", value: "dismissed" },
          ],
          access: adminWrite,
        },
        {
          name: "decision",
          type: "select",
          defaultValue: "none",
          options: MODERATION_DECISIONS.map(({ value, label }) => ({ value, label })),
          access: adminWrite,
          admin: {
            description:
              "Applied when you save. Choose Restore to undo an earlier hide or takedown.",
          },
        },
      ],
    },
    {
      // Not `required`, so an admin can still delete a reported case; the
      // create hook below insists on it.
      name: "case",
      type: "relationship",
      relationTo: "cases",
      index: true,
      access: { update: () => false },
    },
    {
      name: "reason",
      type: "select",
      required: true,
      options: REPORT_REASONS.map(({ value, label }) => ({ value, label })),
      access: { update: () => false },
    },
    {
      name: "files",
      label: "Files to take down",
      type: "relationship",
      relationTo: "evidence-files",
      hasMany: true,
      // Moderators can add files the reporter missed before deciding.
      access: { update: adminOnly },
    },
    {
      name: "details",
      type: "textarea",
      required: true,
      minLength: REPORT_DETAILS_MIN,
      maxLength: REPORT_DETAILS_MAX,
      access: { update: () => false },
    },
    {
      type: "row",
      fields: [
        {
          name: "reporterRole",
          label: "Reporter is",
          type: "select",
          required: true,
          options: REPORTER_ROLES.map(({ value, label }) => ({ value, label })),
          access: { update: () => false },
        },
        {
          name: "reporterEmail",
          type: "email",
          access: { update: () => false },
          admin: { description: "Only for replying about this report." },
        },
      ],
    },
    {
      name: "goodFaith",
      label: "Reporter confirmed this report is accurate and made in good faith",
      type: "checkbox",
      required: true,
      access: { update: () => false },
      validate: (value: unknown) =>
        value === true || "Confirm the report is accurate to send it.",
    },
    {
      name: "moderatorNote",
      type: "textarea",
      maxLength: 2000,
      access: adminWrite,
      admin: { description: "Internal. Not shown to the reporter or the business." },
    },
    {
      name: "resolvedAt",
      type: "date",
      access: serverOwned,
      admin: { readOnly: true, position: "sidebar" },
    },
  ],
}
