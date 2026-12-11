'use client'

import { Fragment, type ReactNode } from "react"
import { Plus, X } from "lucide-react"
import type { EvidenceItem, TimelineEvent } from "@/lib/case-types"
import {
  TIMELINE_ANCHORS,
  TIMELINE_EVENT_LABELS,
  TIMELINE_EVENT_TYPES,
  TIMELINE_MAX_EVENTS,
  TIMELINE_NOTE_MAX,
  formatTimelineDate,
  gapBetween,
  rangeOf,
  timelineProblems,
  type DateRange,
  type TimelineEventType,
} from "@/lib/timeline-rules"
import { LocalDateTime } from "./LocalDateTime"

/* ------------------------------------------------------------------ */
/* Owner form                                                          */
/* ------------------------------------------------------------------ */

export type TimelineDraft = {
  key: string
  /** Row id on the server, kept so the reviewer's answers stay attached. */
  id?: string
  type: TimelineEventType
  /** True when the owner only knows the month. */
  monthOnly: boolean
  /** "YYYY-MM-DD", or "YYYY-MM" when monthOnly. Empty until chosen. */
  date: string
  note: string
  /** Key of the record (in the form's records list) that shows this date. */
  recordKey: string
}

/** A record in the form that a date can point at: uploaded, with a file. */
export type TimelineRecordOption = { key: string; label: string; fileId: string }

const OPTIONAL_TYPES = TIMELINE_EVENT_TYPES.filter(
  (type) => !(TIMELINE_ANCHORS as readonly string[]).includes(type),
)

