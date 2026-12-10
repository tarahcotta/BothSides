// Finds text on an evidence file that looks like a customer's private
// details, so the privacy check can suggest black-out boxes. Pure functions,
// no browser or server imports: the browser feeds it words read from the
// page (PDF text or OCR), and tests can feed it plain strings.
//
// It is a safety net, not a guarantee. It looks for patterns, so it misses
// names, signatures, faces, handwriting and anything OCR misreads, and it
// will flag the business's own phone number and address too. The owner
// still reviews every file. Names are only caught after a label such as
// "Bill to:" or "Customer:", because a bare name looks like any other words.

/** A box in fractions of the page's width and height (0 to 1). */
export type PageBox = { x: number; y: number; w: number; h: number }

/** A run of text on a page: a word from OCR, or a text item from a PDF. */
export type TextRun = { text: string; box: PageBox }

/** Runs that sit on the same line, left to right. */
export type TextLine = TextRun[]

export type SensitiveKind =
  | "card"
  | "card-last-four"
  | "phone"
  | "email"
  | "birthday"
  | "address"
  | "id-number"
  | "name"

export const KIND_LABEL: Record<SensitiveKind, string> = {
  card: "Card number",
  "card-last-four": "Card ending",
  phone: "Phone number",
  email: "Email address",
  birthday: "Birthday",
  address: "Street address",
  "id-number": "ID number",
  name: "Name",
}

export type SensitiveMatch = {
  kind: SensitiveKind
  /** The matched text, masked so the review list doesn't repeat it whole. */
  preview: string
  box: PageBox
}

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
const DATE = new RegExp(
  [
    String.raw`\b\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})\b`,
    String.raw`\b\d{4}-\d{2}-\d{2}\b`,
    String.raw`\b${MONTH}\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b`,
    String.raw`\b\d{1,2}\s+${MONTH}\.?,?\s+\d{4}\b`,
  ].join("|"),
  "gi",
)
const BIRTH_LABEL = /\b(?:d\.?o\.?b\.?|date\s+of\s+birth|birth\s*date|birthday|born(?:\s+on)?)\b/i

const STREET_SUFFIX =
  "(?:st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|way|pl|place|ter|terrace|cir|circle|pkwy|parkway|hwy|highway|trl|trail|sq|square|loop|row|aly|alley)"
const UNIT = String.raw`(?:,?\s*(?:apt|apartment|unit|suite|ste|#)\.?\s*#?\s*[\w-]+)?`

// "Bill to: Jane Morrison", "Customer name: J. R. Smith". The label is
// matched in any case; the name must start with capital letters.
const NAME_LABEL =
  /\b(?:bill(?:ed)?\s+to|ship(?:ped)?\s+to|sold\s+to|customer(?:\s+name)?|client(?:\s+name)?|guest(?:\s+name)?|patient(?:\s+name)?|cardholder(?:\s+name)?|name|attn|attention)\s*[:-]\s*/gi
const NAME_AFTER = /^(?:[A-Z][A-Za-z'’.-]*|de|del|la|van|von|da|di|le)(?:\s+(?:[A-Z][A-Za-z'’.-]*|de|del|la|van|von|da|di|le)){0,3}/

type Pattern = { kind: SensitiveKind; regex: RegExp; check?: (text: string) => boolean }

const PATTERNS: Pattern[] = [
  {
    // 13 to 19 digits, optionally split by spaces or dashes, that pass the
    // Luhn check every real card number passes.
    kind: "card",
    regex: /\b\d(?:[ -]?\d){12,18}\b/g,
    check: (text) => luhn(text.replace(/\D/g, "")),
  },
  {
    // 4-4-4-x groups read like a card even if OCR got a digit wrong.
    kind: "card",
    regex: /\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7}\b/g,
  },
  {
    // "**** 4242", "XXXX-4242", "ending in 4242", "Visa 4242", "last 4: 4242"
    kind: "card-last-four",
    regex:
      /(?:[*xX•·]{2,}[ -]?){1,3}\d{4}\b|\b(?:ending(?:\s+in)?|last\s+(?:4|four)(?:\s+digits)?|acct\.?|account)\s*(?:no\.?|number|#)?\s*[:#]?\s*\d{4}\b|\b(?:visa|mastercard|master\s+card|amex|american\s+express|discover|debit|credit(?:\s+card)?|card)\b\s*[-:#…]*\s*(?:x+|\*+|•+)?\s*\d{4}\b/gi,
  },
  {
    kind: "id-number",
    regex: /\b\d{3}-\d{2}-\d{4}\b/g,
  },
  {
    // US/Canada style: (555) 123-4567, 555-123-4567, 555.123.4567, +1 555 123 4567
    kind: "phone",
    regex: /(?:\+?1[\s.-]?)?(?:\(\d{3}\)\s?|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b/g,
  },
  {
    // International numbers written with a leading +.
    kind: "phone",
    regex: /\+\d{1,3}(?:[\s.-]?\d{2,4}){2,5}\b/g,
  },
  {
    kind: "email",
    regex: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g,
  },
  {
    kind: "address",
    regex: new RegExp(
      String.raw`\b\d{1,6}[A-Za-z]?\s+(?:[NSEW]\.?\s+)?(?:[A-Za-z0-9'.-]+\s+){0,4}${STREET_SUFFIX}\b\.?${UNIT}`,
      "gi",
    ),
  },
  {
    kind: "address",
    regex: /\b(?:p\.?\s?o\.?\s+box|post\s+office\s+box)\s+\d+\b/gi,
  },
  {
    // "Springfield, IL 62704" and "Toronto, ON M5V 2T6"
    kind: "address",
    regex:
      /\b[A-Z][A-Za-z.'-]+(?:\s+[A-Z][A-Za-z.'-]+){0,3},?\s+[A-Z]{2}\s+(?:\d{5}(?:-\d{4})?|[A-Z]\d[A-Z]\s?\d[A-Z]\d)\b/g,
  },
]

