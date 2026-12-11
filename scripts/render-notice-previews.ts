/**
 * Writes every owner notice email to HTML and text files, with sample data,
 * so their wording and layout can be reviewed without sending anything.
 *
 *   pnpm payload run scripts/render-notice-previews.ts [out-dir]
 *
 * Default out-dir: ./notice-previews (git-ignored).
 */
import { mkdirSync, writeFileSync } from "fs"
import path from "path"
import {
  caseReportedEmail,
  moderationEmail,
  replyEditedEmail,
  replyPublishedEmail,
  reviewerAnsweredEmail,
} from "../src/lib/notice-emails"

const out = path.resolve(process.argv[2] ?? "notice-previews")
mkdirSync(out, { recursive: true })

const info = {
  greetingName: "Olive",
  reviewerName: "Dana K.",
  caseUrl: "https://bothsides.business/cases/rosewood-bakery-a1b2c",
}
const footer = { offUrl: "https://bothsides.business/notices/off?u=…&t=…" }

const emails = {
  "1-reply-published": replyPublishedEmail(info, footer),
  "2-reply-edited": replyEditedEmail(info, footer),
  "3-answer-record-disputed": reviewerAnsweredEmail(
    info,
    { what: "record", item: "Signed cake order form", answer: "disputed" },
    footer,
  ),
  "4-answer-date-confirmed": reviewerAnsweredEmail(
    info,
    { what: "date", item: "Service or visit, October 3, 2026", answer: "confirmed" },
    footer,
  ),
  "5-case-reported": caseReportedEmail(info, "It shows someone’s private information"),
  "6-case-hidden": moderationEmail(info, { caseHidden: true }),
  "7-files-removed": moderationEmail(info, {
    filesRemoved: ["Signed cake order form", "Photo of the pickup counter"],
  }),
  "8-case-restored": moderationEmail(info, {
    caseRestored: true,
    filesRestored: ["Signed cake order form"],
  }),
}

for (const [name, email] of Object.entries(emails)) {
  writeFileSync(path.join(out, `${name}.html`), email.html)
  writeFileSync(path.join(out, `${name}.txt`), `Subject: ${email.subject}\n\n${email.text}\n`)
}
console.log(`Wrote ${Object.keys(emails).length} previews to ${out}`)
process.exit(0)
