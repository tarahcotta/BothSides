/**
 * The emails BothSides sends a business owner when something happens to one
 * of their cases. Pure functions (no Payload, no network), so the previews in
 * scripts/render-notice-previews.ts render exactly what owners receive.
 *
 * Tone: plain, factual, neutral. They say what changed, what it means for
 * readers, and the one thing the owner can do next. They never repeat the
 * reviewer's full name (only the short "Dana K." readers see) or anything a
 * reporter wrote.
 */

export type RenderedEmail = { subject: string; text: string; html: string }

type CaseInfo = {
  /** Who to greet: the owner's first name, or the business name. */
  greetingName: string
  /** The short reviewer name readers see, e.g. "Dana K.". */
  reviewerName: string
  /** Absolute link to the public case page. */
  caseUrl: string
}

type Footer = {
  /** Link that turns off reviewer emails, for the kinds owners can turn off. */
  offUrl?: string
}

export type ReviewerAnswer = {
  /** "Signed work order" or "Review posted, March 14, 2026". */
  item: string
  what: "record" | "date"
  answer: "confirmed" | "disputed"
}

export type ModerationChange = {
  caseHidden?: boolean
  caseRestored?: boolean
  /** Owner's own labels for the records, e.g. "Signed estimate". */
  filesRemoved?: string[]
  filesRestored?: string[]
}

const escape = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

/** A paragraph of text, or a bulleted list, or a button. */
type Block =
  | { p: string }
  | { list: string[] }
  | { button: { label: string; url: string } }

function render(
  subject: string,
  greeting: string,
  blocks: Block[],
  footer: string[],
): RenderedEmail {
  const text = [
    greeting,
    "",
    ...blocks.flatMap((block) => {
      if ("p" in block) return [block.p, ""]
      if ("list" in block) return [...block.list.map((item) => `- ${item}`), ""]
      return [`${block.button.label}: ${block.button.url}`, ""]
    }),
    "--",
    ...footer,
  ].join("\n")

  const body = blocks
    .map((block) => {
      if ("p" in block) {
        return `<p style="margin:0 0 16px">${escape(block.p)}</p>`
      }
      if ("list" in block) {
        return `<ul style="margin:0 0 16px;padding-left:20px">${block.list
          .map((item) => `<li style="margin:0 0 6px">${escape(item)}</li>`)
          .join("")}</ul>`
      }
      return `<p style="margin:8px 0 24px"><a href="${escape(block.button.url)}" style="display:inline-block;background:#1f2937;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 18px;border-radius:8px">${escape(block.button.label)}</a></p>`
    })
    .join("")

  const footerHtml = footer
    .map((line) =>
      escape(line).replace(
        /(https?:\/\/[^\s]+)/g,
        (url) => `<a href="${url}" style="color:#4b5563">${url}</a>`,
      ),
    )
    .join("<br>")

  const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e7e5e4;border-radius:12px;padding:28px 24px">
<p style="margin:0 0 20px;font-weight:700;letter-spacing:.02em">BothSides</p>
<p style="margin:0 0 16px">${escape(greeting)}</p>
${body}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e7e5e4;font-size:13px;color:#6b7280">${footerHtml}</p>
</div></body></html>`

  return { subject, text, html }
}

const greetingFor = (name: string) => `Hi ${name},`

function reviewerFooter(footer: Footer) {
  return [
    "You’re getting this because you published this case on BothSides. Replies to this email aren’t read.",
    footer.offUrl
      ? `Turn off emails about reviewer replies: ${footer.offUrl}`
      : "You can turn off emails about reviewer replies on your business page.",
  ]
}

const moderationFooter = [
  "You’re getting this because you published this case on BothSides. Replies to this email aren’t read.",
  "We always email you about reports and moderation decisions, because they change what readers see.",
]

export function replyPublishedEmail(info: CaseInfo, footer: Footer) {
  return render(
    `${info.reviewerName} replied to your case`,
    greetingFor(info.greetingName),
    [
      {
        p: `${info.reviewerName} added their side to your case about their review. BothSides checked that the reply comes from the person who wrote the review before showing it.`,
      },
      { p: "Their reply is now public on your case page, below your statement." },
      { button: { label: "Read the reply", url: `${info.caseUrl}#reviewer-side` } },
      {
        p: "You can update your side of the case at any time. Readers see that it was updated, and earlier versions stay public.",
      },
    ],
    reviewerFooter(footer),
  )
}

