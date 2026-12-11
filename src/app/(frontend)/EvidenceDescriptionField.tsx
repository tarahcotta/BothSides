"use client"

// The "Describe what this file shows" field on an evidence record, with an
// optional AI draft. The draft is shown beside the field, never typed into
// it: the owner reads it and chooses "Use this", and the field keeps saying
// it's an unedited AI draft until they change a word.
//
// Required for every uploaded file: the description is the file's only text
// alternative on the case page. The server enforces the same rule.

import { useEffect, useRef, useState } from "react"
import { LoaderCircle, Sparkles } from "lucide-react"
import { EVIDENCE_DESCRIPTION_MAX } from "@/lib/evidence-rules"
import { trackEvent } from "@/lib/analytics"
import { suggestEvidenceDescription } from "./describe-actions"

type Suggest =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "ready"; text: string }
  | { state: "error"; message: string }

export function EvidenceDescriptionField({
  itemKey,
  value,
  onChange,
  fileId,
  required = false,
}: {
  itemKey: string
  value: string
  onChange: (value: string) => void
  /** Set when an AI draft can be asked for: the file is uploaded and suggestions are on. */
  fileId?: string
  /** The file will be published, so it can't go out without a description. */
  required?: boolean
}) {
  const [suggest, setSuggest] = useState<Suggest>({ state: "idle" })
  // The draft the owner accepted, to tell whether they've edited it since.
  const [accepted, setAccepted] = useState<string | null>(null)
  // Hidden for the rest of the visit once the server says it's switched off.
  const [unavailable, setUnavailable] = useState(false)
  // Shown once the browser blocks a submit on this field, until it's filled.
  const [blocked, setBlocked] = useState(false)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const ids = {
    field: `evidence-desc-${itemKey}`,
    hint: `evidence-desc-hint-${itemKey}`,
    error: `evidence-desc-error-${itemKey}`,
    ai: `evidence-desc-ai-${itemKey}`,
  }
  const canSuggest = Boolean(fileId) && !unavailable
  const unedited = accepted !== null && value === accepted
  const empty = !value.trim()
  const showError = required && blocked && empty

  // `required` alone lets a few spaces through; the server would reject them.
  useEffect(() => {
    fieldRef.current?.setCustomValidity(
      required && empty ? "Describe what this file shows." : "",
    )
  }, [required, empty])

  const ask = async () => {
    if (!fileId) return
    setSuggest({ state: "loading" })
    const result = await suggestEvidenceDescription(fileId).catch(() => null)
    trackEvent("Description suggested", { result: result?.ok ? "ready" : "failed" })
    if (result?.ok) {
      setSuggest({ state: "ready", text: result.suggestion })
      return
    }
    if (result && result.unavailable) setUnavailable(true)
    setSuggest({
      state: "error",
      message: result?.error ?? "Couldn’t get a suggestion. Try again, or write it yourself.",
    })
  }

  const use = (text: string) => {
    trackEvent("Description suggestion used", { replaced: Boolean(value.trim()) })
    onChange(text)
    setAccepted(text)
    setSuggest({ state: "idle" })
    fieldRef.current?.focus()
  }

  const hint = unedited
    ? "AI draft, not edited yet. Check every detail against the file: you’re publishing it under your name. "
    : !empty
      ? "Shown next to the file for people who use screen readers or can’t open it. "
      : canSuggest
        ? "Write what the file shows, or get an AI draft to check first. Readers who use screen readers hear this instead of seeing the file. "
        : "Write what the file shows. Readers who use screen readers hear this instead of seeing the file. "

  return (
    <div className="evidence-description">
      <div className="evidence-description-head">
        <label htmlFor={ids.field}>
          Describe what this file shows{" "}
          <span>(required)</span>
        </label>
        {canSuggest && (
          <button
            type="button"
            className="suggest-button"
            data-prominent={empty && suggest.state === "idle" ? true : undefined}
            onClick={() => void ask()}
            disabled={suggest.state === "loading"}
            aria-describedby={ids.ai}
          >
            {suggest.state === "loading" ? (
              <>
                <LoaderCircle className="spin" aria-hidden="true" /> Reading the file…
              </>
            ) : (
              <>
                <Sparkles aria-hidden="true" />
                {suggest.state === "ready" ? "Suggest another" : "Suggest a description"}
              </>
            )}
          </button>
        )}
      </div>
      <textarea
        ref={fieldRef}
        id={ids.field}
        rows={2}
        maxLength={EVIDENCE_DESCRIPTION_MAX}
        value={value}
        required={required}
        aria-invalid={showError || undefined}
        aria-describedby={showError ? `${ids.error} ${ids.hint}` : ids.hint}
        placeholder="Example: Invoice #1042 from May 2. Shows $240 paid in full by card."
        onChange={(e) => onChange(e.target.value)}
        onInvalid={() => setBlocked(true)}
        data-ai-draft={unedited || undefined}
      />
      <div aria-live="polite">
        {suggest.state === "ready" && (
          <div className="ai-suggestion">
            <p className="ai-suggestion-label">
              <Sparkles aria-hidden="true" /> AI suggestion · not added yet
            </p>
            <p className="ai-suggestion-text">{suggest.text}</p>
            <p className="ai-suggestion-warning">
              Check it against the file. AI can misread dates, amounts and what a photo shows.
            </p>
            <div className="ai-suggestion-actions">
              <button type="button" className="btn btn-secondary btn-small" onClick={() => use(suggest.text)}>
                {value.trim() ? "Replace my text" : "Use this"}
              </button>
              <button type="button" className="btn btn-ghost btn-small" onClick={() => setSuggest({ state: "idle" })}>
                Dismiss
              </button>
            </div>
          </div>
        )}
        {suggest.state === "error" && <p className="ai-suggestion-error">{suggest.message}</p>}
      </div>
      {showError && (
        <p id={ids.error} className="field-error">
          This file needs a description.
        </p>
      )}
      <p id={ids.hint} className={unedited ? "is-ai-draft" : undefined}>
        {hint}
        Don’t repeat anything you blacked out.
      </p>
      {canSuggest && (
        <p id={ids.ai} className="ai-disclosure">
          Suggestions send the blacked-out copy of this file to an AI service. It isn’t kept or used for training.
        </p>
      )}
    </div>
  )
}
