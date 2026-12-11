"use client"

import { FormEvent, useRef, useState } from "react"
import { ArrowLeft, Check, Flag, LoaderCircle } from "lucide-react"
import type { CaseFile, FieldErrors } from "@/lib/case-types"
import {
  FILE_REASONS,
  REPORTER_ROLES,
  REPORT_DETAILS_MAX,
  REPORT_REASONS,
  type ReportReason,
} from "@/lib/moderation"
import { reportCase } from "./report-actions"
import { ErrorSummary } from "./ErrorSummary"

type ReportFile = { id: string; label: string; name: string }

/** Files readers can open in this case, current and earlier versions. */
function filesOf(item: CaseFile): ReportFile[] {
  const seen = new Map<string, ReportFile>()
  const rows = [
    ...item.evidence,
    ...(item.revisions ?? []).flatMap((revision) => revision.evidence),
  ]
  for (const row of rows) {
    if (row.file && !seen.has(row.file.id)) {
      seen.set(row.file.id, {
        id: row.file.id,
        label: row.label,
        name: row.file.name,
      })
    }
  }
  return [...seen.values()]
}

function ErrorText({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <span className="field-error" id={id}>
      {message}
    </span>
  )
}

/** Form order, so the error summary lists problems top to bottom. */
const REPORT_FIELD_ORDER = [
  "reason",
  "reporterRole",
  "details",
  "reporterEmail",
  "goodFaith",
]

