// Rule-based review of an owner's statement before it goes public.
// It never adds claims. It points at wording that makes a statement read
// as a rebuttal instead of a record, and offers a few mechanical fixes.

export type IssueKind =
  | "private"
  | "accusation"
  | "speculation"
  | "absolute"
  | "shouting"
  | "address"
  | "no-time"
  | "records"
  | "length"

export type StatementIssue = {
  kind: IssueKind
  severity: "fix" | "consider"
  title: string
  advice: string
  matches: string[]
}

type Rule = {
  kind: IssueKind
  severity: StatementIssue["severity"]
  title: string
  advice: string
  pattern: RegExp
}

const rules: Rule[] = [
  {
    kind: "private",
    severity: "fix",
    title: "Private details",
    advice:
      "Remove phone numbers, email addresses, and card or account numbers. Refer to the record instead, for example “invoice 1042”.",
    pattern:
      /\b[\w.+-]+@[\w-]+\.[\w.]+\b|(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b|\b(?:\d[ -]?){13,19}\b/g,
  },
  {
    kind: "accusation",
    severity: "fix",
    title: "Accusations and insults",
    advice:
      "Readers discount a reply that attacks the reviewer. Describe what happened and let the records speak.",
    pattern:
      /\b(liar|lying|lied|lies|scam(?:mer)?|fraud|fake|crazy|insane|ridiculous|rude|idiot\w*|stupid|entitled|disgusting|pathetic|ungrateful|psycho|nuts|delusional|clueless|troll)\b/gi,
  },
  {
    kind: "speculation",
    severity: "fix",
    title: "Guesses about motive",
    advice:
      "You can’t show what the reviewer was thinking. Keep to what your records show.",
    pattern:
      /\b(just wants?|wanted something for free|looking for (?:a )?(?:free|discount|refund)|trying to get|obviously|clearly|i think|i guess|i bet|probably|must have)\b/gi,
  },
  {
    kind: "absolute",
    severity: "consider",
    title: "Absolute words",
    advice:
      "“Never” and “always” invite a single counterexample. Replace them with the specific dates or counts.",
    pattern: /\b(never|always|everyone|nobody|no one|every single|100%)\b/gi,
  },
  {
    kind: "shouting",
    severity: "consider",
    title: "Shouting",
    advice:
      "All-caps words and repeated exclamation marks read as anger. Apply safe fixes to tone these down.",
    pattern: /\b[A-Z]{2,}\b|!{2,}|\?{2,}/g,
  },
  {
    kind: "address",
    severity: "consider",
    title: "Talking to the reviewer",
    advice:
      "This page is read by future customers. Write about the customer (“the customer approved…”) rather than to them (“you approved…”).",
    pattern: /\b(you|your|you're|youre|yourself)\b/gi,
  },
]

const timePattern =
  /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b|\b\d{1,2}(?::\d{2})?\s?(?:am|pm)\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|yesterday|today)\b/i

const recordWords =
  /\b(invoice|receipt|estimate|work order|authori[sz]ation|contract|agreement|log|camera|footage|photo|text message|email|gps|record|statement|signature|signed)\b/i

// Common acronyms stay in capitals. Other all-caps words read as shouting.
const acronyms = new Set([
  "ASAP", "HVAC", "OSHA", "USPS", "USDA", "NAPA", "AAA", "LLC", "PDF", "GPS",
  "VIN", "DMV", "IRS", "HOA", "CEO", "EMT", "ADA", "UPS", "ATM", "ETA",
])
const isShouted = (word: string) => word.length >= 4 && !acronyms.has(word)

export function checkStatement(
  text: string,
  recordCount: number,
): StatementIssue[] {
  const issues: StatementIssue[] = []
  if (!text.trim()) return issues

  for (const rule of rules) {
    const found = new Set<string>()
    for (const match of text.matchAll(rule.pattern)) {
      const value = match[0].trim()
      if (rule.kind === "shouting" && /^[A-Z]+$/.test(value) && !isShouted(value))
        continue
      if (value) found.add(value)
    }
    if (found.size) {
      issues.push({
        kind: rule.kind,
        severity: rule.severity,
        title: rule.title,
        advice: rule.advice,
        matches: [...found].slice(0, 6),
      })
    }
  }

  if (!timePattern.test(text)) {
    issues.push({
      kind: "no-time",
      severity: "consider",
      title: "No dates or times",
      advice:
        "A timeline is the easiest part to check. Add when the customer arrived, what was agreed, and when.",
      matches: [],
    })
  }

  const mention = text.match(recordWords)
  if (mention && recordCount === 0) {
    issues.push({
      kind: "records",
      severity: "consider",
      title: "Records mentioned but not added",
      advice:
        "Your statement mentions a record. Add it in step 3 so readers can see it.",
      matches: [mention[0]],
    })
  }

  if (text.length > 1200) {
    issues.push({
      kind: "length",
      severity: "consider",
      title: "Long statement",
      advice:
        "Most readers skim. Lead with the two or three facts that matter most.",
      matches: [],
    })
  }

  const order = { fix: 0, consider: 1 }
  return issues.sort((a, b) => order[a.severity] - order[b.severity])
}

/** The words of a text, ignoring case and punctuation. */
const wordsOf = (text: string) =>
  (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ")

/**
 * True when two versions say the same thing word for word, so only
 * capitals, punctuation, and line breaks differ. Tone fixes must pass this:
 * they may soften how a statement reads, never what it claims.
 */
export function sameWords(a: string, b: string): boolean {
  return wordsOf(a) === wordsOf(b)
}

// Tone fixes, mechanical only: capitals, exclamation marks, and bullet
// points. No word is added, removed, or reworded, so no fact can change. If a
// rule ever would change a word, the statement comes back untouched.
export function tidyStatement(text: string): string {
  const tidied = tidyMarks(text)
  return sameWords(text, tidied) ? tidied : text
}

function tidyMarks(text: string): string {
  const sentences = text
    .split(/\n+|\s+•\s+/)
    .map((line) => line.replace(/^\s*[•*-]\s*/, "").trim())
    .filter(Boolean)
    .map((line) => {
      let next = line
        .replace(/\b[A-Z]{2,}\b/g, (word) =>
          isShouted(word) ? word.toLowerCase() : word,
        )
        .replace(/!+/g, ".")
        .replace(/\?{2,}/g, "?")
        .replace(/\s{2,}/g, " ")
        .replace(/\s+([.,;:?])/g, "$1")
      next = next
        .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
        .replace(/([.?]\s+)(\p{Ll})/gu, (_, gap, c) => gap + c.toUpperCase())
      if (!/[.?:]$/.test(next)) next += "."
      return next.replace(/\.{2,}$/, ".")
    })
  return sentences.join(" ")
}