export function replyEditedEmail(info: CaseInfo, footer: Footer) {
  return render(
    `${info.reviewerName} edited their reply to your case`,
    greetingFor(info.greetingName),
    [
      { p: `${info.reviewerName} changed the wording of their reply on your case.` },
      { p: "Their earlier wording stays public on the case page, the same as yours does when you edit." },
      { button: { label: "Read the reply", url: `${info.caseUrl}#reviewer-side` } },
    ],
    reviewerFooter(footer),
  )
}

function describeAnswer(answer: ReviewerAnswer) {
  if (answer.what === "record") {
    return answer.answer === "confirmed"
      ? `${answer.item}: they say they signed it.`
      : `${answer.item}: they say they didn’t sign it.`
  }
  return answer.answer === "confirmed"
    ? `${answer.item}: they say this date is right.`
    : `${answer.item}: they dispute this date.`
}

export function reviewerAnsweredEmail(
  info: CaseInfo,
  answer: ReviewerAnswer,
  footer: Footer,
) {
  return render(
    `${info.reviewerName} answered a question on your case`,
    greetingFor(info.greetingName),
    [
      {
        p: `BothSides asks the reviewer to confirm or dispute the records you labeled customer-signed and the dates on your timeline. ${info.reviewerName} answered:`,
      },
      { list: [describeAnswer(answer)] },
      {
        p: "Their answer is shown on your case page next to the record or date. They may answer more than one; to keep your inbox quiet, we send at most one of these emails an hour.",
      },
      { button: { label: "See their answers", url: info.caseUrl } },
      ...(answer.answer === "disputed"
        ? [
            {
              p: "If you have a record that shows this, you can add it to the case. If you change a disputed date, readers still see that the reviewer disputed an earlier version.",
            },
          ]
        : []),
    ],
    reviewerFooter(footer),
  )
}

export function caseReportedEmail(info: CaseInfo, reasonLabel: string) {
  return render(
    "Someone reported your case",
    greetingFor(info.greetingName),
    [
      { p: "Someone reported your case to BothSides. The reason they chose:" },
      { list: [reasonLabel] },
      {
        p: "Nothing has changed yet. Readers can still see your case. A person at BothSides reviews every report, and we’ll email you if we hide the case or take down any files.",
      },
      {
        p: "If the report is right, for example a record shows someone’s private details, you can fix it now by editing your case.",
      },
      { button: { label: "Open your case", url: info.caseUrl } },
    ],
    [
      ...moderationFooter,
      "If several reports come in close together, we send one email.",
    ],
  )
}

export function moderationEmail(info: CaseInfo, change: ModerationChange) {
  const removed = change.filesRemoved ?? []
  const restored = change.filesRestored ?? []
  const fileWord = (count: number) => (count === 1 ? "a file" : `${count} files`)

  const subject = change.caseHidden
    ? "BothSides hid your case after a report"
    : removed.length
      ? `BothSides took down ${fileWord(removed.length)} from your case`
      : change.caseRestored
        ? "Your case is visible again"
        : `BothSides restored ${fileWord(restored.length)} on your case`

  const blocks: Block[] = []
  if (change.caseHidden) {
    blocks.push(
      { p: "After reviewing a report, BothSides hid your case. Readers who open its link see that it isn’t available." },
      { p: "To ask us to look again, edit the case to fix the problem. Saving your changes sends it back to BothSides for review." },
    )
  }
  if (removed.length) {
    blocks.push(
      {
        p: change.caseHidden
          ? "We also took down these files:"
          : "After reviewing a report, BothSides took down these files. The rest of your case is still public.",
      },
      { list: removed },
      { p: "Readers see “File removed by BothSides after a report” in their place." },
    )
    if (!change.caseHidden) {
      blocks.push({
        p: "If you think this was a mistake, use Report on your case page and choose “I’m from the business” to ask us to look again.",
      })
    }
  }
  if (change.caseRestored) {
    blocks.push({ p: "BothSides restored your case. Readers can see it again." })
  }
  if (restored.length) {
    blocks.push(
      { p: change.caseRestored ? "These files are back too:" : "BothSides restored these files on your case:" },
      { list: restored },
    )
  }
  blocks.push({ button: { label: "Open your case", url: info.caseUrl } })

  return render(subject, greetingFor(info.greetingName), blocks, moderationFooter)
}