export function ReportForm({ item }: { item: CaseFile }) {
  const files = filesOf(item)
  const caseHref = `/cases/${item.slug}`
  const [reason, setReason] = useState<ReportReason | "">("")
  const [details, setDetails] = useState("")
  const [selectedFiles, setSelectedFiles] = useState<string[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const errorSummaryRef = useRef<HTMLDivElement>(null)
  const [reference, setReference] = useState<string | null>(null)

  const asksForFiles = reason !== "" && FILE_REASONS.includes(reason)

  const toggleFile = (id: string) =>
    setSelectedFiles((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(null)
    setFieldErrors({})
    const result = await reportCase({
      caseId: item.id,
      reason,
      reporterRole: String(form.get("reporterRole") ?? ""),
      details,
      reporterEmail: String(form.get("reporterEmail") ?? ""),
      goodFaith: form.get("goodFaith") === "on",
      files: selectedFiles,
      website: String(form.get("website") ?? ""),
    })
    setPending(false)
    if (result.ok) {
      setReference(result.reference)
      window.scrollTo({ top: 0 })
      return
    }
    setError(result.error)
    setFieldErrors(result.fieldErrors ?? {})
    // Same pattern as the case form: focus the summary at the top, which
    // counts the problems and links to each field.
    requestAnimationFrame(() => {
      errorSummaryRef.current?.scrollIntoView({ block: "start" })
      errorSummaryRef.current?.focus({ preventScroll: true })
    })
  }

  if (reference) {
    return (
      <main className="form-page">
        <div className="form-shell report-shell">
          <section className="report-done" role="status">
            <div className="report-done-icon" aria-hidden="true">
              <Check size="var(--icon-size-lg)" />
            </div>
            <span className="section-kicker">REPORT SENT</span>
            <h1>Thanks. A person will review this case.</h1>
            <p>
              Your reference is <strong>{reference}</strong>. Keep it if you
              want to follow up.
            </p>
            <ul>
              <li>
                Nothing changes on the case until a moderator reviews your
                report.
              </li>
              <li>
                If the case breaks our rules, we hide it or take down the
                files. The business is told what was removed, not who reported
                it.
              </li>
              <li>
                If you left an email, we only use it to reply about this
                report.
              </li>
            </ul>
            <a className="btn btn-secondary" href={caseHref}>
              <ArrowLeft size="var(--icon-size-sm)" aria-hidden="true" /> Back
              to the case
            </a>
          </section>
        </div>
      </main>
    )
  }

  const describedBy = (key: string, hint?: string) =>
    [hint, fieldErrors[key] ? `${key}-error` : null].filter(Boolean).join(" ") ||
    undefined

  return (
    <main className="form-page">
      <div className="form-shell report-shell">
        <a className="back-link" href={caseHref}>
          <ArrowLeft size="var(--icon-size-sm)" aria-hidden="true" /> Back to
          the case
        </a>
        <div className="report-intro">
          <span className="section-kicker">REPORT A CASE</span>
          <h1>What’s wrong with this case?</h1>
          <p>
            Anyone can report a case, signed in or not. A person reviews every
            report. Read the{" "}
            <a className="text-link" href="/takedown">
              takedown policy
            </a>{" "}
            for what we remove and what we don’t.
          </p>
        </div>

        <section className="report-target" aria-label="Case you’re reporting">
          <div>
            <strong>{item.businessName}</strong>
            <span>
              {item.platform} review by {item.reviewer} · Case published {item.date}
            </span>
          </div>
          <span className="report-case-id">
            CASE {(item.slug?.split("-").pop() ?? item.id).toUpperCase()}
          </span>
        </section>

        <form className="report-form" onSubmit={handleSubmit} noValidate>
          <ErrorSummary
            ref={errorSummaryRef}
            formSelector=".report-form"
            fallback={error}
            items={REPORT_FIELD_ORDER.filter((name) => fieldErrors[name]).map(
              (name) => ({ name, message: fieldErrors[name] }),
            )}
          />

          <fieldset
            className="report-question"
            aria-invalid={fieldErrors.reason ? true : undefined}
            aria-describedby={describedBy("reason")}
          >
            <legend>1. What’s the problem?</legend>
            <div className="choice-list">
              {REPORT_REASONS.map((option) => (
                <label className="choice" key={option.value}>
                  <input
                    type="radio"
                    name="reason"
                    value={option.value}
                    checked={reason === option.value}
                    onChange={() => setReason(option.value)}
                  />
                  <span>
                    <strong>{option.label}</strong>
                    <span>{option.hint}</span>
                  </span>
                </label>
              ))}
            </div>
            <ErrorText id="reason-error" message={fieldErrors.reason} />
          </fieldset>

          {files.length > 0 && (
            <fieldset className="report-question">
              <legend>
                2. Which files should come down?{" "}
                <span className="optional">
                  {asksForFiles ? "Pick every file that shows it" : "Optional"}
                </span>
              </legend>
              <p className="question-hint">
                Only files the business shared publicly are listed.
              </p>
              <div className="choice-list">
                {files.map((file) => (
                  <label className="choice" key={file.id}>
                    <input
                      type="checkbox"
                      checked={selectedFiles.includes(file.id)}
                      onChange={() => toggleFile(file.id)}
                    />
                    <span>
                      <strong>{file.label}</strong>
                      <span>{file.name}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          <fieldset
            className="report-question"
            aria-invalid={fieldErrors.reporterRole ? true : undefined}
            aria-describedby={describedBy("reporterRole")}
          >
            <legend>{files.length ? "3" : "2"}. How are you connected to it?</legend>
            <div className="choice-list compact">
              {REPORTER_ROLES.map((option) => (
                <label className="choice" key={option.value}>
                  <input type="radio" name="reporterRole" value={option.value} />
                  <span>
                    <strong>{option.label}</strong>
                  </span>
                </label>
              ))}
            </div>
            <ErrorText id="reporterRole-error" message={fieldErrors.reporterRole} />
          </fieldset>

          <div className="report-question">
            <label className="field">
              <span className="field-label">
                {files.length ? "4" : "3"}. Tell us what’s wrong
              </span>
              <textarea
                name="details"
                rows={5}
                maxLength={REPORT_DETAILS_MAX}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                aria-invalid={fieldErrors.details ? true : undefined}
                aria-describedby={describedBy("details", "details-hint")}
                placeholder={
                  asksForFiles
                    ? "For example: the second invoice shows my full card number and home address."
                    : "Say what’s wrong and, if a claim is false, how you know."
                }
              />
              <span className="field-hint" id="details-hint">
                Don’t include private details here that aren’t already in the
                case. {details.length}/{REPORT_DETAILS_MAX}
              </span>
              <ErrorText id="details-error" message={fieldErrors.details} />
            </label>
          </div>

          <div className="report-question">
            <label className="field">
              <span className="field-label">
                Email <span className="optional">Optional</span>
              </span>
              <input
                name="reporterEmail"
                type="email"
                autoComplete="email"
                aria-invalid={fieldErrors.reporterEmail ? true : undefined}
                aria-describedby={describedBy("reporterEmail", "email-hint")}
              />
              <span className="field-hint" id="email-hint">
                Only to reply about this report. The business never sees it.
              </span>
              <ErrorText id="reporterEmail-error" message={fieldErrors.reporterEmail} />
            </label>
          </div>

          {/* Honeypot: hidden from people and screen readers. */}
          <div className="visually-hidden" aria-hidden="true">
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          <label className="choice confirm">
            <input
              type="checkbox"
              name="goodFaith"
              aria-invalid={fieldErrors.goodFaith ? true : undefined}
              aria-describedby={describedBy("goodFaith")}
            />
            <span>
              <strong>
                What I’ve said is accurate, and I’m reporting in good faith.
              </strong>
              <span>
                False reports to get a fair case removed break our{" "}
                <a className="text-link" href="/terms">
                  terms
                </a>
                .
              </span>
            </span>
          </label>
          <ErrorText id="goodFaith-error" message={fieldErrors.goodFaith} />

          <div className="form-footer">
            <span className="field-hint">
              Nothing changes on the case until a moderator reviews it.
            </span>
            <button className="btn btn-primary" type="submit" disabled={pending}>
              {pending ? (
                <LoaderCircle className="spin" size="var(--icon-size-sm)" aria-hidden="true" />
              ) : (
                <Flag size="var(--icon-size-sm)" aria-hidden="true" />
              )}
              {pending ? "Sending…" : "Send report"}
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}

/** /report: find the case from its link, then go to its report form. */
export function FindCaseToReport() {
  const [value, setValue] = useState("")
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const input = value.trim()
    const match = input.match(/cases\/([a-z0-9-]+)/i)
    const slug = match ? match[1] : /^[a-z0-9-]+-[a-f0-9]{8}$/i.test(input) ? input : null
    if (!slug) {
      setError("Paste the full case link, like bothsides.business/cases/…")
      return
    }
    window.location.href = `/cases/${slug.toLowerCase()}/report`
  }

  return (
    <main className="form-page">
      <div className="form-shell report-shell">
        <div className="report-intro">
          <span className="section-kicker">REPORT A CASE</span>
          <h1>Which case are you reporting?</h1>
          <p>
            Paste the case link. It’s usually in the business’s reply to the
            review, and starts with bothsides.business/cases/. You can also use
            the Report button at the bottom of any case.
          </p>
        </div>
        <form className="report-form" onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span className="field-label">Case link</span>
            <input
              name="caseLink"
              type="url"
              inputMode="url"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="https://bothsides.business/cases/…"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "case-link-error" : undefined}
            />
            <ErrorText id="case-link-error" message={error ?? undefined} />
          </label>
          <div className="form-footer">
            <span className="field-hint">
              Can’t find the link? Open the case from the home page and use
              its Report button.
            </span>
            <button className="btn btn-primary" type="submit">
              Continue
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}