const newKey = () => `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

/** The two empty anchor rows a new case starts with. */
export const anchorDrafts = (): TimelineDraft[] =>
  TIMELINE_ANCHORS.map((type) => ({
    key: `anchor-${type}`,
    type,
    monthOnly: false,
    date: "",
    note: "",
    recordKey: "",
  }))

/**
 * A published case's dates as editable rows. `recordKeyOf` maps a file id
 * to the key of its row in the form's records list.
 */
export function draftsFromEvents(
  events: TimelineEvent[] | undefined,
  recordKeyOf: (fileId: string) => string | undefined,
): TimelineDraft[] {
  const drafts: TimelineDraft[] = (events ?? []).map((event) => ({
    key: `saved-${event.id}`,
    id: event.id,
    type: event.type,
    monthOnly: !rangeOf(event.date)?.exact,
    date: event.date,
    note: event.note ?? "",
    recordKey: (event.fileId && recordKeyOf(event.fileId)) || "",
  }))
  // Older cases: offer the anchors, but empty rows are simply left out.
  for (const anchor of TIMELINE_ANCHORS) {
    if (!drafts.some((draft) => draft.type === anchor)) {
      drafts.push(...anchorDrafts().filter((draft) => draft.type === anchor))
    }
  }
  return drafts
}

const isAnchor = (type: TimelineEventType) =>
  (TIMELINE_ANCHORS as readonly string[]).includes(type)

/**
 * Older cases may stay without dates. Once any date is filled in, the
 * timeline needs its anchors like any other.
 */
const needsAnchors = (drafts: TimelineDraft[], required: boolean) =>
  required || drafts.some((draft) => draft.date)

/** Rows that will be sent: an older case with no dates sends none. */
function rowsToSend(drafts: TimelineDraft[], required: boolean) {
  return needsAnchors(drafts, required) ? drafts : []
}

/** What the publish/edit actions receive. */
export function timelinePayload(
  drafts: TimelineDraft[],
  records: TimelineRecordOption[],
  required: boolean,
) {
  return rowsToSend(drafts, required).map((draft) => ({
    id: draft.id,
    type: draft.type,
    date: draft.date,
    note: draft.note.trim() || undefined,
    fileId: records.find((record) => record.key === draft.recordKey)?.fileId,
  }))
}

/** Same shape as the server stores, to tell whether an edit changed dates. */
export const timelineDraftsKey = (
  rows: { type: string; date: string; note?: string; fileId?: string }[],
) =>
  JSON.stringify(
    rows.map((row) => [row.type, row.date, row.note?.trim() || null, row.fileId ?? null]),
  )

/**
 * The same rules the server applies, run in the browser so the owner sees
 * problems next to the row. Returns row key -> message, plus "list" for
 * problems with the timeline as a whole.
 */
export function validateTimelineDrafts(
  drafts: TimelineDraft[],
  records: TimelineRecordOption[],
  required: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {}
  required = needsAnchors(drafts, required)
  const sent = rowsToSend(drafts, required)
  sent.forEach((draft) => {
    if (!draft.date) {
      errors[draft.key] = isAnchor(draft.type)
        ? "Add a date. The month is enough if you don’t remember the day."
        : "Add a date, or remove this row."
    }
  })
  if (Object.keys(errors).length) return errors
  const problems = timelineProblems(
    timelinePayload(drafts, records, required).map((row) => ({
      ...row,
      file: row.fileId,
    })),
    { requireAnchors: required, fileIds: records.map((record) => record.fileId) },
  )
  for (const [path, message] of Object.entries(problems)) {
    const index = Number(path.split(".")[1])
    if (path === "events" || Number.isNaN(index)) errors.list = message
    else if (sent[index]) errors[sent[index].key] = message
  }
  return errors
}

/** Today in the owner's own time zone, for the date pickers' max. */
function localToday() {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function TimelineEditor({
  drafts,
  onChange,
  records,
  errors,
  required,
}: {
  drafts: TimelineDraft[]
  onChange: (drafts: TimelineDraft[]) => void
  records: TimelineRecordOption[]
  errors: Record<string, string>
  /** New cases need both anchors; older cases can leave them empty. */
  required: boolean
}) {
  const today = localToday()
  const patch = (key: string, change: Partial<TimelineDraft>) =>
    onChange(drafts.map((draft) => (draft.key === key ? { ...draft, ...change } : draft)))
  const remove = (key: string) => onChange(drafts.filter((draft) => draft.key !== key))
  const add = () =>
    onChange([
      ...drafts,
      { key: newKey(), type: "contact", monthOnly: false, date: "", note: "", recordKey: "" },
    ])

  return (
    <div className="timeline-editor">
      {errors.list && (
        <p className="timeline-list-error" role="alert">
          {errors.list}
        </p>
      )}
      <ol className="timeline-rows">
        {drafts.map((draft) => {
          const anchor = isAnchor(draft.type)
          const error = errors[draft.key]
          const errorId = `timeline-error-${draft.key}`
          return (
            <li key={draft.key} className={`timeline-row${error ? " has-error" : ""}`}>
              <div className="timeline-row-head">
                {anchor ? (
                  <strong>
                    {TIMELINE_EVENT_LABELS[draft.type].option}
                    {!required && <span className="timeline-optional"> (optional)</span>}
                  </strong>
                ) : (
                  <label className="timeline-type">
                    <span className="sr-only">What happened</span>
                    <select
                      value={draft.type}
                      onChange={(event) =>
                        patch(draft.key, { type: event.target.value as TimelineEventType })
                      }
                    >
                      {OPTIONAL_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {TIMELINE_EVENT_LABELS[type].option}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {!anchor && (
                  <button
                    type="button"
                    className="timeline-remove"
                    aria-label={`Remove ${TIMELINE_EVENT_LABELS[draft.type].option.toLowerCase()} date`}
                    onClick={() => remove(draft.key)}
                  >
                    <X size="var(--icon-size-sm)" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="timeline-row-fields">
                <div className="field timeline-date">
                  <label className="field-label" htmlFor={`timeline-date-${draft.key}`}>
                    {anchor && (
                      <span className="sr-only">{TIMELINE_EVENT_LABELS[draft.type].option}: </span>
                    )}
                    {draft.monthOnly ? "Month" : "Date"}
                  </label>
                  <input
                    id={`timeline-date-${draft.key}`}
                    type={draft.monthOnly ? "month" : "date"}
                    value={draft.date}
                    max={draft.monthOnly ? today.slice(0, 7) : today}
                    min="2000-01-01"
                    // Month inputs fall back to text in some browsers.
                    placeholder={draft.monthOnly ? "YYYY-MM" : undefined}
                    pattern={draft.monthOnly ? "\\d{4}-\\d{2}" : undefined}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? errorId : undefined}
                    onChange={(event) => patch(draft.key, { date: event.target.value })}
                  />
                  <label className="timeline-month-only">
                    <input
                      type="checkbox"
                      checked={draft.monthOnly}
                      onChange={(event) =>
                        patch(draft.key, {
                          monthOnly: event.target.checked,
                          // Keep the month; a day has to be chosen again.
                          date: event.target.checked ? draft.date.slice(0, 7) : "",
                        })
                      }
                    />
                    I only know the month
                  </label>
                </div>
                <label className="field">
                  <span className="field-label">
                    Note <span className="timeline-optional">(optional)</span>
                  </span>
                  <input
                    value={draft.note}
                    maxLength={TIMELINE_NOTE_MAX}
                    placeholder={
                      draft.type === "other"
                        ? "What happened?"
                        : draft.type === "contact"
                          ? "For example: Called twice, left a voicemail"
                          : "One line, in plain words"
                    }
                    onChange={(event) => patch(draft.key, { note: event.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field-label">Record that shows this date</span>
                  <select
                    value={draft.recordKey}
                    onChange={(event) => patch(draft.key, { recordKey: event.target.value })}
                  >
                    <option value="">No record</option>
                    {records.map((record) => (
                      <option key={record.key} value={record.key}>
                        {record.label}
                      </option>
                    ))}
                  </select>
                  <span className="field-hint">
                    {draft.recordKey
                      ? "Readers can open the record to check the date."
                      : "Readers see “Business says”."}
                  </span>
                </label>
              </div>
              {error && (
                <p className="timeline-row-error" id={errorId} role="alert">
                  {error}
                </p>
              )}
            </li>
          )
        })}
      </ol>
      {drafts.length < TIMELINE_MAX_EVENTS && (
        <button type="button" className="soft-button" onClick={add}>
          <Plus size="var(--icon-size-sm)" aria-hidden="true" /> Add another date
        </button>
      )}
      {records.length === 0 && (
        <p className="field-hint">
          Upload records above to link a date to the file that shows it.
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Case page                                                           */
/* ------------------------------------------------------------------ */

type Provenance = {
  tone: "record" | "business" | "system"
  text: string
  href?: string
  check?: TimelineEvent["check"]
  disputedEarlier?: boolean
}

type Entry = {
  key: string
  range: DateRange
  /** Owner dates sort before BothSides' own on the same day. */
  rank: number
  title: string
  when: ReactNode
  monthOnly?: boolean
  note?: string
  provenance: Provenance
}

const DAY = 24 * 60 * 60 * 1000

/** A system timestamp as a whole UTC day, so gaps count calendar days. */
function dayRange(iso: string): DateRange | null {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return null
  const start = Math.floor(time / DAY) * DAY
  return { start, end: start, exact: true }
}

function ownerEntries(events: TimelineEvent[], evidence: EvidenceItem[]): Entry[] {
  return events.flatMap((event) => {
    const range = rangeOf(event.date)
    if (!range) return []
    const record = event.fileId
      ? evidence.find((item) => item.file?.id === event.fileId)
      : undefined
    const provenance: Provenance = record
      ? {
          tone: "record",
          text: `From a record: ${record.label}`,
          href: `#record-${record.id}`,
          check: event.check,
          disputedEarlier: event.disputedEarlier,
        }
      : {
          tone: "business",
          text: "Business says",
          check: event.check,
          disputedEarlier: event.disputedEarlier,
        }
    return [
      {
        key: event.id,
        range,
        rank: TIMELINE_EVENT_TYPES.indexOf(event.type),
        title: TIMELINE_EVENT_LABELS[event.type].title,
        when: formatTimelineDate(event.date),
        monthOnly: !range.exact,
        note: event.note,
        provenance,
      },
    ]
  })
}

