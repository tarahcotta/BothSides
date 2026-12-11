import type { CollectionConfig } from "payload"
import { isPayloadAdmin } from "../lib/access"

/**
 * A log of emails BothSides sent (or chose not to send) to business owners
 * about their cases. See src/lib/owner-notices.ts. The server writes these;
 * admins can read them to check delivery. The rows also drive the per-case
 * throttles and the site-wide caps that keep BothSides inside Resend's free
 * plan.
 */
export const OwnerNotices: CollectionConfig = {
  slug: "owner-notices",
  labels: { singular: "Email to an owner", plural: "Emails to owners" },
  admin: {
    group: "Moderation",
    useAsTitle: "subject",
    defaultColumns: ["subject", "kind", "status", "case", "createdAt"],
    description:
      "Emails sent to business owners when the reviewer replies or a case is reported or moderated. Skipped rows say why (turned off, throttled, or the free-plan cap).",
  },
  defaultSort: "-createdAt",
  // A delivery log, not content: no version history.
  versions: false,
  access: {
    read: isPayloadAdmin,
    create: () => false,
    update: () => false,
    delete: isPayloadAdmin,
  },
  fields: [
    { name: "subject", type: "text", maxLength: 200 },
    {
      name: "kind",
      type: "select",
      required: true,
      index: true,
      options: [
        { label: "Reviewer replied", value: "reply-published" },
        { label: "Reviewer edited their reply", value: "reply-edited" },
        { label: "Reviewer answered a record or date", value: "reviewer-answer" },
        { label: "Case reported", value: "case-reported" },
        { label: "Moderation decision", value: "moderation" },
      ],
    },
    { name: "throttleGroup", type: "text", index: true, admin: { hidden: true } },
    {
      name: "status",
      type: "select",
      required: true,
      index: true,
      options: [
        { label: "Sent", value: "sent" },
        { label: "Skipped", value: "skipped" },
        { label: "Failed", value: "failed" },
      ],
    },
    { name: "detail", type: "text", maxLength: 300 },
    { name: "owner", type: "relationship", relationTo: "users", index: true },
    { name: "case", type: "relationship", relationTo: "cases", index: true },
  ],
}
