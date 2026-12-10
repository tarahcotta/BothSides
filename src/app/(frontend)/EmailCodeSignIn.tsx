"use client"

import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import { LoaderCircle, Mail } from "lucide-react"

/**
 * Sign in or sign up with a one-time code sent by email
 * (endpoints in src/lib/email-code.ts). Two steps on one card: email, then
 * code. Same copy for new and returning people, so it never tells anyone
 * whether an address already has an account.
 */

const RESEND_SECONDS = 30
const REQUEST_URL = "/api/users/email-code"
const VERIFY_URL = "/api/users/email-code/verify"

type ApiResult =
  | { ok: true; redirect?: string }
  | { ok: false; error: string; code?: string; retryAfter?: number }

async function post(url: string, body: object): Promise<ApiResult> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    })
    return (await response.json()) as ApiResult
  } catch {
    return { ok: false, error: "Couldn't reach BothSides. Check your connection and try again." }
  }
}

export function EmailCodeSignIn({ next = "" }: { next?: string }) {
  const [step, setStep] = useState<"email" | "code">("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  const emailInput = useRef<HTMLInputElement>(null)
  const lastTried = useRef("")
  // Labels point at inputs by id (not by wrapping), so the hint text isn't
  // read out as part of the field's name.
  const id = useId()

  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  useEffect(() => {
    if (step === "code") codeInput.current?.focus()
  }, [step])

  const sendCode = async (event?: FormEvent) => {
    event?.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    const result = await post(REQUEST_URL, { email })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      if (result.retryAfter) setWait(Math.min(result.retryAfter, 900))
      // A cooldown on the email step still means a code is on its way.
      if (step === "email" && result.code === "rate_limited" && result.retryAfter && result.retryAfter <= RESEND_SECONDS) {
        setStep("code")
      }
      return
    }
    setCode("")
    lastTried.current = ""
    setWait(RESEND_SECONDS)
    setStep("code")
    codeInput.current?.focus()
  }

  const verify = async (value: string) => {
    if (busy) return
    lastTried.current = value
    setBusy(true)
    setError(null)
    const result = await post(VERIFY_URL, { email, code: value, next })
    if (result.ok) {
      const target = result.redirect ?? "/#business-profile"
      if (target.startsWith("/#") && window.location.pathname === "/") {
        // A hash-only change doesn't reload, and the app reads the session
        // on load.
        window.location.hash = target.slice(1)
        window.location.reload()
      } else {
        window.location.assign(target)
      }
      return
    }
    setBusy(false)
    setError(result.error)
    if (result.code === "expired") setCode("")
    codeInput.current?.focus()
  }

  // Back to the email step with the address kept, so a typo is a one-
  // character fix. No account exists for the mistyped address: accounts are
  // only created when a code is verified.
  const changeEmail = () => {
    setStep("email")
    setError(null)
    setCode("")
    window.setTimeout(() => emailInput.current?.focus())
  }

  const onCodeChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 6)
    setCode(digits)
    if (error) setError(null)
    // Submit as soon as all six digits are in (typed, pasted or autofilled),
    // but not again for the same wrong code.
    if (digits.length === 6 && digits !== lastTried.current) void verify(digits)
  }

  if (step === "email") {
    return (
      <form className="email-code" onSubmit={sendCode} noValidate={false}>
        <div className="field">
          <label className="field-label" htmlFor={`${id}-email`}>
            Email address
          </label>
          <input
            id={`${id}-email`}
            ref={emailInput}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={`${id}-email-hint`}
            aria-invalid={error ? true : undefined}
          />
          <span id={`${id}-email-hint`} className="field-hint">
            We'll email you a 6-digit code. New here? The same code creates
            your account.
          </span>
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-large" type="submit" disabled={busy || wait > 0}>
          {busy ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <Mail aria-hidden="true" />
          )}
          {wait > 0 ? `Try again in ${wait}s` : "Email me a code"}
        </button>
      </form>
    )
  }

  return (
    <form
      className="email-code"
      onSubmit={(e) => {
        e.preventDefault()
        if (code.length === 6) void verify(code)
        else setError("Enter all 6 digits from the email.")
      }}
    >
      {/* The address is the most likely thing to be wrong, so the way to
          fix it sits right next to it, not at the bottom of the form. */}
      <div className="email-code-sent">
        <p role="status">
          Code sent to <strong>{email}</strong>. It expires in 10 minutes.
        </p>
        <button type="button" className="link-button" onClick={changeEmail}>
          Wrong address? Change it
        </button>
      </div>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-code`}>
          6-digit code
        </label>
        <input
          id={`${id}-code`}
          ref={codeInput}
          className="email-code-input"
          name="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={7}
          value={code}
          onChange={(e) => onCodeChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-code-hint`}
        />
        <span id={`${id}-code-hint`} className="field-hint">
          Not there after a minute? Check your spam folder.
        </span>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-large" type="submit" disabled={busy}>
        {busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}
        {busy ? "Checking…" : "Sign in"}
      </button>
      <div className="email-code-actions">
        <button
          type="button"
          className="link-button"
          onClick={() => void sendCode()}
          disabled={busy || wait > 0}
        >
          {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
        </button>
      </div>
    </form>
  )
}

/** "or" between the Google button and the email form. */
export function SignInDivider() {
  return (
    <div className="signin-divider" role="presentation">
      <span>or</span>
    </div>
  )
}