function systemEntry(
  key: string,
  iso: string | undefined,
  title: string,
  fallback = "",
): Entry[] {
  const range = iso ? dayRange(iso) : null
  if (!range || !iso) return []
  return [
    {
      key,
      range,
      rank: 100,
      title,
      when: <LocalDateTime iso={iso} fallback={fallback} withTime={false} />,
      provenance: { tone: "system", text: "Recorded by BothSides" },
    },
  ]
}

function ProvenanceChip({ provenance }: { provenance: Provenance }) {
  const status =
    provenance.check === "confirmed"
      ? "confirmed by the reviewer"
      : provenance.check === "disputed"
        ? "disputed by the reviewer"
        : provenance.disputedEarlier
          ? "the reviewer disputed an earlier version of this date"
          : ""
  const tone =
    provenance.check ?? (provenance.disputedEarlier ? "disputed" : provenance.tone)
  return (
    <span className={`date-source date-source-${tone}`}>
      {provenance.href ? <a href={provenance.href}>{provenance.text}</a> : provenance.text}
      {status && <span> · {status}</span>}
    </span>
  )
}

/**
 * Dated events on a case, each showing who vouches for its date, with the
 * time between events drawn as a plain measurement. Gaps are stated without
 * comment: readers decide what they mean.
 */