export function luhn(digits: string) {
  if (digits.length < 13 || digits.length > 19 || /^(\d)\1+$/.test(digits)) return false
  let sum = 0
  for (let index = 0; index < digits.length; index += 1) {
    let digit = Number(digits[digits.length - 1 - index])
    if (index % 2 === 1) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return sum % 10 === 0
}

/** Keeps the shape of the match but hides most of it: "•••• 4242". */
export function maskPreview(kind: SensitiveKind, text: string) {
  const clean = text.replace(/\s+/g, " ").trim()
  if (kind === "email") {
    const [user, domain] = clean.split("@")
    return `${user.slice(0, 1)}•••@${domain ?? ""}`
  }
  if (kind === "name") {
    return clean
      .split(" ")
      .map((part) => `${part.slice(0, 1)}•••`)
      .join(" ")
  }
  if (kind === "address") {
    return clean.length > 6 ? `${clean.slice(0, 3)}•••${clean.slice(-3)}` : "•••"
  }
  const digits = clean.replace(/\D/g, "")
  if (digits.length >= 4) return `•••• ${digits.slice(-4)}`
  return "••••"
}

type Located = { text: string; start: number; end: number; run: TextRun }

/** Joins a line's runs with single spaces, remembering where each run sits. */
function joinLine(line: TextLine) {
  const located: Located[] = []
  let text = ""
  for (const run of line) {
    const value = run.text.replace(/\s+/g, " ").trim()
    if (!value) continue
    if (text) text += " "
    located.push({ text: value, start: text.length, end: text.length + value.length, run })
    text += value
  }
  return { text, located }
}

/**
 * The box covering characters [start, end) of a joined line. A run that is
 * only partly inside the match gets a slice of its width in proportion to
 * the characters matched, padded so a misjudged slice still covers.
 */
function boxFor(located: Located[], start: number, end: number): PageBox | null {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const item of located) {
    if (item.end <= start || item.start >= end) continue
    const { box } = item.run
    const length = Math.max(1, item.text.length)
    const from = Math.max(0, start - item.start) / length
    const to = Math.min(length, end - item.start) / length
    left = Math.min(left, box.x + box.w * from)
    right = Math.max(right, box.x + box.w * to)
    top = Math.min(top, box.y)
    bottom = Math.max(bottom, box.y + box.h)
  }
  if (!Number.isFinite(left)) return null
  const height = bottom - top
  const padX = Math.max(0.004, height * 0.35)
  const padY = height * 0.2
  const x = Math.max(0, left - padX)
  const y = Math.max(0, top - padY)
  return {
    x,
    y,
    w: Math.min(1, right + padX) - x,
    h: Math.min(1, bottom + padY) - y,
  }
}

function overlaps(a: [number, number], b: [number, number]) {
  return a[0] < b[1] && b[0] < a[1]
}

/** Finds likely private details on one page's lines of text. */
export function findSensitive(lines: TextLine[]): SensitiveMatch[] {
  const found: SensitiveMatch[] = []
  const joined = lines.map(joinLine)

  joined.forEach(({ text, located }, lineIndex) => {
    if (!text) return
    const taken: [number, number][] = []
    const add = (kind: SensitiveKind, start: number, end: number) => {
      if (taken.some((range) => overlaps(range, [start, end]))) return
      const box = boxFor(located, start, end)
      if (!box) return
      taken.push([start, end])
      found.push({ kind, preview: maskPreview(kind, text.slice(start, end)), box })
    }

    // Birthdays first: a date is only private when it's labelled as a birth
    // date, on this line or the line above. Invoice and visit dates aren't.
    const labelled =
      BIRTH_LABEL.test(text) || (lineIndex > 0 && BIRTH_LABEL.test(joined[lineIndex - 1].text))
    if (labelled) {
      for (const match of text.matchAll(DATE)) {
        add("birthday", match.index!, match.index! + match[0].length)
      }
    }

    for (const label of text.matchAll(NAME_LABEL)) {
      const start = label.index! + label[0].length
      const name = text.slice(start).match(NAME_AFTER)?.[0].replace(/\s+(?:de|del|la|van|von|da|di|le)$/, "")
      if (name && /^[A-Z]/.test(name)) add("name", start, start + name.length)
    }

    for (const pattern of PATTERNS) {
      for (const match of text.matchAll(pattern.regex)) {
        if (pattern.check && !pattern.check(match[0])) continue
        add(pattern.kind, match.index!, match.index! + match[0].length)
      }
    }
  })
  return found
}

/**
 * Groups loose runs (PDF text items arrive in drawing order) into lines by
 * their vertical centre, then sorts each line left to right.
 */
export function groupIntoLines(runs: TextRun[]): TextLine[] {
  const sorted = runs
    .filter((run) => run.text.trim())
    .sort((a, b) => a.box.y + a.box.h / 2 - (b.box.y + b.box.h / 2))
  const lines: { centre: number; height: number; runs: TextRun[] }[] = []
  for (const run of sorted) {
    const centre = run.box.y + run.box.h / 2
    const line = lines.find(
      (candidate) =>
        Math.abs(candidate.centre - centre) < Math.max(candidate.height, run.box.h) * 0.5,
    )
    if (line) line.runs.push(run)
    else lines.push({ centre, height: run.box.h, runs: [run] })
  }
  return lines
    .sort((a, b) => a.centre - b.centre)
    .map((line) => line.runs.sort((a, b) => a.box.x - b.box.x))
}
