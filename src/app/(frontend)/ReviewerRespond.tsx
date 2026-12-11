'use client'

import { EmailCodeSignIn, SignInDivider } from "./EmailCodeSignIn"
import { GoogleMark } from "./GoogleMark"
import { FormEvent, useEffect, useState } from "react"
import {
  ArrowLeft,
  Check,
  Clipboard,
  ExternalLink,
  LoaderCircle,
  Lock,
} from "lucide-react"
import type {
  CaseFile,
  DateToCheck,
  OwnReviewerReply,
  RecordToCheck,
  ReviewerState,
} from "@/lib/case-types"
import {
  REVIEWER_RESPONSE_MAX,
  REVIEWER_RESPONSE_MIN,
  claimLine,
  editReviewSteps,
} from "@/lib/reviewer-rules"
import { TIMELINE_EVENT_LABELS, formatTimelineDate } from "@/lib/timeline-rules"
import {
  checkDate,
  checkRecord,
  getDatesToCheck,
  getRecordsToCheck,
  getReviewerState,
  markClaimCodeAdded,
  saveReviewerReply,
  withdrawReviewerReply,
} from "./reviewer-actions"

type CaseSummary = Pick<
  CaseFile,
  "businessName" | "reviewer" | "rating" | "review" | "platform" | "reviewUrl" | "date"
> & { slug: string }

const AUTH_ERRORS: Record<string, string> = {
  not_configured: "Google sign-in isn’t switched on yet.",
  cancelled: "Sign-in was cancelled. Try again whenever you’re ready.",
  expired: "That sign-in link expired. Start again below.",
  unverified: "Google hasn’t verified that email address.",
  failed: "We couldn’t finish signing you in. Try again.",
}

const card =
  "rounded-[var(--radius-card)] border border-border bg-card p-6 sm:p-8"

const STEPS = [
  "Write your side",
  "Prove it’s your review",
  "We check, then publish",
] as const

/**
 * Where the reviewer is. A status indicator, not navigation: numbered
 * circles joined by a line, with no filled pill that looks tappable.
 * `current` 0 previews the steps before sign-in; 4 means all done.
 */
