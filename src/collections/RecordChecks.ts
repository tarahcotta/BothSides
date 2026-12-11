import type { CollectionConfig } from "payload"
import { isPayloadAdmin } from "../lib/access"
import { safeRevalidate } from "../lib/case-utils"
import { notifyOwner } from "../lib/owner-notices"
import { RECORD_CHECK_ANSWERS } from "../lib/evidence-rules"

const idOf = (value: unknown) =>
  value && typeof value === "object"
    ? (value as { id: string | number }).id
    : (value as string | number | null | undefined)

/**
 * The reviewer's answer to "did you sign this?" for a record the business
 * labeled customer-signed. Only the reviewer whose reply BothSides verified
 * (claim code found in the original review) can answer, through a server
 * action; nobody writes these over the API. Keyed by file, so replacing the
 * file starts over, while renaming the record keeps the answer.
 */
export const RecordChecks: CollectionConfig = {
  slug: "record-checks",
  labels: { singular: "Record check", plural: "Record checks" },
  admin: {
    useAsTitle: "answer",
    defaultColumns: ["case", "file", "answer", "checkedAt"],
    group: "Moderation",
    description:
      "Reviewers' answers to whether they signed a record the business labeled customer-signed. Shown on the case page.",
  },
  access: {
    read: () => true,
    create: isPayloadAdmin,
    update: isPayloadAdmin,
    delete: isPayloadAdmin,
  },
  hooks: {
    afterChange: [
      ({ doc, previousDoc, operation, req }) => {
        // A new answer, or a changed one, is news for the business.
        if (operation === "create" || doc.answer !== previousDoc?.answer) {
          notifyOwner(req.payload, {
            kind: "reviewer-answer",
            caseId: idOf(doc.case)!,
            answer: doc.answer,
            record: { fileId: idOf(doc.file)! },
          })
        }
        return doc
      },
      async ({ doc, req }) => {
        const found = await req.payload.findByID({
          collection: "cases",
          id: idOf(doc.case) as string,
          depth: 0,
          overrideAccess: true,
          disableErrors: true,
          req,
        })
        if (found?.slug) await safeRevalidate([`/cases/${found.slug}`])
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
    },
    {
      name: "file",
      type: "relationship",
      relationTo: "evidence-files",
      required: true,
      index: true,
    },
    {
      name: "answer",
      type: "select",
      required: true,
      options: [
        { label: "Reviewer confirmed they signed it", value: RECORD_CHECK_ANSWERS[0] },
        { label: "Reviewer says they didn't sign it", value: RECORD_CHECK_ANSWERS[1] },
      ],
    },
    {
      name: "reviewerResponse",
      type: "relationship",
      relationTo: "reviewer-responses",
      admin: { readOnly: true },
    },
    { name: "checkedAt", type: "date", required: true, admin: { readOnly: true } },
  ],
}
