// The instructions and safety checks for "Suggest a description", the AI
// draft of an evidence file's text alternative. Pure functions, no server
// or browser imports, so the rules can be read and tested on their own.

import { findSensitive, KIND_LABEL, type TextRun } from "./sensitive-scan"

/** Kept well under the field's 1000 characters: alt text should be short. */
export const SUGGESTION_MAX = 300

/** The model's reply when it can't tell what a file shows. */
export const UNREADABLE = "UNREADABLE"

export const DESCRIBE_INSTRUCTIONS = `You write short, factual descriptions of files a business owner uploaded as records on BothSides, a site where businesses publish their side of a customer review. Your description is the file's text alternative: people who use screen readers, or can't open the file, read it instead of seeing the file.

Rules:
- Say what kind of record it is and what it visibly shows: the type of document or photo, the business that issued it, dates, totals, order or invoice numbers, and status words printed on it (paid, signed, refunded, delivered). For a photo, say what it shows.
- Start with the kind of record. One or two plain sentences, at most ${SUGGESTION_MAX} characters. Example: "Signed order form dated May 2, 2026, for a custom cake. Total $240, marked paid."
- Never include a private person's details: no names of customers or staff, phone numbers, email addresses, street addresses, card or account numbers (not even the last four digits), ID numbers, birthdays, licence plates, or descriptions of faces. Call people by their role, such as "the customer" or "a staff member".
- Solid black boxes are details the owner hid on purpose. Never guess what is under them. You may say "some details are blacked out".
- Describe, don't argue. No opinions or conclusions, and no words like "proves", "clearly", "false", "lied" or "fake". Don't mention the review or say who is right.
- Only state what you can actually read. If a value is blurry, cut off or uncertain, leave it out rather than guess.
- If you can't tell what the file shows, reply with exactly ${UNREADABLE}.

Reply with the description only: no quotes, labels or preamble.`

/** Tidies the model's reply into one short paragraph. */
export function cleanSuggestion(raw: string): string {
  let text = raw
    .replace(/^\s*(?:description|alt text)\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["“'](.*)["”']$/, "$1")
    .trim()
  if (text.length > SUGGESTION_MAX) {
    // Cut at the last full sentence that fits, or at a word.
    const cut = text.slice(0, SUGGESTION_MAX)
    const stop = cut.lastIndexOf(". ")
    text = stop > 80 ? cut.slice(0, stop + 1) : cut.replace(/\s+\S*$/, "") + "…"
  }
  return text
}

/**
 * Private details the draft repeats anyway (the instructions forbid them, but
 * models slip). Uses the same pattern finder as the upload privacy check, so
 * it misses plain names; the owner still reads every word.
 */
export function privateDetailsIn(text: string): string[] {
  const words = text.split(" ").filter(Boolean)
  const runs: TextRun[] = words.map((word, i) => ({
    text: word,
    box: { x: i / words.length, y: 0, w: 1 / words.length, h: 0.02 },
  }))
  const kinds = new Set(findSensitive([runs]).map((match) => KIND_LABEL[match.kind]))
  return [...kinds]
}