function Steps({ current }: { current: 0 | 1 | 2 | 3 | 4 }) {
  return (
    <ol className="reply-steps" aria-label="Steps">
      {STEPS.map((label, index) => {
        const step = index + 1
        const done = step < current
        const active = step === current
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            data-state={done ? "done" : active ? "active" : "todo"}
          >
            <span className="reply-step-marker" aria-hidden="true">
              {done ? <Check className="size-4" /> : step}
            </span>
            <span className="reply-step-label">
              <span className="sr-only">Step {step}: </span>
              {label}
              {done && <span className="sr-only"> (done)</span>}
              {active && <span className="sr-only"> (current step)</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * What replying costs, said before anyone signs in: editing their public
 * review and a wait of up to two working days. A cost revealed after sign-in
 * reads as a bait-and-switch.
 */
function WhatReplyingInvolves({ platform }: { platform: CaseSummary["platform"] }) {
  const where = platform === "Other" ? "the site where you posted it" : platform
  return (
    <section aria-labelledby="reply-cost-title" className="reply-cost">
      <h2 id="reply-cost-title" className="text-xl font-bold">
        What replying involves
      </h2>
      <ol className="reply-cost-list">
        <li>
          <strong>Write your side.</strong> A few sentences about what
          happened. Nothing is public yet.
        </li>
        <li>
          <strong>Edit your review on {where}.</strong> You’ll add a short
          line with a code to the end of it. Only the person who posted a
          review can edit it, so this proves it’s you. You can take the line
          out once your reply is public.
        </li>
        <li>
          <strong>Wait for our check.</strong> We look for the line, usually
          within two working days. Your reply goes public after that.
        </li>
      </ol>
    </section>
  )
}

function ReplyForm({
  slug,
  reply,
  onSaved,
  onSignIn,
}: {
  slug: string
  reply: OwnReviewerReply | null
  onSaved: (reply: OwnReviewerReply) => void
  onSignIn: () => void
}) {
  const [text, setText] = useState(reply?.response ?? "")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const length = text.trim().length
  const isPublic = reply?.status === "published"

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setSaved(false)
    const result = await saveReviewerReply(slug, { response: text })
    setSaving(false)
    if (!result.ok) {
      if (result.code === "signin") return onSignIn()
      setError(result.fieldErrors?.response ?? result.error)
      return
    }
    setSaved(true)
    onSaved(result.reply)
  }

  return (
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <label className="field">
        <span className="field-label">Your side of what happened</span>
        <textarea
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setSaved(false)
          }}
          rows={8}
          maxLength={REVIEWER_RESPONSE_MAX}
          aria-invalid={Boolean(error)}
          aria-describedby="reply-hint reply-count"
          className="rounded-[var(--radius-card)] border border-border bg-input-background p-3 leading-relaxed"
        />
        <span id="reply-hint" className="field-hint">
          This will be public, next to the business’s case. Stick to what
          happened. Don’t include phone numbers, addresses, or other private
          details, yours or anyone else’s.
        </span>
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span
          id="reply-count"
          className={`text-xs ${length > 0 && length < REVIEWER_RESPONSE_MIN ? "text-destructive" : "text-muted-foreground"}`}
        >
          {length.toLocaleString("en-US")} / {REVIEWER_RESPONSE_MAX.toLocaleString("en-US")}
          {length > 0 && length < REVIEWER_RESPONSE_MIN &&
            ` · at least ${REVIEWER_RESPONSE_MIN}`}
        </span>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
          {reply ? "Save changes" : "Continue"}
        </button>
      </div>
      {isPublic && (
        <p className="text-xs text-muted-foreground">
          Your reply is public. If you change it, readers can still see the
          earlier wording, just like edits the business makes to its case.
        </p>
      )}
      <p aria-live="polite" className="text-sm">
        {error && <span className="text-destructive">{error}</span>}
        {saved && !error && <span className="text-success-foreground">Saved.</span>}
      </p>
    </form>
  )
}

function ClaimCode({
  item,
  reply,
  onUpdated,
  onSignIn,
}: {
  item: CaseSummary
  reply: OwnReviewerReply
  onUpdated: (reply: OwnReviewerReply) => void
  onSignIn: () => void
}) {
  const line = claimLine(reply.claimCode)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(line)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setError("Couldn’t copy. Select the line and copy it yourself.")
    }
  }

  const confirm = async () => {
    setBusy(true)
    setError(null)
    const result = await markClaimCodeAdded(item.slug)
    setBusy(false)
    if (!result.ok) {
      if (result.code === "signin") return onSignIn()
      return setError(result.error)
    }
    onUpdated(result.reply)
  }

  return (
    <div className="grid gap-4">
      <p className="leading-relaxed text-muted-foreground">
        Anyone can say they wrote a review. To show it’s really you, add this
        line to your {item.platform} review. Only the person who posted a
        review can edit it, so the business can’t fake this step.
      </p>
      <ol className="grid list-decimal gap-1 pl-5 text-sm">
        {editReviewSteps[item.platform].map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] bg-surface-subtle p-4">
        <code className="font-mono text-lg font-bold tracking-wide" aria-label={`Claim line: ${line}`}>
          {line}
        </code>
        <button type="button" className="btn btn-secondary btn-small" onClick={copy}>
          {copied ? <Check aria-hidden="true" className="size-4" /> : <Clipboard aria-hidden="true" className="size-4" />}
          {copied ? "Copied" : "Copy"}
        </button>
        <span aria-live="polite" className="sr-only">
          {copied ? "Copied to clipboard" : ""}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        You can delete the line from your review once your reply is public.
        Usually that’s within two working days.
      </p>
      <div className="flex flex-wrap gap-3">
        {item.reviewUrl && (
          <a className="btn btn-secondary" href={item.reviewUrl} target="_blank" rel="noreferrer">
            Open your review <ExternalLink aria-hidden="true" className="size-4" />
          </a>
        )}
        <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
          {busy && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
          I’ve added the line
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/**
 * After BothSides has confirmed the reviewer, they can say whether they
 * really signed each record the business labeled customer-signed. Their
 * answer shows on the case page next to the record.
 */
function RecordChecks({ slug }: { slug: string }) {
  const [records, setRecords] = useState<RecordToCheck[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void getRecordsToCheck(slug).then((result) =>
      setRecords(result.ok ? result.records : []),
    )
  }, [slug])
  if (!records?.length) return null
  const answer = async (fileId: string, value: "confirmed" | "disputed") => {
    setBusy(fileId)
    setError(null)
    const result = await checkRecord(slug, fileId, value)
    setBusy(null)
    if (!result.ok) return setError(result.error)
    setRecords((current) =>
      (current ?? []).map((record) =>
        record.fileId === fileId ? { ...record, answer: value } : record,
      ),
    )
  }
  return (
    <section className="grid gap-4 border-t border-border pt-6" aria-labelledby="record-checks-title">
      <div className="grid gap-1">
        <h3 id="record-checks-title" className="text-base font-bold">
          Did you sign these?
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          The business says you signed {records.length === 1 ? "this record" : "these records"}.
          Readers see them as “unconfirmed” until you answer. Your answer
          shows next to each record on the case.
        </p>
      </div>
      <ul className="grid gap-3">
        {records.map((record) => (
          <li
            key={record.fileId}
            className="grid gap-3 rounded-[var(--radius-card)] border border-border p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{record.label}</strong>
              <a
                className="text-link text-sm"
                href={record.url}
                target="_blank"
                rel="noreferrer"
              >
                Open the {record.kind.toLowerCase()}
                <ExternalLink aria-hidden="true" className="size-4" />
              </a>
            </div>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label={`Did you sign ${record.label}?`}
            >
              <button
                type="button"
                className={`btn btn-small ${record.answer === "confirmed" ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={record.answer === "confirmed"}
                disabled={busy === record.fileId}
                onClick={() => answer(record.fileId, "confirmed")}
              >
                Yes, I signed this
              </button>
              <button
                type="button"
                className={`btn btn-small ${record.answer === "disputed" ? "btn-primary" : "btn-secondary"}`}
                aria-pressed={record.answer === "disputed"}
                disabled={busy === record.fileId}
                onClick={() => answer(record.fileId, "disputed")}
              >
                No, I didn’t sign this
              </button>
            </div>
            <span className="text-sm text-muted-foreground" aria-live="polite">
              {record.answer === "confirmed"
                ? "Readers see: confirmed by the reviewer."
                : record.answer === "disputed"
                  ? "Readers see: the reviewer says they didn’t sign this."
                  : "Not answered. Readers see: unconfirmed."}
            </span>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  )
}

/**
 * The verified reviewer says whether each date the business put on the
 * timeline is right. A "no" shows as disputed next to the date; the business
 * changing the date afterwards clears it, because the answer was about the
 * old date.
 */
function DateChecks({ slug }: { slug: string }) {
  const [dates, setDates] = useState<DateToCheck[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    void getDatesToCheck(slug).then((result) =>
      setDates(result.ok ? result.dates : []),
    )
  }, [slug])
  if (!dates?.length) return null
  const answer = async (eventId: string, value: "confirmed" | "disputed") => {
    setBusy(eventId)
    setError(null)
    const result = await checkDate(slug, eventId, value)
    setBusy(null)
    if (!result.ok) return setError(result.error)
    setDates((current) =>
      (current ?? []).map((date) =>
        date.eventId === eventId ? { ...date, answer: value } : date,
      ),
    )
  }
  return (
    <section className="grid gap-4 border-t border-border pt-6" aria-labelledby="date-checks-title">
      <div className="grid gap-1">
        <h3 id="date-checks-title" className="text-base font-bold">
          Are these dates right?
        </h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          These are the dates the business put on the case timeline. Readers
          see your answer next to each date. Skip any you don’t remember.
        </p>
      </div>
      <ul className="grid gap-3">
        {dates.map((date) => {
          const label = TIMELINE_EVENT_LABELS[date.type].title
          const when = formatTimelineDate(date.date)
          return (
            <li
              key={date.eventId}
              className="grid gap-3 rounded-[var(--radius-card)] border border-border p-4"
            >
              <div className="grid gap-0.5">
                <strong>
                  {label}: {when}
                </strong>
                {date.note && (
                  <span className="text-sm text-muted-foreground">
                    The business wrote: “{date.note}”
                  </span>
                )}
              </div>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={`Is “${label}, ${when}” right?`}
              >
                <button
                  type="button"
                  className={`btn btn-small ${date.answer === "confirmed" ? "btn-primary" : "btn-secondary"}`}
                  aria-pressed={date.answer === "confirmed"}
                  disabled={busy === date.eventId}
                  onClick={() => answer(date.eventId, "confirmed")}
                >
                  Yes, that’s right
                </button>
                <button
                  type="button"
                  className={`btn btn-small ${date.answer === "disputed" ? "btn-primary" : "btn-secondary"}`}
                  aria-pressed={date.answer === "disputed"}
                  disabled={busy === date.eventId}
                  onClick={() => answer(date.eventId, "disputed")}
                >
                  No, that’s wrong
                </button>
              </div>
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {date.answer === "confirmed"
                  ? "Readers see: confirmed by the reviewer."
                  : date.answer === "disputed"
                    ? "Readers see: disputed by the reviewer."
                    : date.disputedEarlier
                      ? "The business changed this date after you disputed it. Readers see that you disputed an earlier version. Answer again for the new date."
                      : "Not answered. Readers see only where the date came from."}
              </span>
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </section>
  )
}

function Withdraw({ slug, onDone }: { slug: string; onDone: () => void }) {
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!asking) {
    return (
      <button type="button" className="btn btn-ghost btn-small self-start" onClick={() => setAsking(true)}>
        Remove my reply
      </button>
    )
  }
  return (
    <div className="grid gap-2 rounded-[var(--radius-card)] bg-surface-subtle p-4" role="group" aria-label="Confirm removal">
      <p className="text-sm">
        Remove your reply? The case will say you haven’t replied, and you’d
        need a new code to reply again.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary btn-small"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            const result = await withdrawReviewerReply(slug)
            setBusy(false)
            if (!result.ok) return setError(result.error)
            onDone()
          }}
        >
          Yes, remove it
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={() => setAsking(false)}>
          Keep it
        </button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}

/** /cases/[slug]/respond: the reviewer adds their side to a case. */
export function ReviewerRespond({ item }: { item: CaseSummary }) {
  const [state, setState] = useState<ReviewerState | null>(null)
  const [authError, setAuthError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const signInHref = `/api/users/oauth/google?next=${encodeURIComponent(`respond:${item.slug}`)}`

  const load = async () => {
    try {
      setState(await getReviewerState(item.slug))
    } catch {
      setState({ signedIn: false })
    }
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get("auth_error")
    if (code) {
      setAuthError(AUTH_ERRORS[code] ?? AUTH_ERRORS.failed)
      window.history.replaceState(null, "", window.location.pathname)
    }
    void load()
  }, [])

  const setReply = (reply: OwnReviewerReply | null) =>
    setState((current) =>
      current?.signedIn && !current.isOwner
        ? { ...current, reply, answeredByOther: false }
        : current,
    )
  const signInAgain = () => setState({ signedIn: false })

  const caseLink = `/cases/${item.slug}`
  let body: React.ReactNode
  if (!state) {
    // The cost is in the first HTML, before we know who's signed in.
    body = (
      <div className="grid gap-6">
        <WhatReplyingInvolves platform={item.platform} />
        <p className="flex items-center gap-2 border-t border-border pt-6 text-muted-foreground" role="status">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Loading…
        </p>
      </div>
    )
  } else if (!state.signedIn) {
    body = (
      <div className="grid gap-6">
        {authError && (
          <p role="alert" className="rounded-[var(--radius-card)] bg-review-soft p-3 text-sm">
            {authError}
          </p>
        )}
        <WhatReplyingInvolves platform={item.platform} />
        <div className="grid gap-4 border-t border-border pt-6">
        <h2 className="text-xl font-bold">Sign in to start</h2>
        <p className="leading-relaxed text-muted-foreground">
          Signing in lets you come back to edit or remove your reply. Readers
          see your reply under the name on your review, not your account name
          or email.
        </p>
        <div className="grid max-w-md justify-items-start">
          <a className="btn btn-google btn-large" href={signInHref}>
            <GoogleMark /> Continue with Google
          </a>
          <SignInDivider />
          <EmailCodeSignIn next={`respond:${item.slug}`} />
        </div>
        </div>
      </div>
    )
  } else if (state.isOwner) {
    body = (
      <div className="grid gap-3">
        <h2 className="text-xl font-bold">You published this case</h2>
        <p className="leading-relaxed text-muted-foreground">
          This page is for the person who wrote the review. If you want them
          to reply, your public reply under the review links to the case, and
          the case invites them to add their side.
        </p>
        <a className="text-link" href={caseLink}>
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to the case
        </a>
      </div>
    )
  } else if (state.answeredByOther) {
    body = (
      <div className="grid gap-3">
        <h2 className="text-xl font-bold">The reviewer has already replied</h2>
        <p className="leading-relaxed text-muted-foreground">
          A reply confirmed as coming from the reviewer is already on this
          case. If you wrote this review and that reply isn’t yours, contact
          us so we can look into it.
        </p>
        <a className="text-link" href={caseLink}>
          <ArrowLeft aria-hidden="true" className="size-4" /> Read it on the case
        </a>
      </div>
    )
  } else {
    const reply = state.reply
    const step: 1 | 2 | 3 | 4 = !reply
      ? 1
      : reply.status === "published"
        ? 4
        : !reply.codeAdded || reply.status === "declined"
          ? 2
          : 3
    body = (
      <div className="grid gap-6">
        <Steps current={step} />
        {reply?.status === "declined" && (
          <div role="alert" className="rounded-[var(--radius-card)] bg-review-soft p-4 text-sm">
            <strong className="block">We couldn’t confirm this is your review.</strong>
            {reply.declineReason ?? "We didn’t find the line in the review."} Check
            the line is in your review exactly as shown, then tell us again.
          </div>
        )}
        {!reply && (
          <ReplyForm slug={item.slug} reply={null} onSaved={setReply} onSignIn={signInAgain} />
        )}
        {reply && step === 2 && (
          <ClaimCode item={item} reply={reply} onUpdated={setReply} onSignIn={signInAgain} />
        )}
        {reply && step === 3 && (
          <div role="status" className="grid gap-1 rounded-[var(--radius-card)] bg-surface-subtle p-4">
            <strong>We’re checking your review</strong>
            <span className="text-sm text-muted-foreground">
              We’ll look for <code className="font-mono">{claimLine(reply.claimCode)}</code> in
              your {item.platform} review, usually within two working days. Until
              then your reply isn’t public. Come back to this page to see where it is.
            </span>
          </div>
        )}
        {reply?.status === "published" && (
          <div role="status" className="grid gap-1 rounded-[var(--radius-card)] bg-success-soft p-4 text-success-foreground">
            <strong>Your reply is public</strong>
            <span className="text-sm">
              It shows under your review on the case. You can remove the code
              line from your {item.platform} review now.{" "}
              <a className="font-bold underline" href={caseLink}>See it on the case</a>
            </span>
          </div>
        )}
        {reply?.status === "published" && <RecordChecks slug={item.slug} />}
        {reply?.status === "published" && <DateChecks slug={item.slug} />}
        {reply && (
          <div className="grid gap-3 border-t border-border pt-6">
            {editing ? (
              <ReplyForm
                slug={item.slug}
                reply={reply}
                onSaved={(saved) => {
                  setReply(saved)
                  setEditing(false)
                }}
                onSignIn={signInAgain}
              />
            ) : (
              <>
                <h3 className="text-sm font-bold">Your reply</h3>
                <p className="whitespace-pre-line leading-relaxed">{reply.response}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => setEditing(true)}>
                    Edit reply
                  </button>
                  <Withdraw slug={item.slug} onDone={() => setReply(null)} />
                </div>
              </>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <main className="detail-page">
      <div className="detail-shell max-w-3xl">
        <a className="back-link" href={caseLink}>
          <ArrowLeft aria-hidden="true" className="size-4" /> Back to the case
        </a>
        <header className="mt-6">
          <span className="text-xs font-bold tracking-wide text-muted-foreground">
            Reply as the reviewer
          </span>
          <h1 className="mt-2 text-3xl font-bold">
            Add your side to {item.businessName}’s case
          </h1>
        </header>
        <figure className="mt-6 rounded-[var(--radius-card)] bg-surface-subtle p-5">
          <blockquote className="leading-relaxed">“{item.review}”</blockquote>
          <figcaption className="mt-2 text-sm text-muted-foreground">
            {item.rating}★ review by {item.reviewer} on {item.platform}
          </figcaption>
        </figure>
        <section className={`${card} mt-6`}>{body}</section>
        <p className="mt-4 flex items-start gap-2 text-xs text-muted-foreground">
          <Lock aria-hidden="true" className="mt-px size-4 flex-none" />
          Your account name and email stay private. Only BothSides admins see
          them, and only to check replies.
        </p>
      </div>
    </main>
  )
}
