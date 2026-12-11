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
 * The verified reviewer's answer to "is this date right?" for a date the
 * business put on the case timeline. Works like record checks: only the
 * reviewer whose reply BothSides verified can answer, through a server
 * action. Keyed by the timeline row and the date it answered, so if the
 * business later changes that date, the answer no longer applies and the new
 * date shows as unchecked.
 */
export const DateChecks: CollectionConfig = {
  slug: "date-checks",
  labels: { singular: "Date check", plural: "Date checks" },
  admin: {
    useAsTitle: "answer",
    defaultColumns: ["case", "date", "answer", "checkedAt"],
    group: "Moderation",
    description:
      "Reviewers' answers to whether a date on the case timeline is right. Shown on the case page.",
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
            date: { eventId: doc.eventId, date: doc.date },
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
      // The id of the row in the case's `events` array.
      name: "eventId",
      type: "text",
      required: true,
      index: true,
    },
    {
      // The date the reviewer answered about, as the business stated it.
      name: "date",
      type: "text",
      required: true,
      maxLength: 10,
    },
    {
      name: "answer",
      type: "select",
      required: true,
      options: [
        { label: "Reviewer says the date is right", value: RECORD_CHECK_ANSWERS[0] },
        { label: "Reviewer disputes the date", value: RECORD_CHECK_ANSWERS[1] },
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
