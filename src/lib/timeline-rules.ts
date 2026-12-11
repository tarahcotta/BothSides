// Shared by the Cases collection (server), the publish/edit actions and the
// case form (client), so all three apply the same timeline rules. No
// server-only imports here.

/**
 * What happened, in the order it usually happens. The service date and the
 * review date are the two anchors every new case needs. The business's
 * response is the publish date, which BothSides records itself, so the owner
 * never types it.
 */
export const TIMELINE_EVENT_TYPES = [
  "service",
  "contact",
  "review",
  "reply",
  "refund",
  "resolution",
  "other",
] as const
export type TimelineEventType = (typeof TIMELINE_EVENT_TYPES)[number]

/** Every new case needs these. Everything else is optional. */
export const TIMELINE_ANCHORS = ["service", "review"] as const

export const TIMELINE_EVENT_LABELS: Record<
  TimelineEventType,
  { option: string; title: string }
> = {
  service: { option: "Service or visit", title: "Service or visit" },
  contact: { option: "Contact with the customer", title: "Contact with the customer" },
  review: { option: "Review posted", title: "Review posted" },
  reply: { option: "Replied to the review", title: "Business replied to the review" },
  refund: { option: "Refund offered", title: "Refund offered" },
  resolution: { option: "Resolved", title: "Resolved" },
  other: { option: "Something else", title: "Other" },
}

/** Room for one line, like "Called twice, left a voicemail". */
export const TIMELINE_NOTE_MAX = 140
export const TIMELINE_MAX_EVENTS = 12
/** Older than this is almost certainly a typo. */
const EARLIEST_YEAR = 2000

export const isTimelineEventType = (value: unknown): value is TimelineEventType =>
  typeof value === "string" &&
  (TIMELINE_EVENT_TYPES as readonly string[]).includes(value)

/**
 * A date as the owner knows it: "2026-03-14", or "2026-03" when they only
 * remember the month. A vague date that's honest beats a precise one that's
 * wrong, so month-only is a full answer, not a fallback.
 */
export type TimelineDate = string

export type DateRange = { start: number; end: number; exact: boolean }

const DAY = 24 * 60 * 60 * 1000

/** The span of days a date covers, in UTC ms, or null if it isn't a date. */
export function rangeOf(value: unknown): DateRange | null {
  if (typeof value !== "string") return null
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return null
  if (match[3] === undefined) {
    return {
      start: Date.UTC(year, month - 1, 1),
      end: Date.UTC(year, month, 1) - DAY,
      exact: false,
    }
  }
  const day = Number(match[3])
  const start = Date.UTC(year, month - 1, day)
  // Date.UTC rolls Feb 31 into March; reject it instead.
  if (new Date(start).getUTCDate() !== day) return null
  return { start, end: start, exact: true }
}

export const isTimelineDate = (value: unknown): value is TimelineDate =>
  rangeOf(value) !== null

/** Today's date as the latest time zone on Earth sees it, so no owner is told their today is the future. */
function latestToday(now: Date) {
  const ahead = new Date(now.getTime() + 14 * 60 * 60 * 1000)
  return Date.UTC(ahead.getUTCFullYear(), ahead.getUTCMonth(), ahead.getUTCDate())
}

export type TimelineEventInput = {
  type: TimelineEventType
  date: TimelineDate
  note?: string
  /** Evidence file id the business says shows this date. */
  file?: string | number | null
}

/**
 * Problems with a timeline, keyed by row index ("events.2") or "events" for
 * the whole list. Empty when it's fine.
 * - requireAnchors: new cases (and cases that already have a timeline) need
 *   one service date and one review date.
 * - fileIds: the files on this case; a date can only point at one of them.
 */
export function timelineProblems(
  events: TimelineEventInput[],
  {
    requireAnchors,
    fileIds,
    now = new Date(),
  }: { requireAnchors: boolean; fileIds?: string[]; now?: Date },
): Record<string, string> {
  const problems: Record<string, string> = {}
  if (events.length > TIMELINE_MAX_EVENTS) {
    problems.events = `A timeline can have up to ${TIMELINE_MAX_EVENTS} dates.`
    return problems
  }
  const today = latestToday(now)
  events.forEach((event, index) => {
    const key = `events.${index}`
    if (!isTimelineEventType(event.type)) {
      problems[key] = "Choose what happened."
      return
    }
    const range = rangeOf(event.date)
    if (!range) {
      problems[key] = "Choose a date, or at least the month."
      return
    }
    if (range.start > today) {
      problems[key] = "This date is in the future."
      return
    }
    if (new Date(range.start).getUTCFullYear() < EARLIEST_YEAR) {
      problems[key] = "Check the year."
      return
    }
    if ((event.note ?? "").length > TIMELINE_NOTE_MAX) {
      problems[key] = `Keep the note under ${TIMELINE_NOTE_MAX} characters.`
      return
    }
    if (event.type === "other" && !event.note?.trim()) {
      problems[key] = "Say in a few words what happened."
      return
    }
    if (
      event.file != null &&
      event.file !== "" &&
      fileIds &&
      !fileIds.includes(String(event.file))
    ) {
      problems[key] = "That record isn’t attached to this case any more."
    }
  })
  const missing: string[] = []
  for (const anchor of TIMELINE_ANCHORS) {
    const count = events.filter((event) => event.type === anchor).length
    if (count > 1) {
      problems.events = `Add only one ${TIMELINE_EVENT_LABELS[anchor].option.toLowerCase()} date.`
    } else if (requireAnchors && count === 0) {
      missing.push(anchor === "service" ? "the date of the service or visit" : "the date the review was posted")
    }
  }
  if (missing.length) {
    problems.events = `Add ${missing.join(" and ")}. The month is enough if you don’t remember the day.`
  }
  // Order checks only make sense once each date is valid on its own.
  if (Object.keys(problems).length) return problems
  const first = (type: TimelineEventType) =>
    events.findIndex((event) => event.type === type)
  const service = first("service")
  const review = first("review")
  if (service >= 0 && review >= 0) {
    const s = rangeOf(events[service].date)!
    const r = rangeOf(events[review].date)!
    if (s.start > r.end) {
      problems[`events.${review}`] =
        "The review date is before the service date. Check both dates."
    }
  }
  if (service >= 0) {
    const s = rangeOf(events[service].date)!
    events.forEach((event, index) => {
      if (event.type !== "refund" && event.type !== "resolution") return
      if (rangeOf(event.date)!.end < s.start) {
        problems[`events.${index}`] =
          `${TIMELINE_EVENT_LABELS[event.type].option} can’t be before the service date.`
      }
    })
  }
  return problems
}

const monthFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
})
const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

/** "March 14, 2026", or "March 2026" for a month-only date. */
export function formatTimelineDate(value: TimelineDate) {
  const range = rangeOf(value)
  if (!range) return value
  return (range.exact ? dayFormat : monthFormat).format(new Date(range.start))
}

/**
 * The plain length of time between two dates, or null when it's too short to
 * show. Stated as a measurement only: the reader decides what it means.
 */
export function gapBetween(earlier: DateRange, later: DateRange): string | null {
  if (earlier.exact && later.exact) {
    const days = Math.round((later.start - earlier.start) / DAY)
    if (days < 2) return null
    return `${days} days`
  }
  const months = (range: DateRange) => {
    const date = new Date(range.start)
    return date.getUTCFullYear() * 12 + date.getUTCMonth()
  }
  const diff = months(later) - months(earlier)
  if (diff < 1) return null
  return `About ${diff} ${diff === 1 ? "month" : "months"}`
}
