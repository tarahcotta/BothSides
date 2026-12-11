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
      "All-caps words and repeated exclamation marks read as anger. Tone fixes handle exclamation marks and runs of capitals. A single all-caps word might be a name, so they leave it alone: change it yourself if it isn’t one.",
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
// rule ever would change a word, the statement comes back untouched and the
// result says it was blocked, so the screen can say why nothing happened.

export type ToneFixKind = "capitals" | "punctuation" | "lists"
export type ToneFixOptions = Record<ToneFixKind, boolean>
export const allToneFixes: ToneFixOptions = {
  capitals: true,
  punctuation: true,
  lists: true,
}

export type TidyResult = {
  text: string
  /** A fix would have changed a word, so nothing was changed. */
  blocked: boolean
}

export function tidyStatement(
  text: string,
  options: ToneFixOptions = allToneFixes,
): TidyResult {
  const tidied = tidyMarks(text, options)
  return sameWords(text, tidied)
    ? { text: tidied, blocked: false }
    : { text, blocked: true }
}

const bullet = /^\s*[•*-]\s+/

function tidyMarks(text: string, options: ToneFixOptions): string {
  // Paragraphs stay paragraphs: only bullet lists inside one are joined.
  return text
    .split(/(\n[ \t]*\n\s*)/)
    .map((part, index) =>
      index % 2 ? part : tidyParagraph(part, options),
    )
    .join("")
}

function tidyParagraph(paragraph: string, options: ToneFixOptions): string {
  let lines = paragraph.split("\n")
  if (options.lists) {
    // "a • b • c" written on one line is a list too.
    lines = lines.flatMap((line) =>
      line.split(/\s+•\s+/).map((part, i) => (i ? `• ${part}` : part)),
    )
    const joined: string[] = []
    for (const line of lines) {
      const isItem = bullet.test(line)
      const item = line.replace(bullet, "").trim()
      if (isItem && item) {
        const prev = joined.length ? joined[joined.length - 1] : null
        const sentence = endSentence(capitalizeFirst(item))
        if (prev !== null && prev.trim()) {
          joined[joined.length - 1] = `${endSentence(prev.trimEnd())} ${sentence}`
        } else if (prev !== null) {
          joined[joined.length - 1] = sentence
        } else {
          joined.push(sentence)
        }
      } else {
        joined.push(line)
      }
    }
    lines = joined
  }
  return lines
    .map((line) => {
      // Capitals first: a shout is spotted by the "!" that follows it.
      let next = options.capitals ? lowerShouting(line) : line
      if (options.punctuation) {
        next = next
          .replace(/\?+!+[?!]*|!+\?+[?!]*/g, "?")
          .replace(/!+/g, ".")
          .replace(/\?{2,}/g, "?")
          .replace(/(\S)[ \t]{2,}/g, "$1 ")
          .replace(/[ \t]+([.,;:?])/g, "$1")
          .replace(/\.{2,}$/, ".")
      }
      return next
    })
    .join("\n")
}

const endSentence = (line: string) =>
  /[.?!:;,]$/.test(line) ? line.replace(/!+$/, ".") : `${line}.`
const capitalizeFirst = (line: string) =>
  line.replace(/^\p{Ll}/u, (c) => c.toUpperCase())

/**
 * Lowercases shouted words: runs of two or more all-caps words, and an
 * all-caps word that comes before an exclamation mark. A lone all-caps word
 * is left alone, because it's more likely a name (GEICO, CARFAX) than a
 * shout. Then it puts back the capital at the start of each sentence.
 */
function lowerShouting(line: string): string {
  const shoutable = (word: string) => word.length >= 2 && !acronyms.has(word)
  let changed = false
  let next = line.replace(
    /\b[A-Z]{2,}\b(?:[\s,]+\b[A-Z]{2,}\b)+/g,
    (run) => {
      const words = run.match(/[A-Z]{2,}/g) ?? []
      if (words.filter(shoutable).length < 2) return run
      changed = true
      return run.replace(/[A-Z]{2,}/g, (w) => (shoutable(w) ? w.toLowerCase() : w))
    },
  )
  next = next.replace(/\b([A-Z]{2,})\b(?=[ \t]*!)/g, (word) => {
    if (!isShouted(word)) return word
    changed = true
    return word.toLowerCase()
  })
  if (!changed) return next
  return next
    .replace(/^(\s*)(\p{Ll})/u, (_, gap, c) => gap + c.toUpperCase())
    .replace(/([.?!]\s+)(\p{Ll})/gu, (_, gap, c) => gap + c.toUpperCase())
}

// --- Showing and undoing tone fixes -------------------------------------

/** A text split into the words and the gaps between them. */
type Split = { gaps: string[]; words: string[] }

function split(text: string): Split {
  const gaps: string[] = []
  const words: string[] = []
  let last = 0
  for (const match of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    gaps.push(text.slice(last, match.index))
    words.push(match[0])
    last = match.index + match[0].length
  }
  gaps.push(text.slice(last))
  return { gaps, words }
}

export type DiffPart = { kind: "same" | "removed" | "added"; text: string }

/**
 * The changes between a statement and its tone-fixed version. Both have the
 * same words in the same order, so they line up word by word.
 */
