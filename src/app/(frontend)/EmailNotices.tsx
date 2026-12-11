"use client"

import { useEffect, useState } from "react"
import { LoaderCircle, Mail } from "lucide-react"
import { setReviewerEmails, turnOffReviewerEmailsByLink } from "./actions"

/**
 * Owner setting on the business page: emails about reviewer replies.
 * Saves as soon as it's ticked; reports and moderation are always emailed.
 */
export function EmailNoticeSettings({
  email,
  reviewerEmails,
  onChange,
}: {
  email: string
  reviewerEmails: boolean
  onChange: (on: boolean) => void
}) {
  // Ticks at once; goes back if saving fails.
  const [checked, setChecked] = useState(reviewerEmails)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)

  const toggle = async (on: boolean) => {
    setChecked(on)
    setSaving(true)
    setStatus(null)
    const result = await setReviewerEmails(on).catch(() => null)
    setSaving(false)
    if (result?.ok) {
      onChange(result.reviewerEmails)
      setStatus({ ok: true, text: result.reviewerEmails ? "Turned on." : "Turned off." })
    } else {
      setChecked(!on)
      setStatus({
        ok: false,
        text: result && !result.ok ? result.error : "Couldn’t save. Try again.",
      })
    }
  }

  return (
    <section className="mt-10 grid gap-3" aria-labelledby="email-notices-title">
      <h2 id="email-notices-title" className="flex items-center gap-2 text-lg font-bold">
        <Mail aria-hidden="true" className="size-5 text-muted-foreground" />
        Email notices
      </h2>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Sent to {email}.
      </p>
      <label className="choice confirm">
        <input
          type="checkbox"
          checked={checked}
          aria-busy={saving || undefined}
          onChange={(event) => {
            if (!saving) void toggle(event.target.checked)
          }}
        />
        <span>
          <strong>Email me when the reviewer replies</strong>
          <span>
            Also when they edit their reply or confirm or dispute a record or
            date. At most one email an hour per case for answers and edits.
          </span>
        </span>
      </label>
      <p className="text-sm leading-relaxed text-muted-foreground">
        We always email you if a case is reported, hidden, or has files taken
        down or restored, because that changes what readers see.
      </p>
      <p
        className={`min-h-5 text-sm ${status && !status.ok ? "text-destructive" : "text-muted-foreground"}`}
        aria-live="polite"
      >
        {saving ? (
          <span className="inline-flex items-center gap-1.5">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> Saving…
          </span>
        ) : (
          status?.text
        )}
      </p>
    </section>
  )
}

/** /notices/off: the "turn off" link in a reviewer email. */
export function TurnOffReviewerEmails() {
  const [link, setLink] = useState<{ u: string; t: string } | null>(null)
  const [state, setState] = useState<"idle" | "saving" | "done" | "error">("idle")
  const [error, setError] = useState("")

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const u = params.get("u")
    const t = params.get("t")
    if (u && t) setLink({ u, t })
    else {
      setState("error")
      setError("This link is incomplete. Sign in and change it on your business page.")
    }
  }, [])

  const confirm = async () => {
    if (!link) return
    setState("saving")
    const result = await turnOffReviewerEmails(link)
    if (result.ok) setState("done")
    else {
      setState("error")
      setError(result.error)
    }
  }

  return (
    <main className="form-page">
      <div className="form-shell grid gap-4">
        <h1 className="text-2xl font-bold">
          {state === "done" ? "Reviewer emails are off" : "Stop emails about reviewer replies?"}
        </h1>
        {state === "done" ? (
          <p className="leading-relaxed">
            We won’t email you when the reviewer replies or answers a question
            on your cases. You can turn them back on from your business page.
            We’ll still email you if a case is reported or moderated.
          </p>
        ) : (
          <p className="leading-relaxed">
            You’ll stop getting emails when the reviewer replies, edits their
            reply, or answers a record or date question. Emails about reports
            and moderation decisions still come, because they change what
            readers see.
          </p>
        )}
        <p className="min-h-5 text-sm text-destructive" aria-live="polite">
          {state === "error" ? error : ""}
        </p>
        <div className="flex flex-wrap gap-3">
          {state !== "done" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void confirm()}
              disabled={!link || state === "saving"}
            >
              {state === "saving" && (
                <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
              )}
              Turn off reviewer emails
            </button>
          )}
          <a className="btn btn-secondary" href="/#business-profile">
            Go to your business page
          </a>
        </div>
      </div>
    </main>
  )
}

async function turnOffReviewerEmails(link: { u: string; t: string }) {
  try {
    return await turnOffReviewerEmailsByLink(link.u, link.t)
  } catch {
    return { ok: false as const, error: "Couldn’t save. Try again." }
  }
}
