import { evidenceStatusOf } from "./evidence-rules"
import type { CaseFile, ReviewPlatform } from "./case-types"

/**
 * Owner-reply rules for each review platform. Limits are the hard caps the
 * platforms enforce; we aim far below them because short replies get read.
 * Google: replies are capped at 4,000 characters and must not share the
 * reviewer's private information. Yelp: public comments are capped at 5,000
 * characters and can't contain emoji.
 */
export const platformReplyRules: Record<
  ReviewPlatform,
  { limit: number; where: string; noEmoji: boolean }
> = {
  Google: {
    limit: 4000,
    where: "Post it with Reply under the review in your Google Business Profile.",
    noEmoji: false,
  },
  Yelp: {
    limit: 5000,
    where:
      "Post it as a Public Comment under the review, not as a private message.",
    noEmoji: true,
  },
  Other: {
    limit: 4000,
    where: "Post it as the business’s public reply under the review.",
    noEmoji: false,
  },
}

/**
 * The suggested public reply. It thanks the reviewer, doesn't argue the facts
 * (the case page does that), doesn't name the reviewer, only mentions records
 * when the case actually lists some, and invites the reviewer to reply on
 * the case page, which is how most reviewers will find it.
 */
export function suggestedReply(
  item: Pick<CaseFile, "evidence">,
  link: string,
) {
  const { level } = evidenceStatusOf(item.evidence)
  const what =
    level === "attached"
      ? "our account of what happened, with a timeline and the records we kept"
      : level === "named"
        ? "our account of what happened, with a timeline and a list of the records we kept"
        : "our account of what happened, with a timeline"
  // The link goes last, on its own line, so no punctuation sticks to it and
  // platforms that auto-link URLs pick it up cleanly.
  return [
    "Thank you for taking the time to share this. We’re sorry this visit didn’t go the way you hoped, and we’d still welcome the chance to talk it through with you directly.",
    `So that anyone reading can see both sides, we’ve posted ${what}. You’re welcome to add your side on the same page:`,
    link,
  ].join("\n")
}

const emojiPattern = /\p{Extended_Pictographic}/u

export type ReplyIssue = { id: string; message: string }

/** Problems that would get the reply rejected, removed, or misread. */
export function checkReply(
  text: string,
  link: string,
  platform: ReviewPlatform,
): ReplyIssue[] {
  const rules = platformReplyRules[platform]
  const issues: ReplyIssue[] = []
  if (!text.trim()) {
    issues.push({ id: "empty", message: "The reply is empty." })
    return issues
  }
  if (link && !text.includes(link)) {
    issues.push({
      id: "link",
      message: "The case link is missing, so readers can’t find your side.",
    })
  }
  if (text.length > rules.limit) {
    issues.push({
      id: "length",
      message: `${platform === "Other" ? "Most platforms" : platform} won’t accept more than ${rules.limit.toLocaleString("en-US")} characters.`,
    })
  }
  if (rules.noEmoji && emojiPattern.test(text)) {
    issues.push({ id: "emoji", message: "Yelp rejects replies with emoji." })
  }
  return issues
}