export function toneDiff(before: string, after: string): DiffPart[] {
  const a = split(before)
  const b = split(after)
  if (a.words.length !== b.words.length) {
    return [
      { kind: "removed", text: before },
      { kind: "added", text: after },
    ]
  }
  const parts: DiffPart[] = []
  const push = (kind: DiffPart["kind"], text: string) => {
    if (!text) return
    const last = parts[parts.length - 1]
    if (last && last.kind === kind) last.text += text
    else parts.push({ kind, text })
  }
  const pair = (x: string, y: string, whole = false) => {
    if (x === y) return push("same", x)
    if (whole) {
      push("removed", x)
      push("added", y)
      return
    }
    // Show only the characters that differ, so ":\n- " becoming ": "
    // reads as a removed line break and dash, not a replaced colon.
    let head = 0
    while (head < x.length && head < y.length && x[head] === y[head]) head++
    let tail = 0
    while (
      tail < x.length - head &&
      tail < y.length - head &&
      x[x.length - 1 - tail] === y[y.length - 1 - tail]
    )
      tail++
    push("same", x.slice(0, head))
    push("removed", x.slice(head, x.length - tail))
    push("added", y.slice(head, y.length - tail))
    push("same", x.slice(x.length - tail))
  }
  a.words.forEach((word, i) => {
    pair(a.gaps[i], b.gaps[i])
    pair(word, b.words[i], true)
  })
  pair(a.gaps[a.words.length], b.gaps[b.words.length])
  return group(parts)
}

/**
 * Joins changes that only spaces separate into one before/after pair, so a
 * shouted sentence reads as one change instead of one per word.
 */
function group(parts: DiffPart[]): DiffPart[] {
  const out: DiffPart[] = []
  let removed = ""
  let added = ""
  let open = false
  const flush = () => {
    if (removed) out.push({ kind: "removed", text: removed })
    if (added) out.push({ kind: "added", text: added })
    removed = added = ""
    open = false
  }
  parts.forEach((part, i) => {
    if (part.kind === "removed") {
      removed += part.text
      open = true
    } else if (part.kind === "added") {
      added += part.text
      open = true
    } else if (
      open &&
      /^[ \t]+$/.test(part.text) &&
      parts.slice(i + 1).find((next) => next.kind !== "same" || next.text)?.kind !== "same"
    ) {
      removed += part.text
      added += part.text
    } else {
      flush()
      out.push(part)
    }
  })
  flush()
  return out
}

/** How many separate places a diff changes. */
export const changeCount = (parts: DiffPart[]) =>
  parts.filter(
    (part, i) =>
      part.kind === "removed" || (part.kind === "added" && parts[i - 1]?.kind !== "removed"),
  ).length

/**
 * Takes the tone fixes back out of `current`, keeping every edit the owner
 * made after applying them. `original` is the text before the fixes and
 * `fixed` the text right after. Where the owner rewrote a stretch, their
 * version stays as typed.
 */
export function undoToneFixes(
  original: string,
  fixed: string,
  current: string,
): string {
  const o = split(original)
  const f = split(fixed)
  const c = split(current)
  if (o.words.length !== f.words.length) return current
  const match = matchWords(f.words, c.words)
  // A word alone in rewritten text ("we", "the") can line up with the fixed
  // text by chance. Only trust matches that come in runs of two or more.
  const inRun = (j: number) =>
    match[j] >= 0 &&
    ((j > 0 && match[j - 1] === match[j] - 1) ||
      (j + 1 < match.length && match[j + 1] === match[j] + 1) ||
      f.words.length === 1)
  const trusted = match.map((_, j) => inRun(j))
  trusted.forEach((ok, j) => {
    if (!ok) match[j] = -1
  })
  let out = ""
  c.words.forEach((word, j) => {
    const i = match[j]
    const prevMatched = j === 0 ? i === 0 : i > 0 && match[j - 1] === i - 1
    const gap =
      i >= 0 && prevMatched && c.gaps[j] === f.gaps[i] ? o.gaps[i] : c.gaps[j]
    out += gap + (i >= 0 ? o.words[i] : word)
  })
  const n = f.words.length
  const m = c.words.length
  const lastMatched = m === 0 ? n === 0 : match[m - 1] === n - 1
  const tail =
    lastMatched && c.gaps[m] === f.gaps[n] ? o.gaps[n] : c.gaps[m]
  return out + tail
}

/** For each word of `b`, the index of the same word in `a`, or -1. */
function matchWords(a: string[], b: string[]): number[] {
  const match = new Array<number>(b.length).fill(-1)
  let start = 0
  while (start < a.length && start < b.length && a[start] === b[start]) {
    match[start] = start
    start++
  }
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--
    endB--
    match[endB] = endA
  }
  // Longest common subsequence over the part in between, usually small.
  const rows = endA - start
  const cols = endB - start
  if (!rows || !cols) return match
  const table = Array.from({ length: rows + 1 }, () => new Uint16Array(cols + 1))
  for (let x = rows - 1; x >= 0; x--) {
    for (let y = cols - 1; y >= 0; y--) {
      table[x][y] =
        a[start + x] === b[start + y]
          ? table[x + 1][y + 1] + 1
          : Math.max(table[x + 1][y], table[x][y + 1])
    }
  }
  let x = 0
  let y = 0
  while (x < rows && y < cols) {
    if (a[start + x] === b[start + y]) {
      match[start + y] = start + x
      x++
      y++
    } else if (table[x + 1][y] >= table[x][y + 1]) x++
    else y++
  }
  return match
}