export function CaseTimeline({
  events,
  evidence,
  publishedAt,
  editedAt = [],
  reviewerRepliedAt,
  legacyText,
  headingId,
}: {
  /** Undefined for cases published before dated timelines. */
  events?: TimelineEvent[]
  evidence: EvidenceItem[]
  publishedAt?: string
  /** ISO times of each edit readers can see in "Earlier versions". */
  editedAt?: string[]
  reviewerRepliedAt?: string
  /** The old free-text timeline, shown on cases without dates. */
  legacyText?: string
  headingId?: string
}) {
  const entries = [
    ...ownerEntries(events ?? [], evidence),
    ...systemEntry("published", publishedAt, "Business published this case on BothSides"),
    ...editedAt.flatMap((iso, index) =>
      systemEntry(`edited-${index}`, iso, "Business edited this case"),
    ),
    ...systemEntry("reviewer", reviewerRepliedAt, "Reviewer’s reply added"),
  ].sort((a, b) => a.range.start - b.range.start || a.rank - b.rank)

  // Older cases kept their timeline as text ("Published May 14"). Show the
  // text only when it says more than the publish date already does.
  const legacy =
    !events?.length && legacyText && !/^Published\b/.test(legacyText.trim())
      ? legacyText
      : ""
  if (!entries.length && !legacy) return null

  return (
    <div className="timeline">
      <span id={headingId}>TIMELINE</span>
      {!events?.length && publishedAt && (
        <p className="timeline-intro">
          This case was published before BothSides asked businesses for dates.
        </p>
      )}
      {legacy && <p className="timeline-legacy">{legacy}</p>}
      {entries.length > 0 && (
        <ol className="timeline-list">
          {entries.map((entry, index) => {
            const previous = entries[index - 1]
            const gap = previous ? gapBetween(previous.range, entry.range) : null
            return (
              <Fragment key={entry.key}>
                {gap && (
                  <li className="timeline-gap">
                    <span>{gap}</span>
                  </li>
                )}
                <li
                  id={`timeline-${entry.key}`}
                  className={`timeline-entry timeline-${entry.provenance.tone}`}
                >
                  <span className="timeline-when">
                    {entry.when}
                    {entry.monthOnly && (
                      <span className="timeline-month-note"> (exact day not given)</span>
                    )}
                  </span>
                  <strong>{entry.title}</strong>
                  {entry.note && <p className="timeline-note">{entry.note}</p>}
                  <ProvenanceChip provenance={entry.provenance} />
                </li>
              </Fragment>
            )
          })}
        </ol>
      )}
    </div>
  )
}
