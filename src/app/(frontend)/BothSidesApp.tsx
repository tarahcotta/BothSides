'use client'

import {
  FormEvent,
  Fragment,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import Image from "next/image"
import { AdSlot } from "./AdSlot"
import { clearHashRoutePending, parseHashRoute } from "./hash-route"
import {
  caseDraftKey,
  clearCaseDrafts,
  readCaseDraft,
  removeCaseDraft,
  writeCaseDraft,
} from "./case-draft"
import {
  allToneFixes,
  changeCount,
  checkStatement,
  tidyStatement,
  toneDiff,
  undoToneFixes,
  type ToneFixKind,
  type ToneFixOptions,
} from "./statementCheck"
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  Clipboard,
  ExternalLink,
  Eye,
  EyeOff,
  LoaderCircle,
  FileCheck2,
  Paperclip,
  FileText,
  Flag,
  Link2,
  MapPin,
  Menu,
  Plus,
  ListChecks,
  History,
  Lock,
  PencilLine,
  RotateCcw,
  ShieldCheck,
  Columns2,
  Coffee,
  Info,
  Sparkles,
  Star,
  Store,
  Upload,
  X,
} from "lucide-react"

import type {
  ActionResult,
  BusinessProfile,
  CaseFile,
  CaseRevision,
  EvidenceFile,
  EvidenceItem,
  FieldErrors,
  OwnerSession,
  ReviewPlatform,
  ReviewerReply,
} from "@/lib/case-types"
import {
  getOwnerSession,
  publishCaseFile,
  saveBusinessProfile,
  signOut,
  updateCaseFile,
  setCaseUnpublished,
} from "./actions"
import {
  EVIDENCE_ACCEPT,
  EVIDENCE_MAX_FILES,
  EVIDENCE_MAX_RECORDS,
  EVIDENCE_SOURCE_LABELS,
  EVIDENCE_SOURCES,
  formatBytes,
  evidenceStatusOf,
  isEvidenceSource,
  type EvidenceSource,
} from "@/lib/evidence-rules"
import {
  checkReply,
  platformReplyRules,
  suggestedReply,
} from "@/lib/review-reply"
import {
  UploadError,
  checkEvidenceType,
  deleteEvidence,
  labelFromFileName,
  uploadEvidence,
} from "./evidence-upload"
import { EvidenceReview } from "./EvidenceReview"
import { EvidenceDescriptionField } from "./EvidenceDescriptionField"
import { ReviewerSide } from "./ReviewerSide"
import { ErrorSummary } from "./ErrorSummary"
import { GoogleMark } from "./GoogleMark"
import { EmailCodeSignIn, SignInDivider } from "./EmailCodeSignIn"
import { EmailNoticeSettings } from "./EmailNotices"
import { trackEvent, visitSourceOf } from "@/lib/analytics"
import { EDIT_REASON_MAX } from "@/lib/case-types"
import { supportUrl } from "@/lib/support"
import { formatTimelineDate, rangeOf } from "@/lib/timeline-rules"
import { LocalDateTime } from "./LocalDateTime"
import { CaseTimeline, TimelineEditor, type TimelineDraft, draftsFromEvents, timelineDraftsKey, timelinePayload, validateTimelineDrafts, anchorDrafts } from "./CaseTimeline"

/** Payload endpoint that starts Google sign-in (see src/lib/google-oauth.ts). */
const GOOGLE_SIGN_IN = "/api/users/oauth/google"
const googleSignInHref = (next?: string) =>
  next ? `${GOOGLE_SIGN_IN}?next=${next}` : GOOGLE_SIGN_IN
/** The app's sign-in page: Google or an emailed code. */
const signInHref = (next?: string) =>
  next ? `/#sign-in?next=${next}` : "/#sign-in"

const AUTH_ERRORS: Record<string, { title: string; detail: string }> = {
  not_configured: {
    title: "Google sign-in isn't switched on yet.",
    detail: "The site owner needs to add Google sign-in credentials.",
  },
  cancelled: {
    title: "Sign-in was cancelled.",
    detail: "You can try again whenever you're ready.",
  },
  expired: {
    title: "That sign-in link expired.",
    detail: "Start again below.",
  },
  unverified: {
    title: "Google hasn't verified that email address.",
    detail: "Verify it with Google, or choose a different account.",
  },
  failed: {
    title: "We couldn't finish signing you in.",
    detail: "Try again. If it keeps happening, contact us.",
  },
}

/** Loads the signed-in owner once, and lets views refresh it after a save. */
function useOwnerSession() {
  const [session, setSession] = useState<OwnerSession | null>(null)
  const [loaded, setLoaded] = useState(false)
  const refresh = async () => {
    try {
      setSession(await getOwnerSession())
    } catch {
      setSession(null)
    } finally {
      setLoaded(true)
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  return { session, loaded, refresh, setSession }
}
const iconSize = {
  xs: "var(--icon-size-xs)",
  sm: "var(--icon-size-sm)",
  md: "var(--icon-size-md)",
  lg: "var(--icon-size-lg)",
  xl: "var(--icon-size-xl)",
  xxl: "var(--icon-size-xxl)",
} as const

function caseHref(item: CaseFile) {
  // A hidden case 404s for everyone, so send its owner to the editor.
  if ((item.hidden || item.unpublished) && item.slug) {
    return `/#edit-case?slug=${encodeURIComponent(item.slug)}`
  }
  return item.slug ? `/cases/${item.slug}` : `/#case-detail?id=${item.id}`
}

function FormError({
  result,
  next,
}: {
  result: {
    error: string
    fieldErrors?: FieldErrors
    code?: "signin"
  } | null
  next?: string
}) {
  if (!result) return null
  const messages = Object.values(result.fieldErrors ?? {})
  return (
    <div className="notice" role="alert">
      <ShieldCheck size={iconSize.lg} />
      <div>
        <strong>{result.error}</strong>
        {messages.map((message) => (
          <span key={message}>{message}</span>
        ))}
        {result.code === "signin" && (
          <a className="text-link" href={signInHref(next)}>
            Sign in again
          </a>
        )}
      </div>
    </div>
  )
}

/** Shown in place of the profile form until the owner signs in. */
function SignInGate({
  next,
  authError,
  title = "Sign in to set up your business",
  pageTitle = false,
}: {
  next: string
  authError: string | null
  title?: string
  /** The gate is the whole page (/#sign-in), so its title is the h1. */
  pageTitle?: boolean
}) {
  const Heading = pageTitle ? "h1" : "h2"
  const error = authError
    ? (AUTH_ERRORS[authError] ?? AUTH_ERRORS.failed)
    : null
  return (
    <section className="signin-card" aria-labelledby="signin-title">
      <div className="signin-icon">
        <BadgeCheck size={iconSize.xl} />
      </div>
      <Heading id="signin-title">{title}</Heading>
      <p>
        Signing in is how BothSides knows a case really comes from you. Only
        you can edit your profile or publish cases for your business. No
        password needed.
      </p>
      {error && (
        <div className="notice" role="alert">
          <ShieldCheck size={iconSize.lg} />
          <div>
            <strong>{error.title}</strong>
            <span>{error.detail}</span>
          </div>
        </div>
      )}
      <a className="btn btn-google btn-large" href={googleSignInHref(next)}>
        <GoogleMark /> Continue with Google
      </a>
      <SignInDivider />
      <EmailCodeSignIn next={next} />
      <span className="signin-fineprint">
        We use your email (and your name, if you use Google) to set up your
        account. Readers only see your business name, location, and the cases
        you publish.
      </span>
    </section>
  )
}

type Failure = Extract<ActionResult<object>, { ok: false }>

function routeFromHash() {
  return parseHashRoute(window.location.hash)
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange)
  return () => window.removeEventListener("hashchange", onChange)
}

const readHash = () => window.location.hash
// The server never sees the hash, so it renders home. Hydrating with the same
// value avoids a mismatch; React then re-renders with the real hash.
const readServerHash = () => ""

/**
 * Next's router doesn't see hash changes made by links or `location.hash`, so
 * it keeps the URL it last knew. When a server action revalidates "/", the
 * router writes that stale URL back (e.g. "/#setup-profile" after the owner
 * has moved on to "#new-case"), and the next render shows the wrong view.
 * Telling the router about each hash change keeps the two in step. Its patched
 * replaceState only updates its URL when the state has no `__NA` mark.
 */
function syncRouterWithHash() {
  window.history.replaceState(null, "", window.location.href)
}

/** The current hash route. Matches the server on hydration, then follows the URL. */
function useHashRoute() {
  const hash = useSyncExternalStore(subscribeToHash, readHash, readServerHash)
  useEffect(() => {
    syncRouterWithHash()
    window.addEventListener("hashchange", syncRouterWithHash)
    return () => window.removeEventListener("hashchange", syncRouterWithHash)
  }, [])
  // Once the rendered view matches the URL, stop hiding the server's home view.
  useEffect(() => {
    if (hash === window.location.hash) clearHashRoutePending()
  }, [hash])
  return useMemo(() => parseHashRoute(hash), [hash])
}

function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode
  variant?: "primary" | "secondary" | "ghost"
}) {
  return (
    <button className={`btn btn-${variant} ${className}`} {...props}>
      {children}
    </button>
  )
}

function StateIcon({
  active,
  idle,
  activeIcon,
}: {
  active: boolean
  idle: ReactNode
  activeIcon: ReactNode
}) {
  return (
    <span
      className={`state-icon ${active ? "is-active" : ""}`}
      aria-hidden="true"
    >
      <span className="state-icon-idle">{idle}</span>
      <span className="state-icon-active">{activeIcon}</span>
    </span>
  )
}

function Field({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

function Stars({
  rating,
  showNumber = false,
}: {
  rating: number
  showNumber?: boolean
}) {
  return (
    <span className="stars" role="img" aria-label={`${rating} out of 5 stars`}>
      <span className="star-row">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={iconSize.xs}
            fill={star <= rating ? "currentColor" : "none"}
          />
        ))}
      </span>
      {showNumber && <strong>{rating}.0</strong>}
    </span>
  )
}

function PlatformBadge({ platform }: { platform: ReviewPlatform }) {
  const platformInitial =
    platform === "Google" ? "G" : platform === "Yelp" ? "Y" : "O"

  return (
    <span className={`platform platform-${platform.toLowerCase()}`}>
      <span>{platformInitial}</span>
      {platform}
    </span>
  )
}

function LogoMark({ className = "logo-mark" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
    >
      <rect className="logo-tile" width="32" height="32" rx="10" />
      <path
        className="logo-side"
        d="M6 8.5A2.5 2.5 0 0 1 8.5 6H15v9h-4l-5 4V8.5Z"
      />
      <path
        className="logo-side"
        d="M26 23.5A2.5 2.5 0 0 1 23.5 26H17v-9h4l5-4v10.5Z"
      />
    </svg>
  )
}

function Header({
  session,
  loaded,
  onSignOut,
}: {
  session: OwnerSession | null
  loaded: boolean
  onSignOut: () => void
}) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const profile = session?.profile ?? null
  const toggleRef = useRef<HTMLButtonElement>(null)
  // Escape closes the open menu and puts focus back on the toggle.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      setOpen(false)
      toggleRef.current?.focus()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open])
  return (
    <header className="site-header">
      <div className="nav-wrap">
        <a
          className="logo"
          href="/#home"
          onClick={close}
          aria-label="BothSides home"
        >
          <LogoMark />
          BothSides
        </a>
        <nav
          className={`main-nav ${open ? "is-open" : ""}`}
          aria-label="Main navigation"
        >
          <a href="/#home?section=cases" onClick={close}>
            Explore cases
          </a>
          {!loaded ? null : profile ? (
            <>
              <a
                className="business-badge"
                href="/#business-profile"
                onClick={close}
              >
                <Store size={iconSize.sm} aria-hidden="true" />
                <span className="business-badge-name" title={profile.name}>
                  {profile.name}
                </span>
              </a>
              <a
                className="btn btn-primary btn-small"
                href="/#new-case"
                onClick={close}
              >
                <Plus size={iconSize.sm} /> New case
              </a>
            </>
          ) : session ? (
            <a
              className="btn btn-primary btn-small"
              href="/#setup-profile"
              onClick={close}
            >
              Finish business profile
            </a>
          ) : (
            <>
              <a href={signInHref()} onClick={close}>
                Sign in
              </a>
              <a
                className="btn btn-primary btn-small"
                href="/#setup-profile"
                onClick={close}
              >
                Set up business profile
              </a>
            </>
          )}
          {session && (
            <button
              type="button"
              className="account-chip"
              onClick={() => {
                close()
                onSignOut()
              }}
              title={`Signed in as ${session.user.email}`}
            >
              {session.user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={session.user.avatarUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="account-initial" aria-hidden="true">
                  {(session.user.name || session.user.email)[0]?.toUpperCase()}
                </span>
              )}
              Sign out
            </button>
          )}
        </nav>
        <button
          ref={toggleRef}
          type="button"
          className="mobile-toggle"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Close navigation" : "Open navigation"}
          aria-expanded={open}
        >
          <StateIcon active={open} idle={<Menu />} activeIcon={<X />} />
        </button>
      </div>
    </header>
  )
}

// These labels describe what the business shared. BothSides doesn't review
// the files, so never call a case "verified".
const evidenceCopy = {
  attached: { title: "Records attached", icon: Paperclip },
  named: { title: "Records named, not shown", icon: FileText },
  statement: { title: "Owner statement only", icon: FileText },
} as const

function evidenceSummary(evidence: { file?: unknown }[]) {
  const { level, total, attached } = evidenceStatusOf(evidence)
  const records = (n: number) => `${n} ${n === 1 ? "record" : "records"}`
  if (level === "statement") return "No records listed"
  if (level === "named") return `${records(total)} named, no files shared`
  if (attached === total) {
    return total === 1 ? "1 record attached" : `All ${total} records attached`
  }
  return `${attached} of ${total} records attached`
}

function EvidenceBadge({ evidence }: { evidence: { file?: unknown }[] }) {
  const { level } = evidenceStatusOf(evidence)
  const { title, icon: Icon } = evidenceCopy[level]
  return (
    <div className={`verified-label ${level}`}>
      <Icon size={iconSize.sm} aria-hidden="true" /> {title}
    </div>
  )
}

/**
 * When the review itself went up, taken from the timeline's "Review posted"
 * date. Cases from before dated timelines don't have one, so nothing shows:
 * the publish date at the top of the page is a different date, and putting it
 * next to the review would read as when the review was posted.
 */
function ReviewPostedDate({ events }: { events?: CaseFile["events"] }) {
  const event = events?.find((row) => row.type === "review")
  if (!event) return null
  const range = rangeOf(event.date)
  if (!range) return null
  return (
    <a className="review-posted" href={`#timeline-${event.id}`}>
      Review posted{" "}
      <time dateTime={event.date}>{formatTimelineDate(event.date)}</time>
      {event.check === "disputed" && (
        <span className="review-posted-disputed">Disputed by the reviewer</span>
      )}
    </a>
  )
}

function CaseCard({ item }: { item: CaseFile }) {
  return (
    <a className="case-card" href={caseHref(item)}>
      <div className="claim-side">
        <div className="card-meta">
          <PlatformBadge platform={item.platform} />
          <Stars rating={item.rating} />
        </div>
        <blockquote>“{item.review}”</blockquote>
        <span className="reviewer">— {item.reviewer}</span>
      </div>
      <div className="record-side">
        {item.unpublished && (
          <span className="moderation-flag unpublished-flag">
            <EyeOff size={iconSize.xs} aria-hidden="true" /> Unpublished by you.
            Readers can’t see it. Open it to publish again.
          </span>
        )}
        {item.hidden && (
          <span className="moderation-flag">
            <EyeOff size={iconSize.xs} aria-hidden="true" /> Hidden by
            BothSides after a report. Readers can’t see it. Edit it to fix the
            problem and we’ll review it again.
          </span>
        )}
        <EvidenceBadge evidence={item.evidence} />
        <h3>{item.businessName}</h3>
        <p>{item.statement}</p>
        <div className={`receipt-line ${evidenceStatusOf(item.evidence).level}`}>
          {evidenceStatusOf(item.evidence).level === "attached" ? (
            <Paperclip size={iconSize.sm} aria-hidden="true" />
          ) : (
            <FileCheck2 size={iconSize.sm} aria-hidden="true" />
          )}
          {evidenceSummary(item.evidence)}
        </div>
        <span className="text-link">
          Read the full record <ArrowRight size={iconSize.sm} />
        </span>
      </div>
    </a>
  )
}

function Home({
  profile,
  cases,
}: {
  profile: BusinessProfile | null
  cases: CaseFile[]
}) {
  useEffect(() => {
    if (routeFromHash().params.get("section") === "cases") {
      window.setTimeout(
        () =>
          document
            .getElementById("cases")
            ?.scrollIntoView({ behavior: "smooth" }),
        0,
      )
    }
  }, [])

  return (
    <>
      <main data-home-view>
        <section className="hero">
          <div className="hero-inner">
            <div className="eyebrow">
              <ShieldCheck size={iconSize.sm} /> Built for small business owners
            </div>
            <h1>
              Protect your business’s
              <br />
              <em>side of the story.</em>
            </h1>
            <p>
              Add the facts and records missing from a review, then share the
              full context in your Google or Yelp reply.
            </p>
            <div className="hero-actions">
              <a
                className="btn btn-primary btn-large"
                href={profile ? "#new-case" : "#setup-profile"}
              >
                {profile ? (
                  <>
                    <Plus size={iconSize.md} /> Create new case
                  </>
                ) : (
                  <>
                    Set up business profile <ArrowRight size={iconSize.md} />
                  </>
                )}
              </a>
              <a className="browse-link" href="/#home?section=cases">
                Browse public cases <ArrowDown size={iconSize.sm} />
              </a>
            </div>
          </div>
          <div className="hero-preview" aria-label="Example case file">
            <div className="preview-top">
              <LogoMark className="mini-logo" />
              <span>CASE FILE</span>
              <span className="example-badge">Example</span>
            </div>
            <div className="preview-business">
              <div className="business-avatar">HA</div>
              <div>
                <strong>Harbor Street Auto</strong>
                <span>Portland, Maine</span>
              </div>
            </div>
            <div className="preview-columns">
              <div>
                <span className="micro-label">CUSTOMER CLAIM</span>
                <Stars rating={1} />
                <p>“Charged me for work I never approved…”</p>
              </div>
              <div>
                <span className="micro-label accent">OWNER RECORD</span>
                <p>Signed authorization and itemized estimate provided.</p>
                <span className="evidence-stamp">
                  <Paperclip size={iconSize.xs} aria-hidden="true" /> 3 records
                  attached
                </span>
              </div>
            </div>
            <div className="preview-seal">
              <Columns2 size={iconSize.sm} aria-hidden="true" /> The review, the response, and
              the records.
            </div>
          </div>
        </section>

        <section className="how-strip" aria-label="How BothSides works">
          <div>
            <span>01</span>
            <strong>Set up your profile</strong>
            <p>Show readers who is responding.</p>
          </div>
          <div>
            <span>02</span>
            <strong>Add the missing context</strong>
            <p>Write what happened and name your records.</p>
          </div>
          <div>
            <span>03</span>
            <strong>Reply with the full record</strong>
            <p>Copy your link into Google or Yelp.</p>
          </div>
        </section>

        <section className="case-feed" id="cases">
          <div className="section-heading">
            <div>
              <span className="section-kicker">PUBLIC RECORD</span>
              <h2>Recent case files</h2>
              <p>
                Read the original review, the owner’s account, and the records
                that support it.
              </p>
            </div>
          </div>
          {cases.length ? (
            <div className="case-list">
              {cases.map((item) => (
                <CaseCard item={item} key={item.id} />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div>
                <FileText size={iconSize.xxl} aria-hidden="true" />
              </div>
              <h3>No case files published yet</h3>
              <p>
                When a business answers a review here, you’ll see the original
                review, the business’s account, and the records it shared, side
                by side.
              </p>
              <a
                className="btn btn-primary"
                href={profile ? "/#new-case" : "/#setup-profile"}
              >
                <Plus size={iconSize.sm} aria-hidden="true" /> Publish your
                side of a review
              </a>
            </div>
          )}
        </section>
        <AdSlot placement="home" />
      </main>
      <SiteFooter />
    </>
  )
}

export function SiteFooter() {
  return (
    <footer>
      <a className="logo footer-logo" href="/#home">
        <LogoMark />
        BothSides
      </a>
      <p>Fair context, backed by records.</p>
      <nav className="footer-links" aria-label="Footer">
        <a href="/#about">About</a>
        <a href="/terms">Terms</a>
        <a href="/takedown">Takedown policy</a>
        <a href="/report">Report a case</a>
      </nav>
    </footer>
  )
}

/** "Buy me a coffee" note at the end of About, the only place it appears. */
function AboutSupport() {
  const support = supportUrl()
  if (!support) return null
  return (
    <section className="about-support" aria-labelledby="about-support-title">
      <div>
        <h2 id="about-support-title">Help keep BothSides free</h2>
        <p>
          BothSides is free for business owners and readers, and I build it in
          my spare time. If it helped you, you can buy me a coffee. Support
          never changes which cases appear or how they are shown.
        </p>
      </div>
      <a className="btn btn-secondary" href={support} rel="noopener">
        <Coffee size={iconSize.sm} aria-hidden="true" />
        Buy me a coffee
      </a>
    </section>
  )
}

function About() {
  return (
    <main className="about-page">
      <div className="about-shell">
        <a className="back-link" href="/#home">
          <ArrowLeft size={iconSize.sm} /> Back to home
        </a>

        <section className="about-intro">
          <div className="about-intro-copy">
            <span className="section-kicker">WHY I BUILT BOTHSIDES</span>
            <h1>This started with my dad's auto shop.</h1>
            <p>
              My dad recently opened his own shop. Before long, he was spending
              time defending himself against reviews that were not about him or
              his team.
            </p>
            <div className="about-actions">
              <a className="btn btn-primary btn-large" href="/#setup-profile">
                Set up your business <ArrowRight size={iconSize.sm} />
              </a>
              <a className="browse-link" href="/#home?section=cases">
                Read the cases <ArrowDown size={iconSize.sm} />
              </a>
            </div>
          </div>

          <aside className="origin-card">
            <div className="origin-icon">
              <Sparkles size={iconSize.lg} />
            </div>
            <span>THE SHORT VERSION</span>
            <blockquote>
              "People were judging his shop for work his team never did."
            </blockquote>
            <p>
              I kept thinking there had to be a better answer than posting
              another frustrated reply and hoping people believed it.
            </p>
          </aside>
        </section>

        <section className="about-story">
          <article className="story-copy">
            <span className="section-kicker">WHAT HAPPENED</span>
            <h2>The reviews followed the address, not the owner.</h2>
            <p>
              When my dad took over the shop, the old reviews came with it. Some
              described experiences from before he owned the business. He tried
              to get them removed. They stayed up.
            </p>
            <p>
              There is also a tow truck company on the land next to his shop. It
              has a similar name, and people mix the two businesses up.
              Complaints about a tow sometimes land on my dad's auto shop
              instead. A new customer reading the review has no way to know
              that.
            </p>
            <div className="story-callout">
              <MapPin size={iconSize.lg} />
              <p>
                A complaint about the tow truck company can end up attached to
                my dad's shop.
              </p>
            </div>
          </article>

          <aside className="about-principles">
            <span className="section-kicker">WHAT I WANTED HIM TO HAVE</span>
            <div className="principle">
              <FileCheck2 size={iconSize.lg} />
              <div>
                <strong>Room to explain what happened</strong>
                <p>
                  A calm account with the receipts, dates, and details to back
                  it up.
                </p>
              </div>
            </div>
            <div className="principle">
              <Link2 size={iconSize.lg} />
              <div>
                <strong>A link that fits in a review reply</strong>
                <p>
                  The whole story rarely fits in the small reply box on Google
                  or Yelp.
                </p>
              </div>
            </div>
            <div className="principle">
              <ShieldCheck size={iconSize.lg} />
              <div>
                <strong>A record people can check</strong>
                <p>
                  Customers should not have to take anyone's word for it. They
                  can read both accounts and decide.
                </p>
              </div>
            </div>
          </aside>
        </section>

        <section className="about-belief">
          <div className="belief-icon">
            <BadgeCheck size={iconSize.xl} />
          </div>
          <div>
            <span className="section-kicker">WHAT I'M TRYING TO BUILD</span>
            <h2>BothSides is not a way to make bad reviews disappear.</h2>
            <p>
              Some criticism is fair. Business owners should answer for real
              mistakes. But when a review belongs to the old owner, the business
              next door, or only tells part of what happened, the owner should
              have somewhere to show the receipts. I want customers to read both
              sides and make up their own minds.
            </p>
          </div>
        </section>

        <AboutSupport />
      </div>
      <AdSlot placement="about" />
    </main>
  )
}

function ProfileForm({
  session,
  loaded,
  authError,
  notice,
  onSave,
}: {
  session: OwnerSession | null
  loaded: boolean
  authError: string | null
  notice: boolean
  onSave: (profile: BusinessProfile) => Promise<Failure | null>
}) {
  const existing = session?.profile ?? null
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    setPending(true)
    setFailure(null)
    const result = await onSave(
      Object.fromEntries(data) as unknown as BusinessProfile,
    )
    setPending(false)
    setFailure(result)
  }
  return (
    <main className="form-page">
      <div className="form-shell profile-shell">
        <a className="back-link" href="/#home">
          <ArrowLeft size={iconSize.sm} /> Back to home
        </a>
        {notice && (
          <div className="notice">
            <ShieldCheck size={iconSize.lg} />
            <div>
              <strong>Set up your business profile to create a case.</strong>
              <span>
                Readers need to know which business is responding.
              </span>
            </div>
          </div>
        )}
        <div className="form-heading">
          <h1>
            {existing
              ? "Edit your business profile"
              : "Set up your business profile"}
          </h1>
          <p>
            Your business name, category, and location will appear on every case
            you publish.
          </p>
          {session && (
            <p className="signed-in-as">
              <BadgeCheck size={iconSize.sm} /> Signed in as{" "}
              <strong>{session.user.email}</strong>
            </p>
          )}
        </div>
        {!loaded ? (
          <p className="loading-line" aria-live="polite">
            Checking your sign-in…
          </p>
        ) : !session ? (
          <SignInGate next="setup-profile" authError={authError} />
        ) : (
          <form onSubmit={handleSubmit} className="profile-form">
            <div className="form-grid">
              <Field label="Business name">
                <input
                  name="name"
                  required
                  autoComplete="organization"
                  defaultValue={existing?.name}
                  placeholder="e.g. Harbor Street Auto"
                />
              </Field>
              <Field label="Business category">
                <div className="select-wrap">
                  <select
                    name="category"
                    required
                    autoComplete="off"
                    defaultValue={existing?.category || ""}
                  >
                    <option value="" disabled>
                      Select a category
                    </option>
                    <option>Restaurant</option>
                    <option>Auto Services</option>
                    <option>Home Services</option>
                    <option>Retail</option>
                  </select>
                  <ChevronDown size={iconSize.sm} />
                </div>
              </Field>
              <Field label="City">
                <input
                  name="city"
                  required
                  autoComplete="address-level2"
                  defaultValue={existing?.city}
                  placeholder="e.g. Portland"
                />
              </Field>
              <Field label="State">
                <input
                  name="state"
                  required
                  autoComplete="address-level1"
                  defaultValue={existing?.state}
                  placeholder="e.g. ME"
                  maxLength={2}
                />
              </Field>
              <div className="full-span">
                <Field
                  label="Primary review link"
                  hint="Paste the Google Business Profile or Yelp page where customers leave reviews."
                >
                  <div className="input-with-icon">
                    <Link2 size={iconSize.md} />
                    <input
                      name="reviewLink"
                      required
                      type="url"
                      autoComplete="url"
                      defaultValue={existing?.reviewLink}
                      placeholder="https://…"
                    />
                  </div>
                </Field>
              </div>
              <div className="full-span">
                <Field
                  label="Owner or manager name"
                  hint="Kept private. It isn't shown on your cases."
                >
                  <input
                    name="ownerName"
                    required
                    autoComplete="name"
                    defaultValue={existing?.ownerName || session.user.name}
                    placeholder="Full name"
                  />
                </Field>
              </div>
              <div className="full-span social-profile-fields">
                <div className="social-fields-heading">
                  <strong>Social profiles</strong>
                  <span>
                    Optional links shown on your public business profile.
                  </span>
                </div>
                <div className="social-fields-grid">
                  <Field label="Instagram">
                    <div className="input-with-icon">
                      <Link2 size={iconSize.md} />
                      <input
                        name="instagramUrl"
                        type="url"
                        autoComplete="url"
                        defaultValue={existing?.instagramUrl}
                        placeholder="https://instagram.com/…"
                      />
                    </div>
                  </Field>
                  <Field label="Facebook">
                    <div className="input-with-icon">
                      <Link2 size={iconSize.md} />
                      <input
                        name="facebookUrl"
                        type="url"
                        autoComplete="url"
                        defaultValue={existing?.facebookUrl}
                        placeholder="https://facebook.com/…"
                      />
                    </div>
                  </Field>
                  <Field label="TikTok">
                    <div className="input-with-icon">
                      <Link2 size={iconSize.md} />
                      <input
                        name="tiktokUrl"
                        type="url"
                        autoComplete="url"
                        defaultValue={existing?.tiktokUrl}
                        placeholder="https://tiktok.com/@…"
                      />
                    </div>
                  </Field>
                </div>
              </div>
            </div>
            <div className="form-footer">
              <div className="privacy-note">
                <ShieldCheck size={iconSize.md} />
                <span>
                  Your manager name stays private. Only your business details
                  appear publicly.
                </span>
              </div>
              <Button type="submit" disabled={pending} aria-busy={pending}>
                {pending
                  ? "Saving…"
                  : existing
                    ? "Save profile"
                    : "Save profile and continue to new case"}{" "}
                <ArrowRight size={iconSize.sm} />
              </Button>
            </div>
            <FormError result={failure} next="setup-profile" />
          </form>
        )}
      </div>
    </main>
  )
}

function RatingPicker({
  value,
  onChange,
  labelledBy,
  error,
}: {
  /** 0 until the owner picks one: a default would publish a guess. */
  value: number
  onChange: (value: number) => void
  labelledBy: string
  error?: string
}) {
  return (
    <div
      className="rating-picker"
      role="radiogroup"
      data-error-field="rating"
      aria-labelledby={labelledBy}
      aria-required="true"
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? "rating-error" : undefined}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={star === value}
          onClick={() => onChange(star)}
          aria-label={`${star} stars`}
        >
          <Star
            size={iconSize.xl}
            fill={star <= value ? "currentColor" : "none"}
          />
        </button>
      ))}
      <span>
        {value ? `${value} star${value === 1 ? "" : "s"}` : "Not chosen"}
      </span>
    </div>
  )
}

/** An inline error under a case-form field, tied to it by aria-describedby. */
function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <span className="field-error" id={id}>
      {message}
    </span>
  )
}

type CaseFieldErrors = Partial<
  Record<"reviewUrl" | "reviewer" | "rating" | "review" | "statement", string>
>
/** Form order, so the error summary lists problems top to bottom. */
const CASE_FIELD_ORDER = [
  "reviewUrl",
  "reviewer",
  "rating",
  "review",
  "statement",
] as const

function isWebLink(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

type DraftEvidence = {
  key: string
  label: string
  /** What the file shows, in words: its text alternative on the case page. */
  description?: string
  /** Who made the record. Required before publishing; older records lack it. */
  provenance?: EvidenceSource
  /** Set for uploads; name-only records have no status. */
  /** "review": picked but not uploaded until the owner checks it. */
  status?: "review" | "uploading" | "done" | "error"
  localName?: string
  localSize?: number
  previewUrl?: string
  source?: File
  file?: EvidenceFile
  error?: string
  /** Areas the owner blacked out before uploading. */
  blackedOut?: number
  /** Already on the published case: public, so never deleted from here. */
  published?: boolean
}

const toneFixKinds: { kind: ToneFixKind; label: string }[] = [
  { kind: "capitals", label: "Shouted capitals" },
  { kind: "punctuation", label: "Exclamation marks and spacing" },
  { kind: "lists", label: "Bullet points into sentences" },
]

/** A published case's records as editable drafts. */
function draftsFrom(evidence: EvidenceItem[]): DraftEvidence[] {
  return evidence.map((item) =>
    item.file
      ? {
          key: `published-${item.id}`,
          label: item.label,
          description: item.description,
          provenance: item.source,
          status: "done",
          localName: item.file.name,
          localSize: item.file.size,
          previewUrl: item.file.type.startsWith("image/")
            ? item.file.url
            : undefined,
          file: item.file,
          published: true,
        }
      : {
          key: `published-${item.id}`,
          label: item.label,
          provenance: item.source,
          published: true,
        },
  )
}

/** What the server would store, used to tell whether an edit changes anything. */
const evidenceKey = (
  items: {
    label: string
    description?: string
    source?: string
    fileId?: string
  }[],
) =>
  JSON.stringify(
    items.map((item) => [
      item.label.trim(),
      item.description?.trim() || null,
      item.source ?? null,
      item.fileId ?? null,
    ]),
  )

function NewCase({
  profile,
  onPublish,
  existing,
  aiDescriptions = false,
  onSetUnpublished,
}: {
  profile: BusinessProfile
  onPublish: (input: Record<string, unknown>) => Promise<Failure | null>
  /** Edits only: take the case down, or put it back. */
  onSetUnpublished?: (unpublished: boolean) => Promise<Failure | null>
  /** Set when editing a published case instead of writing a new one. */
  existing?: CaseFile
  /** Offer "Suggest a description" on uploaded files. */
  aiDescriptions?: boolean
}) {
  const editing = Boolean(existing)
  const [pending, setPending] = useState(false)
  // Saved, and the case page is loading. Keeps the form locked until it does.
  const [opening, setOpening] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  // Back from the case page can restore this page from the browser's cache
  // with the form still locked; unlock it.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      setPending(false)
      setOpening(false)
    }
    window.addEventListener("pageshow", onPageShow)
    return () => window.removeEventListener("pageshow", onPageShow)
  }, [])
  const [platform, setPlatform] = useState<ReviewPlatform>("Google")
  const [rating, setRating] = useState(0)
  const [fieldErrors, setFieldErrors] = useState<CaseFieldErrors>({})
  const errorSummaryRef = useRef<HTMLDivElement>(null)
  const clearFieldError = (name: string) =>
    setFieldErrors((current) => {
      if (!(name in current)) return current
      const next = { ...current }
      delete next[name as keyof CaseFieldErrors]
      return next
    })
  const invalid = (name: keyof CaseFieldErrors, hintId?: string) => ({
    "aria-invalid": fieldErrors[name] ? true : undefined,
    "aria-describedby":
      [fieldErrors[name] ? `${name}-error` : "", hintId ?? ""]
        .filter(Boolean)
        .join(" ") || undefined,
  })
  const [notes, setNotes] = useState(existing?.statement ?? "")
  const [checked, setChecked] = useState(false)
  const checkSummaryRef = useRef<HTMLElement>(null)
  // The statement just before and just after the owner applied tone fixes.
  // Kept while they go on editing, so Undo still works and the case page
  // label can follow what's actually published.
  const [toneFix, setToneFix] = useState<{ original: string; fixed: string } | null>(null)
  const [previewingFixes, setPreviewingFixes] = useState(false)
  const [fixOptions, setFixOptions] = useState<ToneFixOptions>(allToneFixes)
  const [evidence, setEvidence] = useState<DraftEvidence[]>(() =>
    existing ? draftsFrom(existing.evidence) : [],
  )
  const [evidenceInput, setEvidenceInput] = useState("")
  const [fileErrors, setFileErrors] = useState<string[]>([])
  const [needsSignIn, setNeedsSignIn] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [editReason, setEditReason] = useState("")
  // New cases need the service and review dates. Older cases had no dates,
  // so adding them on an edit is optional, until the case has some.
  const timelineRequired = !existing || Boolean(existing.events?.length)
  const [timeline, setTimeline] = useState<TimelineDraft[]>(() =>
    existing
      ? draftsFromEvents(existing.events, (fileId) => {
          const record = existing.evidence.find((item) => item.file?.id === fileId)
          return record ? `published-${record.id}` : undefined
        })
      : anchorDrafts(),
  )
  const [timelineErrors, setTimelineErrors] = useState<Record<string, string>>({})
  const previewUrls = useRef(new Set<string>())

  // Drafts: kept in this browser as the owner types, restored on return.
  const formRef = useRef<HTMLFormElement>(null)
  const draftKey = caseDraftKey(profile.id, existing?.slug)
  // For edits: which published version the draft started from. A draft of
  // an older version is dropped rather than quietly undoing a later edit.
  const draftBase = existing
    ? `${existing.publishedAt ?? ""}|${existing.revisions?.length ?? 0}`
    : undefined
  const [inputTick, setInputTick] = useState(0)
  const [restoredAt, setRestoredAt] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const draftReady = useRef(false)
  useEffect(() => {
    const draft = readCaseDraft<DraftEvidence>(draftKey)
    if (draft && (!existing || draft.base === draftBase)) {
      if (!existing) {
        if (draft.platform) setPlatform(draft.platform as ReviewPlatform)
        setRating(draft.rating ?? 0)
        // Uncontrolled fields: fill them once they're on the page.
        requestAnimationFrame(() => {
          const form = formRef.current
          for (const name of ["reviewUrl", "reviewer", "review"] as const) {
            const field = form?.elements.namedItem(name)
            if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
              field.value = draft[name] ?? ""
            }
          }
        })
      }
      setNotes(draft.statement)
      setEvidence(draft.evidence)
      setTimeline(draft.timeline)
      setEditReason(draft.editReason ?? "")
      setRestoredAt(draft.savedAt)
      setSavedAt(draft.savedAt)
    } else if (draft) {
      removeCaseDraft(draftKey)
    }
    draftReady.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const timeOf = (iso: string) =>
    new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
  const [confirmUnpublish, setConfirmUnpublish] = useState(false)
  const [visibilityPending, setVisibilityPending] = useState(false)
  const [visibilityFailure, setVisibilityFailure] = useState<Failure | null>(null)
  const setUnpublished = async (unpublished: boolean) => {
    if (!onSetUnpublished) return
    setVisibilityPending(true)
    setVisibilityFailure(null)
    const result = await onSetUnpublished(unpublished)
    setVisibilityPending(false)
    setConfirmUnpublish(false)
    setVisibilityFailure(result)
  }
  // Set when the owner chose to throw work away, so the leave warning
  // doesn't ask them again.
  const skipLeaveWarning = useRef(false)
  const discardDraft = () => {
    skipLeaveWarning.current = true
    removeCaseDraft(draftKey)
    // Simplest honest reset: load the form again from scratch.
    window.location.reload()
  }

  const startCounted = useRef(false)
  useEffect(() => {
    // Once per visit to the form; the ref also absorbs React's dev replay.
    if (existing || startCounted.current) return
    startCounted.current = true
    trackEvent("Case started", {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const urls = previewUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const uploading = evidence.some((item) => item.status === "uploading")
  const toCheck = evidence.filter((item) => item.status === "review")
  const [reviewingKey, setReviewingKey] = useState<string | null>(null)
  const reviewing = toCheck.find((item) => item.key === reviewingKey)
  const fileCount = evidence.filter((item) => item.status).length
  // Where keyboard focus goes once the privacy check closes, so it doesn't
  // fall back to the top of the page (WCAG 2.4.3).
  const focusAfterCheck = useRef<string | null>(null)

  useEffect(() => {
    if (reviewingKey || !focusAfterCheck.current) return
    document.getElementById(focusAfterCheck.current)?.focus()
    focusAfterCheck.current = null
  }, [reviewingKey])

  const closeCheck = (key: string) => {
    focusAfterCheck.current = `check-file-${key}`
    setReviewingKey(null)
  }

  const patchEvidence = (key: string, patch: Partial<DraftEvidence>) =>
    setEvidence((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    )

  const addFiles = (list: FileList | File[]) => {
    const errors: string[] = []
    const added: DraftEvidence[] = []
    let fileRoom = EVIDENCE_MAX_FILES - fileCount
    let recordRoom = EVIDENCE_MAX_RECORDS - evidence.length
    for (const file of Array.from(list)) {
      const problem = checkEvidenceType(file)
      if (problem) {
        errors.push(problem)
        continue
      }
      if (fileRoom <= 0 || recordRoom <= 0) {
        errors.push(
          `${file.name} wasn't added. A case can have up to ${EVIDENCE_MAX_FILES} files.`,
        )
        continue
      }
      fileRoom -= 1
      recordRoom -= 1
      let previewUrl: string | undefined
      if (file.type.startsWith("image/")) {
        previewUrl = URL.createObjectURL(file)
        previewUrls.current.add(previewUrl)
      }
      added.push({
        key: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        label: labelFromFileName(file.name),
        localName: file.name,
        localSize: file.size,
        previewUrl,
        status: "review",
        source: file,
      })
    }
    setFileErrors(errors)
    if (!added.length) return
    setEvidence((current) => [...current, ...added])
    // Nothing uploads until the owner has looked at it for private details.
    setReviewingKey(reviewing?.key ?? added[0].key)
  }

  const nextToCheck = (doneKey: string) =>
    toCheck.find((item) => item.key !== doneKey)?.key ?? null

  const approveFile = (item: DraftEvidence, prepared: File, blackedOut: number) => {
    let previewUrl = item.previewUrl
    if (prepared.type.startsWith("image/")) {
      // Show the blacked-out copy, which is what readers will get.
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
        previewUrls.current.delete(previewUrl)
      }
      previewUrl = URL.createObjectURL(prepared)
      previewUrls.current.add(previewUrl)
    }
    const next = { ...item, source: prepared, previewUrl, blackedOut }
    // Last file checked: go straight to describing it.
    if (!nextToCheck(item.key)) focusAfterCheck.current = `evidence-desc-${item.key}`
    patchEvidence(item.key, {
      source: prepared,
      previewUrl,
      blackedOut,
      localSize: prepared.size,
    })
    setReviewingKey(nextToCheck(item.key))
    void startUpload(next)
  }

  const discardFile = (key: string) => {
    if (!nextToCheck(key)) focusAfterCheck.current = "evidence-file-input"
    setReviewingKey(nextToCheck(key))
    removeEvidence(key)
  }

  const startUpload = async (item: DraftEvidence) => {
    if (!item.source) return
    patchEvidence(item.key, { status: "uploading", error: undefined })
    try {
      const uploaded = await uploadEvidence(item.source)
      patchEvidence(item.key, { status: "done", file: uploaded })
    } catch (error) {
      const message =
        error instanceof UploadError
          ? error.message
          : `${item.localName} didn't upload. Try again.`
      if (error instanceof UploadError && error.signIn) setNeedsSignIn(true)
      patchEvidence(item.key, { status: "error", error: message })
    }
  }

  const removeEvidence = (key: string) => {
    const target = evidence.find((item) => item.key === key)
    if (target?.previewUrl) {
      URL.revokeObjectURL(target.previewUrl)
      previewUrls.current.delete(target.previewUrl)
    }
    // Uploaded but unpublished files are private; delete them so a mistaken
    // upload (say, one showing a customer's card number) doesn't linger.
    // Published files stay: earlier versions of the case still link to them.
    if (target?.file && !target.published) void deleteEvidence(target.file.id)
    setEvidence((current) => current.filter((item) => item.key !== key))
  }

  const renameEvidence = (key: string, label: string) =>
    patchEvidence(key, { label })

  const issues = useMemo(
    () => checkStatement(notes, evidence.length),
    [notes, evidence.length],
  )
  const mustFix = issues.filter((issue) => issue.severity === "fix").length
  const checkSummary = !notes.trim()
    ? "Write your statement to check it."
    : issues.length === 0
      ? "Nothing to flag."
      : mustFix
        ? `${mustFix} ${mustFix === 1 ? "thing" : "things"} to fix before publishing`
        : `${issues.length} ${issues.length === 1 ? "suggestion" : "suggestions"}`

  // The owner's own wording: the statement with any applied tone fixes
  // taken back out, keeping everything they typed since.
  const ownVersion = useMemo(
    () => (toneFix ? undoToneFixes(toneFix.original, toneFix.fixed, notes) : notes),
    [toneFix, notes],
  )
  // Only true while some applied fix is still in the text. This decides the
  // "Edited for tone" label, so retyping the original drops it.
  const fixesInText = toneFix !== null && ownVersion !== notes
  const tidyAll = useMemo(() => tidyStatement(notes), [notes])
  const fixKinds = useMemo(
    () =>
      toneFixKinds.filter(
        ({ kind }) =>
          tidyStatement(notes, { capitals: false, punctuation: false, lists: false, [kind]: true })
            .text !== notes,
      ),
    [notes],
  )
  const proposal = useMemo(
    () => tidyStatement(notes, fixOptions).text,
    [notes, fixOptions],
  )
  const diff = useMemo(
    () => (previewingFixes ? toneDiff(notes, proposal) : []),
    [previewingFixes, notes, proposal],
  )
  const proposedChanges = changeCount(diff)

  const applyFixes = () => {
    setToneFix({ original: toneFix ? ownVersion : notes, fixed: proposal })
    setNotes(proposal)
    setPreviewingFixes(false)
  }
  const undoFixes = () => {
    setNotes(ownVersion)
    setToneFix(null)
  }

  const addEvidence = () => {
    const value = evidenceInput.trim()
    if (value && evidence.length < EVIDENCE_MAX_RECORDS) {
      setEvidence([...evidence, { key: `named-${Date.now()}`, label: value }])
      setEvidenceInput("")
    }
  }

  const evidencePayload = () =>
    // Failed uploads are left out; the form keeps showing them.
    evidence
      .filter(
        (item) =>
          item.status !== "error" &&
          item.status !== "uploading" &&
          item.status !== "review",
      )
      .map((item) => ({
        label:
          item.label.trim() ||
          (item.localName ? labelFromFileName(item.localName) : "Record"),
        description: item.file ? item.description?.trim() || undefined : undefined,
        source: item.provenance,
        fileId: item.file?.id,
      }))

  // Uploaded records a date can point at.
  const timelineRecords = evidence.flatMap((item) =>
    item.status === "done" && item.file
      ? [{ key: item.key, label: item.label.trim() || item.localName || "Record", fileId: item.file.id }]
      : [],
  )
  const updateTimeline = (drafts: TimelineDraft[]) => {
    setTimeline(drafts)
    // After a failed submit, clear each error as soon as it's fixed.
    if (Object.keys(timelineErrors).length) {
      setTimelineErrors(validateTimelineDrafts(drafts, timelineRecords, timelineRequired))
    }
  }
  const timelineRows = () => timelinePayload(timeline, timelineRecords, timelineRequired)
  /** False (and shows the problems) when a date needs fixing. */
  const checkTimeline = () => {
    const errors = validateTimelineDrafts(timeline, timelineRecords, timelineRequired)
    setTimelineErrors(errors)
    if (!Object.keys(errors).length) return true
    setFailure({ ok: false, error: "Check the dates in the timeline." })
    const firstRow = timeline.find((draft) => errors[draft.key])
    const target = firstRow
      ? document.getElementById(`timeline-date-${firstRow.key}`)
      : document.getElementById("timeline-title")
    target?.scrollIntoView({ block: "center" })
    target?.focus()
    return false
  }
  // Uploaded files still missing their text alternative. Older cases may
  // have some; they must be described before the edit can be saved.
  const undescribed = evidence.filter(
    (item) => item.status === "done" && !item.description?.trim(),
  ).length

  const unchanged =
    existing !== undefined &&
    notes.trim() === existing.statement.trim() &&
    timelineDraftsKey(timelineRows()) ===
      timelineDraftsKey(existing.events ?? []) &&
    evidenceKey(evidencePayload()) ===
      evidenceKey(
        existing.evidence.map((item) => ({
          label: item.label,
          description: item.description,
          source: item.source,
          fileId: item.file?.id,
        })),
      )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (uploading) return
    // Inline errors instead of the browser's bubbles: they stay on screen,
    // match the report form, and are tied to their fields for screen readers.
    const errors: CaseFieldErrors = {}
    if (!existing) {
      const reviewUrl = String(data.get("reviewUrl") ?? "").trim()
      if (!reviewUrl) errors.reviewUrl = "Paste the link to the review."
      else if (!isWebLink(reviewUrl))
        errors.reviewUrl = "Paste the full link, starting with https://"
      if (!String(data.get("reviewer") ?? "").trim())
        errors.reviewer = `Add the reviewer’s name or username as it shows on ${platform}.`
      if (!rating) errors.rating = "Choose the star rating the customer gave."
      if (!String(data.get("review") ?? "").trim())
        errors.review = "Paste the review text."
    }
    if (!notes.trim()) errors.statement = "Write your side of what happened."
    setFieldErrors(errors)
    if (Object.keys(errors).length) {
      setFailure(null)
      // Focus the summary at the top: it says how many answers need
      // attention and links to each one.
      requestAnimationFrame(() => {
        errorSummaryRef.current?.scrollIntoView({ block: "start" })
        errorSummaryRef.current?.focus({ preventScroll: true })
      })
      return
    }
    if (toCheck.length) {
      setReviewingKey(toCheck[0].key)
      return
    }
    if (existing) {
      if (unchanged) {
        setFailure({ ok: false, error: "Nothing has changed yet." })
        return
      }
      if (!checkTimeline()) return
      setPending(true)
      setFailure(null)
      const result = await onPublish({
        slug: existing.slug,
        statement: notes,
        toneEdited: fixesInText,
        evidence: evidencePayload(),
        events: timelineRows(),
        editReason,
      })
      // On success the page navigates away; stay locked until it does.
      if (!result) {
        removeCaseDraft(draftKey)
        setOpening(true)
        return
      }
      setPending(false)
      setFailure(result)
      return
    }
    if (!checkTimeline()) return
    setPending(true)
    setFailure(null)
    const result = await onPublish({
      platform,
      rating,
      reviewUrl: String(data.get("reviewUrl") ?? ""),
      reviewer: String(data.get("reviewer") ?? ""),
      review: String(data.get("review") ?? ""),
      statement: notes,
      toneEdited: fixesInText,
      evidence: evidencePayload(),
      events: timelineRows(),
      timeline: `Published ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
    })
    // On success the page navigates away; stay locked until it does.
    if (!result) {
      removeCaseDraft(draftKey)
      setOpening(true)
      return
    }
    setPending(false)
    setFailure(result)
  }

  // Save as the owner types (debounced). Files still waiting for their
  // privacy check can't be kept, so only finished uploads and named records go
  // in. An empty new form, or an edit with no changes, keeps no draft.
  useEffect(() => {
    if (!draftReady.current || pending || opening) return
    const timer = window.setTimeout(() => {
      const form = formRef.current
      const value = (name: string) => {
        const field = form?.elements.namedItem(name)
        return field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
          ? field.value
          : ""
      }
      const keptEvidence = evidence
        .filter((item) => !item.status || (item.status === "done" && item.file))
        .map(({ source: _source, previewUrl: _preview, error: _error, ...item }) => ({
          ...item,
          previewUrl: item.file?.type.startsWith("image/") ? item.file.url : undefined,
        }))
      const draft = {
        base: draftBase,
        platform,
        rating,
        reviewUrl: value("reviewUrl"),
        reviewer: value("reviewer"),
        review: value("review"),
        statement: notes,
        evidence: keptEvidence,
        timeline,
        editReason,
      }
      const empty = existing
        ? unchanged && !editReason.trim()
        : !draft.reviewUrl.trim() &&
          !draft.reviewer.trim() &&
          !draft.review.trim() &&
          !notes.trim() &&
          !rating &&
          !keptEvidence.length &&
          timeline.every((row) => !row.date && !row.note.trim())
      if (empty) {
        removeCaseDraft(draftKey)
        setSavedAt(null)
      } else {
        setSavedAt(writeCaseDraft(draftKey, draft))
      }
    }, 600)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [platform, rating, notes, evidence, timeline, editReason, inputTick, pending, opening])

  // Files picked but not yet checked live only in this tab. Warn before a
  // link or a closed tab throws them away.
  const unsavedFiles = toCheck.length > 0 || uploading
  useEffect(() => {
    if (!unsavedFiles || opening) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (skipLeaveWarning.current) return
      event.preventDefault()
      event.returnValue = ""
    }
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]")
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return
      const leave = window.confirm(
        "Leave this page? Files you haven’t checked yet aren’t kept in your draft.",
      )
      if (!leave) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [unsavedFiles, opening])

  return (
    <main className="builder-page">
      <div className="builder-shell">
        <div className="builder-top">
          <a
            className="back-link"
            href={
              existing?.unpublished
                ? "/#business-profile"
                : existing
                  ? `/cases/${existing.slug}`
                  : "/#home"
            }
          >
            <ArrowLeft size={iconSize.sm} />{" "}
            {existing?.unpublished
              ? "Back to your cases"
              : existing
                ? "Back to the case"
                : "Back to home"}
          </a>
          <div className="publishing-as">
            <span>{existing ? "Editing as" : "Publishing as"}</span>
            <strong>
              <Store size={iconSize.sm} aria-hidden="true" /> {profile.name}
            </strong>
            <a href="/#setup-profile">Edit profile</a>
          </div>
        </div>
        <div className="builder-heading">
          {existing ? (
            <div>
              <h1>Correct your side of this case.</h1>
              <p>
                Readers will see “Updated” with today’s date, and the version
                they saw before stays public under “Earlier versions.”
              </p>
            </div>
          ) : (
            <div>
              <h1>Write down what happened. Back it up with records.</h1>
              <p>
                Stick to what you can verify. Add dates and name the records
                you have.
              </p>
            </div>
          )}
        </div>
        {existing?.unpublished && (
          <div className="unpublished-banner" role="status">
            <EyeOff size={iconSize.lg} aria-hidden="true" />
            <div>
              <strong>This case is unpublished.</strong>
              <span>
                Readers who open its link see “page not found”, and it isn’t
                listed anywhere. Your edits are saved but stay private until you
                publish again.
              </span>
              <Button
                variant="secondary"
                onClick={() => setUnpublished(false)}
                disabled={visibilityPending}
              >
                {visibilityPending ? "Publishing…" : "Publish again"}
              </Button>
            </div>
          </div>
        )}
        {restoredAt && (
          <div className="draft-banner" role="status">
            <div>
              <strong>We kept your draft.</strong>{" "}
              <span>
                Last saved {timeOf(restoredAt)} on this device. Files you
                hadn’t checked yet weren’t kept.
              </span>
            </div>
            {confirmDiscard ? (
              <div className="draft-actions">
                <span>Throw this draft away?</span>
                <Button variant="secondary" onClick={discardDraft}>
                  Yes, start over
                </Button>
                <Button variant="ghost" onClick={() => setConfirmDiscard(false)}>
                  Keep it
                </Button>
              </div>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>
                Start over
              </Button>
            )}
          </div>
        )}
        <form
          onSubmit={handleSubmit}
          className="builder-form"
          noValidate
          ref={formRef}
          onInput={(e) => {
            clearFieldError((e.target as HTMLInputElement).name)
            setInputTick((tick) => tick + 1)
          }}
        >
          <ErrorSummary
            ref={errorSummaryRef}
            formSelector=".builder-form"
            items={CASE_FIELD_ORDER.filter((name) => fieldErrors[name]).map(
              (name) => ({ name, message: fieldErrors[name] as string }),
            )}
          />
          {existing ? (
            <section className="form-section">
              <div className="section-number">1</div>
              <div className="section-content">
                <h2>The customer review</h2>
                <p className="locked-note">
                  <Lock size={iconSize.sm} aria-hidden="true" /> Locked after
                  publishing. This is the customer’s words, so only your side
                  can change. If it was pasted wrong, contact BothSides.
                </p>
                <div className="locked-review">
                  <div className="detail-meta">
                    <PlatformBadge platform={existing.platform} />
                    <Stars rating={existing.rating} showNumber />
                  </div>
                  <blockquote>“{existing.review}”</blockquote>
                  <span>{existing.reviewer}</span>
                </div>
              </div>
            </section>
          ) : (
          <section className="form-section">
            <div className="section-number">1</div>
            <div className="section-content">
              <h2>The customer review</h2>
              <p>Paste the review exactly as the customer posted it.</p>
              <p className="platform-question" id="platform-question">
                Where was this review posted?
              </p>
              <div
                className="platform-options"
                role="group"
                aria-labelledby="platform-question"
              >
                {(["Google", "Yelp", "Other"] as const).map((item) => (
                  <button
                    type="button"
                    aria-pressed={platform === item}
                    aria-describedby="platform-question"
                    aria-label={item === "Other" ? undefined : item}
                    className={`platform-chip${item === "Google" ? " google-chip" : item === "Yelp" ? " yelp-chip" : " other-chip"}${platform === item ? " active" : ""}`}
                    onClick={() => setPlatform(item)}
                    key={item}
                  >
                    {item === "Google" ? (
                      <>
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path
                            fill="currentColor"
                            d="M21.35 11.1H12v3.8h5.38c-.5 2.4-2.54 3.8-5.38 3.8a6.2 6.2 0 1 1 0-12.4c1.55 0 2.96.58 4.04 1.53l2.85-2.85A10.08 10.08 0 0 0 12 2a10 10 0 1 0 0 20c5.8 0 9.63-4.07 9.63-9.8 0-.66-.08-1.1-.28-1.1Z"
                          />
                        </svg>
                        <span>Google</span>
                      </>
                    ) : item === "Yelp" ? (
                      <>
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          focusable="false"
                        >
                          <path
                            fill="currentColor"
                            d="M11.2 2.2c-.1-.7.4-1.2 1.1-1.2h1.4c.7 0 1.2.6 1.1 1.3l-1.4 7c-.1.7-1 .9-1.4.4L8 4c-.4-.6 0-1.4.7-1.5l2.5-.3Zm3.8 8.1 5-2.2c.7-.3 1.4.2 1.5.9l.2 1.3c.1.7-.4 1.3-1.1 1.4l-5.3.7c-.7.1-1.1-.8-.3-2.1Zm0 3.7 4.5 2.8c.6.4.7 1.2.2 1.7l-1 1c-.5.5-1.3.4-1.7-.2l-3-4.2c-.4-.7.2-1.4 1-1.1Zm-2.8 1.2-.7 5.3c-.1.7-.8 1.2-1.5 1l-1.3-.4c-.7-.2-1-.9-.6-1.5l2.6-4.7c.4-.7 1.5-.5 1.5.3Zm-2.9-3-5.2-1.3c-.7-.2-1.1-.9-.8-1.6l.6-1.2c.3-.7 1.1-.9 1.7-.4L9.8 11c.6.5.3 1.5-.5 1.2Z"
                          />
                        </svg>
                        <span>Yelp</span>
                      </>
                    ) : (
                      <span>Other</span>
                    )}
                  </button>
                ))}
              </div>
              <div className="form-grid review-grid">
                <div className="full-span">
                  <Field
                    label={`Review link on ${platform}`}
                    hint="Paste the URL that opens this exact review."
                  >
                    <div className="input-with-icon">
                      <Link2 size={iconSize.md} />
                      <input
                        name="reviewUrl"
                        required
                        type="url"
                        autoComplete="url"
                        placeholder="https://…"
                        {...invalid("reviewUrl")}
                      />
                    </div>
                    <FieldError id="reviewUrl-error" message={fieldErrors.reviewUrl} />
                  </Field>
                </div>
                <Field
                  label="Reviewer name or username"
                  hint="Readers see a short form, like “Dana K.”, never the full name."
                >
                  <input
                    name="reviewer"
                    required
                    autoComplete="off"
                    placeholder="e.g. J. Daniels"
                    {...invalid("reviewer")}
                  />
                  <FieldError id="reviewer-error" message={fieldErrors.reviewer} />
                </Field>
                {/* Not a <label>: clicking a label's text would pick the
                    first star for the owner. */}
                <div className="field">
                  <span className="field-label" id="rating-label">
                    Star rating
                  </span>
                  <RatingPicker
                    value={rating}
                    onChange={(value) => {
                      setRating(value)
                      clearFieldError("rating")
                    }}
                    labelledBy="rating-label"
                    error={fieldErrors.rating}
                  />
                  <FieldError id="rating-error" message={fieldErrors.rating} />
                </div>
                <div className="full-span">
                  <Field label="Full review">
                    <textarea
                      name="review"
                      required
                      autoComplete="off"
                      rows={5}
                      placeholder="Paste the full review..."
                      {...invalid("review")}
                    />
                    <FieldError id="review-error" message={fieldErrors.review} />
                  </Field>
                </div>
              </div>
            </div>
          </section>
          )}

          <section className="form-section">
            <div className="section-number">2</div>
            <div className="section-content">
              <h2>What happened</h2>
              <p>
                Start with rough notes. Write down what the customer agreed to,
                what your team did, and when it happened.
              </p>
              <Field label="Your statement">
                <textarea
                  required
                  name="statement"
                  autoComplete="off"
                  rows={8}
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value)
                  }}
                  placeholder={
                    "Write rough notes here.\n\nWhat did the customer agree to?\nWhat did your team do?\nWhich records back this up?"
                  }
                  {...invalid("statement")}
                />
                <FieldError id="statement-error" message={fieldErrors.statement} />
              </Field>
              {/* Always mounted, so screen readers hear the count when the
                  check opens and whenever it changes, not the whole list on
                  every keystroke. */}
              <p className="visually-hidden" role="status">
                {checked ? checkSummary : ""}
              </p>
              {!checked ? (
                <div className="ai-row">
                  <button
                    type="button"
                    className="soft-button"
                    onClick={() => {
                      setChecked(true)
                      // The button is replaced by the results, so move focus
                      // to their summary instead of losing it to the page.
                      requestAnimationFrame(() => checkSummaryRef.current?.focus())
                    }}
                    disabled={!notes.trim()}
                  >
                    <ListChecks size={iconSize.sm} /> Check my statement
                  </button>
                  <span>
                    Flags insults, guesses about motive, private details, and
                    missing dates. It never rewrites your account.
                  </span>
                </div>
              ) : (
                <div className="statement-check">
                  <div className="check-summary">
                    <strong ref={checkSummaryRef} tabIndex={-1}>
                      {checkSummary}
                    </strong>
                    <span>
                      {issues.length === 0 && notes.trim()
                        ? "Read it once more as a stranger would, then publish."
                        : "This updates as you edit."}
                    </span>
                  </div>
                  {issues.length > 0 && (
                    <ul className="check-list">
                      {issues.map((issue) => (
                        <li key={issue.kind} className={`check-${issue.severity}`}>
                          <span className="check-tag">
                            {issue.severity === "fix" ? "Fix" : "Consider"}
                          </span>
                          <div>
                            <strong>{issue.title}</strong>
                            <p>{issue.advice}</p>
                            {issue.matches.length > 0 && (
                              <div className="check-matches">
                                {issue.matches.map((match) => (
                                  <mark key={match}>{match}</mark>
                                ))}
                              </div>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                  {previewingFixes && notes.trim() ? (
                    <div className="tone-preview" role="region" aria-labelledby="tone-preview-title">
                      <div className="tone-preview-head">
                        <strong id="tone-preview-title">Tone fixes, before you apply them</strong>
                        <span>
                          Struck through is what goes. Underlined is what
                          replaces it. Your words stay the same.
                        </span>
                      </div>
                      {fixKinds.length > 1 && (
                        <fieldset className="tone-kinds">
                          <legend className="visually-hidden">Which fixes to apply</legend>
                          {fixKinds.map(({ kind, label }) => (
                            <label key={kind}>
                              <input
                                type="checkbox"
                                checked={fixOptions[kind]}
                                onChange={(e) =>
                                  setFixOptions((current) => ({ ...current, [kind]: e.target.checked }))
                                }
                              />
                              {label}
                            </label>
                          ))}
                        </fieldset>
                      )}
                      <p className="tone-diff" aria-live="polite">
                        {proposedChanges === 0
                          ? notes
                          : diff.map((part, i) =>
                              part.kind === "same" ? (
                                <span key={i}>{part.text}</span>
                              ) : part.kind === "removed" ? (
                                <del key={i}>
                                  <span className="visually-hidden">removed: </span>
                                  {/* A removed line break has no width; show it. */}
                                  {part.text.split("\n").map((piece, j) => (
                                    <Fragment key={j}>
                                      {j > 0 && (
                                        <span className="tone-break" aria-label="line break">
                                          ↵
                                        </span>
                                      )}
                                      {piece}
                                    </Fragment>
                                  ))}
                                </del>
                              ) : (
                                <ins key={i}>
                                  <span className="visually-hidden">added: </span>
                                  {part.text}
                                </ins>
                              ),
                            )}
                      </p>
                      <div className="tone-preview-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-small"
                          onClick={applyFixes}
                          disabled={proposedChanges === 0}
                        >
                          {proposedChanges === 0
                            ? "Nothing selected"
                            : `Apply ${proposedChanges} ${proposedChanges === 1 ? "change" : "changes"}`}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-small"
                          onClick={() => setPreviewingFixes(false)}
                        >
                          Keep mine
                        </button>
                      </div>
                      <span className="tone-preview-note">
                        If you apply these, your case page will say the
                        statement was edited for tone.
                      </span>
                    </div>
                  ) : (
                    <div className="check-actions">
                      {fixesInText && (
                        <button type="button" className="soft-button" onClick={undoFixes}>
                          <RotateCcw size={iconSize.sm} /> Undo tone fixes
                        </button>
                      )}
                      {tidyAll.text !== notes && notes.trim() && (
                        <button
                          type="button"
                          className="soft-button"
                          onClick={() => {
                            setFixOptions(allToneFixes)
                            setPreviewingFixes(true)
                          }}
                        >
                          <Eye size={iconSize.sm} /> {fixesInText ? "Preview more fixes" : "Preview tone fixes"}
                        </button>
                      )}
                      <span>
                        {tidyAll.blocked
                          ? "Nothing here can be fixed automatically without changing a word. Edit the flagged words yourself."
                          : fixesInText
                            ? "Capitals and punctuation fixed. Your words are unchanged. Undo still works while you keep editing. Your case page will say the statement was edited for tone."
                            : tidyAll.text !== notes && notes.trim()
                              ? "Tones down shouting and exclamation marks, and turns bullet points into sentences. You’ll see every change before anything is applied."
                              : ""}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="form-section">
            <div className="section-number">3</div>
            <div className="section-content">
              <h2>Records that back this up</h2>
              <p>
                Upload the records that support your statement. Anyone with
                the link can open every file you attach, so you’ll check each
                one for private details, and black them out, before it
                uploads.
              </p>
              <label
                className={`evidence-dropzone${dragging ? " dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setDragging(false)
                  addFiles(e.dataTransfer.files)
                }}
              >
                <input
                  id="evidence-file-input"
                  type="file"
                  multiple
                  accept={EVIDENCE_ACCEPT}
                  className="sr-only"
                  aria-describedby="evidence-file-rules"
                  onChange={(e) => {
                    if (e.target.files) addFiles(e.target.files)
                    e.target.value = ""
                  }}
                />
                <Upload size={iconSize.lg} aria-hidden="true" />
                <strong>
                  Drop files here or <u>choose files</u>
                </strong>
                <span id="evidence-file-rules">
                  PDF, PNG, JPG, or WebP. PDFs up to 4 MB; large photos are
                  resized for you. Up to {EVIDENCE_MAX_FILES} files per case.
                </span>
              </label>
              {(fileErrors.length > 0 || needsSignIn) && (
                <ul className="evidence-errors" role="alert">
                  {fileErrors.map((message) => (
                    <li key={message}>
                      <AlertCircle size={iconSize.sm} aria-hidden="true" />
                      {message}
                    </li>
                  ))}
                  {needsSignIn && (
                    <li>
                      <AlertCircle size={iconSize.sm} aria-hidden="true" />
                      <span>
                        Your sign-in expired.{" "}
                        <a
                          href={signInHref(
                            editing ? "business-profile" : "new-case",
                          )}
                        >
                          Sign in again
                        </a>
                        , then add your files.
                      </span>
                    </li>
                  )}
                </ul>
              )}
              {evidence.length > 0 && (
                <ul className="evidence-records" aria-label="Records on this case">
                  {evidence.map((item) => (
                    <li
                      key={item.key}
                      className={
                        item.status === "error"
                          ? "upload-error"
                          : item.status === "review"
                            ? "needs-check"
                            : item.status
                            ? "has-file"
                            : "no-file"
                      }
                    >
                      <div className="evidence-thumb" aria-hidden="true">
                        {item.status === "uploading" ? (
                          <LoaderCircle size={iconSize.md} className="spin" />
                        ) : item.previewUrl ? (
                          // Local preview of the picked file (blob: URL).
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.previewUrl} alt="" />
                        ) : (
                          <FileText size={iconSize.md} />
                        )}
                      </div>
                      <div className="evidence-fields">
                        <input
                          value={item.label}
                          maxLength={200}
                          aria-label={
                            item.localName
                              ? `Record name for ${item.localName}`
                              : "Record name"
                          }
                          onChange={(e) =>
                            renameEvidence(item.key, e.target.value)
                          }
                        />
                        <span aria-live="polite">
                          {item.status === "review" ? (
                            <>
                              <EyeOff size={iconSize.xs} aria-hidden="true" />
                              Not uploaded. Check it for private details first.
                              <button
                                id={`check-file-${item.key}`}
                                type="button"
                                className="retry-link"
                                onClick={() => setReviewingKey(item.key)}
                              >
                                Check file
                              </button>
                            </>
                          ) : item.status === "uploading" ? (
                            <>Uploading {item.localName}…</>
                          ) : item.status === "error" ? (
                            <>
                              <AlertCircle size={iconSize.xs} aria-hidden="true" />
                              {item.error}
                              {item.source && (
                                <button
                                  type="button"
                                  className="retry-link"
                                  onClick={() => void startUpload(item)}
                                >
                                  Try again
                                </button>
                              )}
                            </>
                          ) : item.status === "done" ? (
                            <>
                              <FileCheck2 size={iconSize.xs} aria-hidden="true" />
                              {item.localName} ·{" "}
                              {formatBytes(item.file?.size ?? item.localSize ?? 0)}
                              {item.blackedOut
                                ? ` · ${item.blackedOut} ${item.blackedOut === 1 ? "area" : "areas"} blacked out`
                                : ""}
                            </>
                          ) : (
                            <>
                              <AlertCircle size={iconSize.xs} aria-hidden="true" />
                              No file. Readers will see the name only.
                            </>
                          )}
                        </span>
                        {item.status && (
                          <EvidenceDescriptionField
                            itemKey={item.key}
                            value={item.description ?? ""}
                            onChange={(description) =>
                              patchEvidence(item.key, { description })
                            }
                            fileId={
                              aiDescriptions && item.status === "done"
                                ? item.file?.id
                                : undefined
                            }
                            required={item.status === "done"}
                          />
                        )}
                        <label className="evidence-source">
                          <span>Who made this record?</span>
                          <select
                            required
                            value={item.provenance ?? ""}
                            aria-describedby={`source-hint-${item.key}`}
                            onChange={(e) =>
                              patchEvidence(item.key, {
                                provenance: isEvidenceSource(e.target.value)
                                  ? e.target.value
                                  : undefined,
                              })
                            }
                          >
                            <option value="" disabled>
                              Choose one
                            </option>
                            {EVIDENCE_SOURCES.map((value) => (
                              <option key={value} value={value}>
                                {EVIDENCE_SOURCE_LABELS[value].option}
                              </option>
                            ))}
                          </select>
                          <span
                            id={`source-hint-${item.key}`}
                            className="field-hint"
                          >
                            {item.provenance
                              ? item.provenance === "owner"
                                ? `${EVIDENCE_SOURCE_LABELS.owner.hint}. Readers see “Owner-written”.`
                                : `${EVIDENCE_SOURCE_LABELS[item.provenance].hint}. Readers see “Business says: ${item.provenance === "customer" ? "customer-signed" : "third-party"}”, marked ${item.status ? "unconfirmed" : "not shown"}${item.provenance === "customer" && item.status ? " until the reviewer confirms it" : ""}.`
                              : "Readers see this next to the record."}
                          </span>
                        </label>
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${item.label || "record"}`}
                        onClick={() => removeEvidence(item.key)}
                      >
                        <X size={iconSize.sm} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <details className="evidence-name-only">
                <summary>Can’t upload a record? Name it instead</summary>
                <div className="evidence-entry">
                  <FileText size={iconSize.lg} aria-hidden="true" />
                  <input
                    value={evidenceInput}
                    name="evidence"
                    aria-label="Record name"
                    autoComplete="off"
                    maxLength={200}
                    onChange={(e) => setEvidenceInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        addEvidence()
                      }
                    }}
                    placeholder="Example: Security camera log"
                  />
                  <Button type="button" variant="secondary" onClick={addEvidence}>
                    Add record
                  </Button>
                </div>
              </details>
              <div className="evidence-preview" aria-live="polite">
                <span>Readers will see</span>
                <EvidenceBadge
                  evidence={evidence
                    .filter((item) => item.status !== "error")
                    .map((item) => ({ file: item.status ? true : undefined }))}
                />
                <p>
                  This label describes what you shared. BothSides doesn’t
                  review your files, so readers judge them for themselves.
                </p>
              </div>
            </div>
</section>
          <section className="form-section" aria-labelledby="timeline-title">
            <div className="section-number">4</div>
            <div className="section-content">
              <h2 id="timeline-title" tabIndex={-1}>When it happened</h2>
              <p>
                {timelineRequired
                  ? "Add the date of the service and the date the review was posted. If you don’t remember the exact day, choose the month. A month that’s right is better than a day that’s wrong."
                  : "This case was published before BothSides asked for dates. Adding them is optional. Once you add one, the service and review dates are both needed."}{" "}
                BothSides adds the date you publish, so readers see when you
                responded.
              </p>
              <TimelineEditor
                drafts={timeline}
                onChange={updateTimeline}
                records={timelineRecords}
                errors={timelineErrors}
                required={timelineRequired}
              />
            </div>
          </section>
          {editing && (
            <section className="edit-reason">
              <label className="field">
                <span className="field-label">
                  Reason for this edit <span>(optional)</span>
                </span>
                <input
                  name="editReason"
                  value={editReason}
                  maxLength={EDIT_REASON_MAX}
                  onChange={(event) => setEditReason(event.target.value)}
                  placeholder="For example: Corrected the date of the visit."
                  aria-describedby="edit-reason-hint"
                />
                <span id="edit-reason-hint" className="field-hint">
                  Shown publicly next to the earlier version, as your words.
                  One plain sentence helps readers trust the change.{" "}
                  {editReason.length > EDIT_REASON_MAX - 40 &&
                    `${EDIT_REASON_MAX - editReason.length} characters left.`}
                </span>
              </label>
            </section>
          )}
          <div className="publish-bar">
            <div>
              <ShieldCheck size={iconSize.lg} />
              <span>
                <strong>
                  {editing ? "Save your changes?" : "Ready to publish?"}
                </strong>{" "}
                {undescribed
                  ? `${undescribed} ${undescribed === 1 ? "file needs a description" : "files need descriptions"} first, so readers who can’t see ${undescribed === 1 ? "it" : "them"} know what ${undescribed === 1 ? "it shows" : "they show"}.`
                  : mustFix
                  ? `Your statement has ${mustFix} flagged ${mustFix === 1 ? "problem" : "problems"}. Fix ${mustFix === 1 ? "it" : "them"} first so readers take it seriously.`
                  : editing
                    ? "Your link stays the same. Readers will see the case was updated and can open the earlier version, including any records you remove."
                    : "Anyone with the link can read the review and your statement, and open the files you attached."}
              </span>
            </div>
            <Button
              type="submit"
              onClick={(event) => {
                // Unchecked files come first, before form validation.
                if (toCheck.length) {
                  event.preventDefault()
                  setReviewingKey(toCheck[0].key)
                }
              }}
              disabled={pending || uploading}
              aria-busy={pending || uploading}
            >
              {toCheck.length
                ? `Check ${toCheck.length} ${toCheck.length === 1 ? "file" : "files"} first`
                : uploading
                ? "Waiting for uploads…"
                : opening
                  ? editing
                    ? "Saved. Opening your case…"
                    : "Published. Opening your case…"
                  : pending
                  ? editing
                    ? "Saving…"
                    : "Publishing…"
                  : editing
                    ? "Save changes"
                    : "Publish case and get link"}{" "}
              <ArrowRight size={iconSize.sm} />
            </Button>
            <p className="draft-status">
              {savedAt
                ? `Draft saved on this device at ${timeOf(savedAt)}.`
                : "Your draft saves on this device as you type."}
            </p>
            <span className="sr-only" role="status">
              {opening
                ? editing
                  ? "Changes saved. Opening your case."
                  : "Case published. Opening your case."
                : ""}
            </span>
          </div>
          <FormError
            result={failure}
            next={editing ? "business-profile" : "new-case"}
          />
        </form>
        {existing && onSetUnpublished && !existing.unpublished && (
          <section className="takedown-section" aria-labelledby="takedown-title">
            <h2 id="takedown-title">Take this case down</h2>
            <p>
              Unpublishing hides the case from everyone else: its link shows
              “page not found” and it leaves the public list. You can publish it
              again from here at any time, with the same link. BothSides keeps
              a copy for moderation.
            </p>
            {confirmUnpublish ? (
              <div className="draft-actions">
                <span>Unpublish now? Anyone who follows your link will see “page not found”.</span>
                <Button
                  variant="secondary"
                  onClick={() => setUnpublished(true)}
                  disabled={visibilityPending}
                >
                  {visibilityPending ? "Unpublishing…" : "Yes, unpublish"}
                </Button>
                <Button variant="ghost" onClick={() => setConfirmUnpublish(false)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button variant="secondary" onClick={() => setConfirmUnpublish(true)}>
                <EyeOff size={iconSize.sm} aria-hidden="true" /> Unpublish this case
              </Button>
            )}
          </section>
        )}
        <FormError result={visibilityFailure} next="business-profile" />
        {reviewing?.source && (
          <EvidenceReview
            key={reviewing.key}
            file={reviewing.source}
            position={toCheck.indexOf(reviewing) + 1}
            total={toCheck.length}
            onApprove={(prepared, blackedOut) =>
              approveFile(reviewing, prepared, blackedOut)
            }
            onDiscard={() => discardFile(reviewing.key)}
            onLater={() => closeCheck(reviewing.key)}
          />
        )}
      </div>
    </main>
  )
}

/**
 * Who made a record. Owner-written is a plain fact about the business's own
 * work. Anything stronger is the business's claim, so the claim leads and
 * the status follows: unconfirmed until the verified reviewer answers, and
 * "not shown" when there's no file for anyone to check.
 */
function provenanceOf(record: Pick<EvidenceItem, "source" | "file" | "check">) {
  const { source, file, check } = record
  if (!source) return { tone: "unknown", claim: "Source not stated", status: "" }
  if (source === "owner") return { tone: "owner", claim: "Owner-written", status: "" }
  const kind = source === "customer" ? "customer-signed" : "third-party"
  if (!file) return { tone: "unchecked", claim: `Business says: ${kind}`, status: "not shown" }
  if (source === "customer" && check === "confirmed") {
    return { tone: "confirmed", claim: "Customer-signed", status: "confirmed by the reviewer" }
  }
  if (source === "customer" && check === "disputed") {
    return {
      tone: "disputed",
      claim: `Business says: ${kind}`,
      status: "the reviewer says they didn’t sign it",
    }
  }
  return { tone: "unchecked", claim: `Business says: ${kind}`, status: "unconfirmed" }
}

function SourceChip({ record }: { record: EvidenceItem }) {
  const { tone, claim, status } = provenanceOf(record)
  return (
    <span className={`source-chip source-${tone}`}>
      {claim}
      {status && <span className="source-status"> · {status}</span>}
    </span>
  )
}

/** Case-level roll-up, so the evidence mix is visible before the list. */
function provenanceSummary(evidence: EvidenceItem[]) {
  if (!evidence.length) return ""
  const outside = evidence.filter(
    (record) => record.source === "customer" || record.source === "third-party",
  ).length
  const confirmed = evidence.filter((record) => record.check === "confirmed").length
  const disputed = evidence.filter((record) => record.check === "disputed").length
  const parts = [
    outside === 0
      ? "None of the records is from the customer or a third party"
      : `The business says ${outside} of ${evidence.length} ${evidence.length === 1 ? "record is" : "records are"} from the customer or a third party`,
  ]
  if (confirmed) parts.push(`${confirmed} confirmed by the reviewer`)
  if (disputed) parts.push(`${disputed} disputed by the reviewer`)
  return `${parts.join(". ")}.`
}

/**
 * Owner-only: cases published before descriptions were required can have
 * files with no text alternative. Readers see "The business didn't describe
 * this file", so tell the owner and send them to the edit form.
 */
function DescribeFilesNudge({ item }: { item: CaseFile }) {
  const missing = item.evidence.filter(
    (record) => record.file && !record.description?.trim(),
  ).length
  if (!missing || !item.slug) return null
  return (
    <div className="notice owner-describe-nudge" role="status">
      <AlertCircle size={iconSize.lg} aria-hidden="true" />
      <div>
        <strong>
          {missing === 1
            ? "1 file on this case has no description"
            : `${missing} files on this case have no description`}
        </strong>
        <span>
          People who use screen readers hear only the record’s name. Only you
          see this note.
        </span>
        <a
          className="text-link"
          href={`/#edit-case?slug=${encodeURIComponent(item.slug)}`}
        >
          Describe {missing === 1 ? "it" : "them"}
        </a>
      </div>
    </div>
  )
}

function EvidenceRecord({
  record,
  anchored = false,
}: {
  record: EvidenceItem
  /** Give the row an id, so a timeline date can link to it. */
  anchored?: boolean
}) {
  const file = record.file
  const anchorId = anchored ? `record-${record.id}` : undefined
  if (!file && record.removed) {
    return (
      <li className="record-row no-file removed" id={anchorId}>
        <div className="evidence-thumb" aria-hidden="true">
          <EyeOff size={iconSize.md} />
        </div>
        <div>
          <strong>{record.label}</strong>
          <SourceChip record={record} />
          <span>File removed by BothSides after a report.</span>
        </div>
      </li>
    )
  }
  if (!file) {
    return (
      <li className="record-row no-file" id={anchorId}>
        <div className="evidence-thumb" aria-hidden="true">
          <FileText size={iconSize.md} />
        </div>
        <div>
          <strong>{record.label}</strong>
          <SourceChip record={record} />
          <span>Named by the business. No file attached.</span>
        </div>
      </li>
    )
  }
  const isImage = file.type.startsWith("image/")
  const kind = file.type === "application/pdf" ? "PDF" : "Image"
  // The owner's description is the file's text alternative. It sits next to
  // the file as visible text, so the thumbnail stays decorative (alt="")
  // and screen readers don't hear it twice.
  const descriptionId = `record-desc-${record.id}`
  return (
    <li className="record-row has-file" id={anchorId}>
      <div className="evidence-thumb" aria-hidden="true">
        {isImage ? (
          <Image src={file.url} alt="" width={96} height={96} />
        ) : (
          <FileCheck2 size={iconSize.md} />
        )}
      </div>
      <div>
        <strong>{record.label}</strong>
        <SourceChip record={record} />
        {record.description ? (
          <p className="record-description" id={descriptionId}>
            <span className="sr-only">What this {kind.toLowerCase()} shows: </span>
            {record.description}
          </p>
        ) : (
          <p className="record-description is-missing" id={descriptionId}>
            The business didn’t describe this file.
          </p>
        )}
        <span>
          {kind} ·{" "}
          {formatBytes(file.size)}
          {file.sha256 && (
            <>
              {" · "}
              <abbr title={`SHA-256 fingerprint: ${file.sha256}`}>
                ID {file.sha256.slice(0, 12)}
              </abbr>
            </>
          )}
        </span>
      </div>
      <a
        className="record-open"
        href={file.url}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${record.label} (${kind}) in a new tab`}
        aria-describedby={descriptionId}
      >
        Open <ExternalLink size={iconSize.xs} aria-hidden="true" />
      </a>
    </li>
  )
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value)
  } catch {
    const input = document.createElement("textarea")
    input.value = value
    document.body.appendChild(input)
    input.select()
    document.execCommand("copy")
    input.remove()
  }
}

/**
 * Owner-only panel: the public link and a ready-to-paste reply for the review
 * platform. Shown at the top of the case right after publishing, and whenever
 * the owner comes back to one of their own cases.
 */
function OwnerShareCard({
  item,
  justPublished,
}: {
  item: CaseFile
  justPublished: boolean
}) {
  const [copied, setCopied] = useState("")
  const [origin, setOrigin] = useState("")
  const [reply, setReply] = useState("")
  const [edited, setEdited] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const link = origin ? `${origin}${caseHref(item)}` : ""
  const suggested = link ? suggestedReply(item, link) : ""
  const rules = platformReplyRules[item.platform]
  const platformName = item.platform === "Other" ? "the review site" : item.platform

  useEffect(() => setOrigin(window.location.origin), [])
  useEffect(() => {
    if (!edited) setReply(suggested)
  }, [suggested, edited])
  useEffect(() => {
    // Move focus to the success message so screen readers announce it.
    if (justPublished) headingRef.current?.focus()
  }, [justPublished])

  const issues = link ? checkReply(reply, link, item.platform) : []
  const copy = async (value: string, label: "link" | "reply") => {
    await copyText(value)
    if (label === "link") {
      trackEvent("Case link copied", { platform: item.platform })
    } else {
      trackEvent("Case reply copied", { platform: item.platform, edited })
    }
    setCopied(label)
    window.setTimeout(() => setCopied(""), 1800)
  }

  return (
    <section
      className={`owner-share ${justPublished ? "is-new" : ""}`}
      aria-labelledby="owner-share-title"
    >
      <div className="owner-share-heading">
        <div className="share-icon">
          {justPublished ? <Check /> : <Link2 />}
        </div>
        <div>
          <span className="owner-only">Only you see this</span>
          <h2 id="owner-share-title" ref={headingRef} tabIndex={-1}>
            {justPublished ? "Your case is live" : "Share your side"}
          </h2>
          <p>
            Reply to the review on {platformName} with this link so readers can
            see both sides.
          </p>
        </div>
      </div>

      <div className="share-field">
        <label htmlFor="case-link">Public link</label>
        <div className="share-link-row">
          <input
            id="case-link"
            readOnly
            value={link}
            onFocus={(event) => event.currentTarget.select()}
          />
          <Button
            variant="secondary"
            onClick={() => copy(link, "link")}
            disabled={!link}
          >
            <StateIcon
              active={copied === "link"}
              idle={<Clipboard size={iconSize.sm} />}
              activeIcon={<Check size={iconSize.sm} />}
            />
            {copied === "link" ? "Copied" : "Copy link"}
          </Button>
        </div>
      </div>

      <div className="share-field">
        <div className="share-label-row">
          <label htmlFor="case-reply">Reply for {platformName}</label>
          {edited && (
            <button
              type="button"
              className="text-button"
              onClick={() => setEdited(false)}
            >
              <RotateCcw size={iconSize.xs} aria-hidden="true" /> Use suggested
            </button>
          )}
        </div>
        <textarea
          id="case-reply"
          rows={7}
          value={reply}
          onChange={(event) => {
            setEdited(true)
            setReply(event.target.value)
          }}
          aria-describedby="case-reply-help"
        />
        <div id="case-reply-help" className="share-help">
          <span>
            Calm, thanks the reviewer, doesn’t name them or argue. Edit it to
            sound like you.
          </span>
          <span
            className={reply.length > rules.limit ? "over" : ""}
          >
            {reply.length.toLocaleString("en-US")} /{" "}
            {rules.limit.toLocaleString("en-US")}
          </span>
        </div>
        {issues.length > 0 && (
          <ul className="share-issues" role="status">
            {issues.map((issue) => (
              <li key={issue.id}>
                <AlertCircle size={iconSize.xs} aria-hidden="true" />
                {issue.message}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="share-actions">
        <Button
          onClick={() => copy(reply, "reply")}
          disabled={!link || !reply.trim()}
        >
          <StateIcon
            active={copied === "reply"}
            idle={<Clipboard size={iconSize.sm} />}
            activeIcon={<Check size={iconSize.sm} />}
          />
          {copied === "reply" ? "Reply copied" : "Copy reply"}
        </Button>
        {item.reviewUrl && (
          <a
            className="btn btn-secondary"
            href={item.reviewUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open the review on {platformName}{" "}
            <ExternalLink size={iconSize.sm} aria-hidden="true" />
          </a>
        )}
      </div>
      <p className="share-where">{rules.where}</p>
      <span className="sr-only" aria-live="polite">
        {copied === "link" ? "Link copied" : copied === "reply" ? "Reply copied" : ""}
      </span>
    </section>
  )
}

type VersionField = "review" | "statement" | "timeline" | "records"

/** Which parts a reader would see differ between two versions. */
function changedParts(
  older: CaseRevision,
  newer: CaseRevision | CaseFile,
): VersionField[] {
  const parts: VersionField[] = []
  if (
    older.review !== newer.review ||
    older.reviewer !== newer.reviewer ||
    older.rating !== newer.rating ||
    older.platform !== newer.platform ||
    (older.reviewUrl ?? "") !== (newer.reviewUrl ?? "")
  ) {
    parts.push("review")
  }
  if (older.statement !== newer.statement) parts.push("statement")
  if (
    timelineDraftsKey(older.events ?? []) !==
    timelineDraftsKey(newer.events ?? [])
  ) {
    parts.push("timeline")
  }
  const records = (items: EvidenceItem[]) =>
    JSON.stringify(
      items.map((item) => [
        item.label,
        item.description ?? null,
        item.file?.id ?? null,
      ]),
    )
  if (records(older.evidence) !== records(newer.evidence)) parts.push("records")
  return parts
}

const partLabels: Record<VersionField, string> = {
  review: "Customer review (changed by BothSides)",
  statement: "Statement",
  timeline: "Dates",
  records: "Records",
}

/**
 * Public edit history. Shown to everyone, so a link shared in a review reply
 * can't be quietly rewritten after people read it.
 */
function CaseHistory({ item }: { item: CaseFile }) {
  const revisions = item.revisions ?? []
  if (!revisions.length) return null
  return (
    <section className="case-history" aria-labelledby="case-history-title">
      <div className="case-history-heading">
        <History size={iconSize.lg} aria-hidden="true" />
        <div>
          <h2 id="case-history-title">
            Earlier versions ({revisions.length})
          </h2>
          <p>
            The business edited this case after publishing it. Every earlier
            version stays here, unchanged, so you can see what was changed.
          </p>
        </div>
      </div>
      <ol>
        {revisions.map((revision, index) => {
          const newer = index === 0 ? item : revisions[index - 1]
          const parts = changedParts(revision, newer)
          return (
            <li key={revision.id}>
              <details>
                <summary>
                  <span>
                    <strong>
                      Version shown until{" "}
                      <LocalDateTime
                        iso={revision.replacedAt}
                        fallback={revision.replaced}
                      />
                    </strong>
                    <span>
                      Changed after this:{" "}
                      {parts.length
                        ? parts.map((part) => partLabels[part]).join(", ")
                        : "formatting only"}
                    </span>
                    <span className="edit-reason-quote">
                      {revision.reason
                        ? `Reason given by the business: “${revision.reason}”`
                        : "No reason given."}
                    </span>
                  </span>
                  <ChevronDown size={iconSize.sm} aria-hidden="true" />
                </summary>
                <div className="case-history-body">
                  {parts.includes("review") && (
                    <div className="statement">
                      <span>CUSTOMER REVIEW IN THIS VERSION</span>
                      <p>
                        {revision.rating}★ by {revision.reviewer}: “
                        {revision.review}”
                      </p>
                    </div>
                  )}
                  <div className="statement">
                    <span>OWNER’S STATEMENT</span>
                    <p>{revision.statement}</p>
                  </div>
                  {parts.includes("timeline") &&
                    (revision.events.length ? (
                      <CaseTimeline
                        events={revision.events}
                        evidence={revision.evidence}
                      />
                    ) : (
                      <div className="timeline">
                        <span>TIMELINE</span>
                        <p className="attachments-empty">No dates in this version.</p>
                      </div>
                    ))}
                  <div className="attachments">
                    <span>SUPPORTING RECORDS</span>
                    {revision.evidence.length === 0 ? (
                      <p className="attachments-empty">No records listed.</p>
                    ) : (
                      <ul>
                        {revision.evidence.map((record) => (
                          <EvidenceRecord key={record.id} record={record} />
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </details>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function CaseDetail({
  item,
  ownerView = null,
  canEdit = false,
  reviewerReply = null,
}: {
  item: CaseFile
  /** The reviewer's confirmed reply, if they've posted one. */
  reviewerReply?: ReviewerReply | null
  /** "published" right after publishing, "owner" when the owner revisits. */
  ownerView?: "published" | "owner" | null
  /** True when the signed-in owner published this case. */
  canEdit?: boolean
}) {
  return (
    <main className="detail-page">
      <div className="detail-shell">
        <a className="back-link" href="/#home?section=cases">
          <ArrowLeft size={iconSize.sm} /> Back to public cases
        </a>
        {ownerView && (
          <OwnerShareCard
            item={item}
            justPublished={ownerView === "published"}
          />
        )}
        {canEdit && item.slug && (
          <DescribeFilesNudge item={item} />
        )}
        <div className="case-status">
          <span>
            <span className="live-dot" /> PUBLIC CASE FILE
          </span>
          <span className="case-dates">
            <span>
              Published{" "}
              <LocalDateTime
                iso={item.publishedAt}
                fallback={item.date}
                withTime={false}
              />
            </span>
            {item.updated && (
              <a href="#case-history-title">
                Updated{" "}
                <LocalDateTime iso={item.updatedAt} fallback={item.updated} />
              </a>
            )}
            {canEdit && item.slug && (
              <a
                className="edit-case-link"
                href={`/#edit-case?slug=${encodeURIComponent(item.slug)}`}
              >
                <PencilLine size={iconSize.xs} aria-hidden="true" /> Edit this
                case
              </a>
            )}
          </span>
        </div>
        {item.updateReason && (
          <p className="case-update-reason">
            Reason given for the latest edit: “{item.updateReason}”
          </p>
        )}
        <section className="business-card">
          <div className="business-avatar large">
            {item.businessName
              .split(" ")
              .map((word) => word[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div>
            <div className="verified-label profile">
              <Store size={iconSize.sm} aria-hidden="true" /> Business-provided profile
            </div>
            <h1>{item.businessName}</h1>
            <p>
              <MapPin size={iconSize.xs} />
              {item.location}
              <span />
              {item.category}
            </p>
          </div>
          <div className="case-id">
            CASE ID
            <strong>
              {(item.slug?.split("-").pop() ?? item.id).toUpperCase()}
            </strong>
          </div>
        </section>
        <section className="detail-comparison">
          <div className="detail-claim">
            <div className="detail-meta">
              <PlatformBadge platform={item.platform} />
              <ReviewPostedDate events={item.events} />
            </div>
            <Stars rating={item.rating} showNumber />
            <blockquote>“{item.review}”</blockquote>
            <div className="reviewer-card">
              <div>{item.reviewer.slice(0, 1)}</div>
              <span>
                <strong>{item.reviewer}</strong>Public reviewer on{" "}
                {item.platform}. Name shortened by BothSides.
              </span>
            </div>
            {item.reviewUrl && (
              <a
                className="original-review-link"
                href={item.reviewUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Link2 size={iconSize.sm} /> View the original review
              </a>
            )}
            {/* Wide screens: under the review. Phones: after the owner's
                statement (below), so the first screen holds both sides. */}
            <div className="reviewer-side-wide">
              <ReviewerSide
                reply={reviewerReply}
                reviewer={item.reviewer}
                platform={item.platform}
                slug={item.slug}
                idSuffix="wide"
              />
            </div>
          </div>
          <div className="detail-record">
            <div className="record-heading">
              {/* A shop, not a shield: a shield reads as "verified". */}
              <Store size={iconSize.lg} aria-hidden="true" />
              <div>
                <strong>Owner’s record</strong>
                <span>Published by {item.businessName}</span>
              </div>
            </div>
            <div className="statement">
              <span>OWNER’S STATEMENT</span>
              {item.toneEdited && (
                <p className="tone-note">
                  <strong>Edited for tone.</strong> The business used
                  BothSides’ tone fixes, which change only capitals,
                  punctuation, and line breaks. No words were added,
                  removed, or reworded.
                </p>
              )}
              <p>{item.statement}</p>
            </div>
            <div className="reviewer-side-narrow">
              <ReviewerSide
                reply={reviewerReply}
                reviewer={item.reviewer}
                platform={item.platform}
                slug={item.slug}
                idSuffix="narrow"
              />
            </div>
            <div className="record-verification">
              <EvidenceBadge evidence={item.evidence} />
              <span>{evidenceSummary(item.evidence)}</span>
              {provenanceSummary(item.evidence) && (
                <span className="provenance-summary">
                  {provenanceSummary(item.evidence)}
                </span>
              )}
              <p>
                BothSides hasn’t checked these records. This label only
                describes what the business shared.
              </p>
            </div>
            <div className="attachments">
              <span>SUPPORTING RECORDS</span>
              {item.evidence.length === 0 ? (
                <p className="attachments-empty">
                  The business didn’t list any records for this case.
                </p>
              ) : (
                <ul>
                  {item.evidence.map((record) => (
                    <EvidenceRecord key={record.id} record={record} anchored />
                  ))}
                </ul>
              )}
            </div>
            <CaseTimeline
              events={item.events}
              evidence={item.evidence}
              publishedAt={item.publishedAt}
              editedAt={(item.revisions ?? []).map((revision) => revision.replacedAt).reverse()}
              reviewerRepliedAt={reviewerReply?.publishedAt}
              legacyText={item.timeline}
            />
          </div>
        </section>
        <CaseHistory item={item} />
        <div className="integrity-note">
          {/* Info, not a shield: BothSides doesn't vouch for the records. */}
          <Info size={iconSize.lg} aria-hidden="true" />
          <p>
            <strong>About this record</strong>BothSides displays records
            supplied by the business alongside the original review. It doesn’t
            check those records, remove reviews, or decide which side is right.
          </p>
        </div>
        {item.slug && (
          <div className="report-strip">
            <p>
              Does this case show private details, use a file that isn’t the
              business’s to share, or target someone?
            </p>
            <a className="btn btn-secondary btn-small" href={`/cases/${item.slug}/report`}>
              <Flag size={iconSize.sm} aria-hidden="true" /> Report this case
            </a>
          </div>
        )}
      </div>
    </main>
  )
}

function BusinessProfilePage({
  profile,
  cases,
  session,
  onReviewerEmailsChange,
}: {
  profile: BusinessProfile
  cases: CaseFile[]
  session: OwnerSession
  onReviewerEmailsChange: (on: boolean) => void
}) {
  const ownCases = cases
  const socialLinks = [
    { label: "Instagram", url: profile.instagramUrl },
    { label: "Facebook", url: profile.facebookUrl },
    { label: "TikTok", url: profile.tiktokUrl },
  ].filter((item): item is { label: string; url: string } => Boolean(item.url))

  return (
    <main className="business-page">
      <div className="business-hero">
        <div className="business-hero-inner">
          <div className="business-avatar xl">
            {profile.name
              .split(" ")
              .map((word) => word[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div className="business-title">
            <div className="verified-label light profile">
              <Store size={iconSize.sm} aria-hidden="true" /> Business-provided profile
            </div>
            <h1>{profile.name}</h1>
            <p>
              <MapPin size={iconSize.sm} />
              {profile.city}, {profile.state.toUpperCase()}
              <span />
              {profile.category}
            </p>
            {socialLinks.length > 0 && (
              <div
                className="social-links"
                aria-label="Business social profiles"
              >
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Link2 size={iconSize.xs} />
                    {social.label}
                  </a>
                ))}
              </div>
            )}
          </div>
          <div className="profile-actions">
            <a className="btn btn-inverse" href="/#setup-profile">
              Edit profile
            </a>
            <a className="btn btn-light" href="/#new-case">
              <Plus size={iconSize.sm} /> New case
            </a>
          </div>
        </div>
      </div>
      <div className="profile-content">
        <div className="section-heading compact">
          <div>
            <span className="section-kicker">PUBLIC RECORD</span>
            <h2>Cases from {profile.name}</h2>
            <p>
              Original reviews, owner responses, and the records provided for
              context.
            </p>
          </div>
        </div>
        {ownCases.length ? (
          <div className="case-list">
            {ownCases.map((item) => (
              <CaseCard item={item} key={item.id} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div>
              <FileText size={iconSize.xxl} />
            </div>
            <h3>No case files published yet</h3>
            <p>
              Add the facts and supporting records missing from a review, then
              share the case in your reply.
            </p>
            <a className="btn btn-primary" href="/#new-case">
              <Plus size={iconSize.sm} /> Create your first case
            </a>
          </div>
        )}
        <EmailNoticeSettings
          email={session.user.email}
          reviewerEmails={session.user.reviewerEmails}
          onChange={onReviewerEmailsChange}
        />
      </div>
    </main>
  )
}

/** Public, server-rendered case page at /cases/[slug]. */
export function PublicCasePage({
  item,
  reviewerReply = null,
}: {
  item: CaseFile
  reviewerReply?: ReviewerReply | null
}) {
  const { session, loaded, setSession } = useOwnerSession()
  const [justPublished, setJustPublished] = useState(false)
  // "published" | "edited" | null, read once from the address bar.
  const arrival = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    // Run once, even when React replays effects in development.
    if (arrival.current !== undefined) return
    const params = new URLSearchParams(window.location.search)
    arrival.current = null
    if (params.get("published") === "1") {
      arrival.current = "published"
      trackEvent("Case published", { platform: item.platform })
    } else if (params.has("edited")) {
      arrival.current = "edited"
      trackEvent("Case edited", {
        reason: params.get("edited") === "reason" ? "given" : "none",
      })
    }
    if (params.get("published") === "1" || params.get("share") === "1") {
      setJustPublished(true)
      window.scrollTo({ top: 0 })
    }
    const flags = ["published", "share", "edited"]
    if (flags.some((flag) => params.has(flag))) {
      // Drop the flags so a copied address bar link stays clean.
      flags.forEach((flag) => params.delete(flag))
      const rest = params.toString()
      window.history.replaceState(
        null,
        "",
        rest ? `${window.location.pathname}?${rest}` : window.location.pathname,
      )
    }
  }, [item.platform])
  useEffect(() => {
    // Email links end in #reviewer-side. The reply is rendered twice (beside
    // the review on wide screens, after the statement on phones), so scroll
    // to whichever copy is showing.
    if (window.location.hash !== "#reviewer-side") return
    const shown = [
      ...document.querySelectorAll<HTMLElement>("[data-reviewer-side]"),
    ].find((element) => element.offsetParent !== null)
    shown?.scrollIntoView()
  }, [])
  const ownsCase = Boolean(
    item.slug && session?.cases.some((own) => own.slug === item.slug),
  )
  const counted = useRef(false)
  useEffect(() => {
    // Count reader visits only: wait until we know this isn't the owner.
    if (!loaded || ownsCase || counted.current || arrival.current) return
    counted.current = true
    const source = visitSourceOf(document.referrer, window.location.hostname)
    if (source) trackEvent("Case visited", { source, platform: item.platform })
  }, [loaded, ownsCase, item.platform])
  const ownerView = justPublished ? "published" : ownsCase ? "owner" : null
  const handleSignOut = async () => {
    clearCaseDrafts()
    await signOut()
    setSession(null)
  }
  return (
    <div className="app">
      <Header session={session} loaded={loaded} onSignOut={handleSignOut} />
      <CaseDetail
        item={item}
        ownerView={ownerView}
        canEdit={ownsCase}
        reviewerReply={reviewerReply}
      />
      <SiteFooter />
    </div>
  )
}

/** Header and footer around a standalone page (terms, reports). */
export function SitePage({ children }: { children: ReactNode }) {
  const { session, loaded, setSession } = useOwnerSession()
  const handleSignOut = async () => {
    clearCaseDrafts()
    await signOut()
    setSession(null)
  }
  return (
    <div className="app">
      <Header session={session} loaded={loaded} onSignOut={handleSignOut} />
      {children}
      <SiteFooter />
    </div>
  )
}

export default function App({
  serverCases = [],
}: {
  serverCases?: CaseFile[]
}) {
  const route = useHashRoute()
  const { session, loaded, refresh, setSession } = useOwnerSession()
  const profile = session?.profile ?? null
  const [profileNotice, setProfileNotice] = useState(false)
  const allCases = useMemo(() => {
    const serverSlugs = new Set(serverCases.map((item) => item.slug))
    // The home page is static, so include the owner's newest cases until the
    // next revalidation catches up.
    // Never cases readers can't see: hidden or unpublished ones stay on the
    // owner's own profile page.
    const ownNewer = (session?.cases ?? []).filter(
      (item) =>
        !serverSlugs.has(item.slug) && !item.hidden && !item.unpublished,
    )
    return [...ownNewer, ...serverCases]
  }, [serverCases, session])

  useEffect(() => {
    const onHashChange = () => window.scrollTo({ top: 0 })
    window.addEventListener("hashchange", onHashChange)
    if (!window.location.hash) window.location.hash = "#home"
    return () => window.removeEventListener("hashchange", onHashChange)
  }, [])

  // New cases need a signed-in owner with a profile. Wait for the session
  // check so a signed-in owner isn't bounced while it loads.
  useEffect(() => {
    if (!loaded) return
    const needsProfile =
      (route.path === "new-case" ||
        route.path === "business-profile" ||
        route.path === "edit-case") &&
      !profile
    if (needsProfile) {
      setProfileNotice(true)
      window.location.hash = "#setup-profile"
    }
  }, [loaded, profile, route.path])

  const handleSignOut = async () => {
    clearCaseDrafts()
    await signOut()
    setSession(null)
    window.location.hash = "#home"
  }

  const saveProfile = async (
    next: BusinessProfile,
  ): Promise<Failure | null> => {
    const hadProfile = Boolean(profile)
    const result = await saveBusinessProfile(next)
    if (!result.ok) return result
    await refresh()
    setProfileNotice(false)
    window.location.hash = hadProfile ? "#business-profile" : "#new-case"
    return null
  }

  const publishCase = async (
    input: Record<string, unknown>,
  ): Promise<Failure | null> => {
    const result = await publishCaseFile(input)
    if (!result.ok) return result
    window.location.assign(`/cases/${result.caseFile.slug}?published=1`)
    return null
  }

  const editCase = async (
    input: Record<string, unknown>,
  ): Promise<Failure | null> => {
    const result = await updateCaseFile(input)
    if (!result.ok) return result
    // The case page reads the flag to count the edit, then removes it.
    const reason = String(input.editReason ?? "").trim() ? "reason" : "none"
    // An unpublished case has no public page to open; go back to the list.
    if (result.caseFile.unpublished) {
      await refresh()
      window.location.hash = "#business-profile"
      return null
    }
    window.location.assign(`/cases/${result.caseFile.slug}?edited=${reason}`)
    return null
  }

  const editing =
    route.path === "edit-case"
      ? session?.cases.find((item) => item.slug === route.params.get("slug"))
      : undefined

  let view: ReactNode
  if (route.path === "setup-profile") {
    view = (
      <ProfileForm
        session={session}
        loaded={loaded}
        authError={route.params.get("auth_error")}
        notice={profileNotice && !profile}
        onSave={saveProfile}
      />
    )
  } else if (route.path === "new-case" && profile) {
    view = (
      <NewCase
        profile={profile}
        onPublish={publishCase}
        aiDescriptions={session?.aiDescriptions}
      />
    )
  } else if (route.path === "edit-case" && profile && editing) {
    view = (
      <NewCase
        key={editing.slug}
        profile={profile}
        existing={editing}
        onPublish={editCase}
        onSetUnpublished={async (unpublished) => {
          const result = await setCaseUnpublished({
            slug: editing.slug,
            unpublished,
          })
          if (!result.ok) return result
          await refresh()
          return null
        }}
        aiDescriptions={session?.aiDescriptions}
      />
    )
  } else if (route.path === "edit-case" && loaded && profile) {
    view = (
      <main className="form-page">
        <div className="form-shell">
          <h1>You can’t edit this case.</h1>
          <p className="loading-line">
            Only the business that published a case can edit it, and only while
            signed in with the same account.{" "}
            <a href="/#business-profile">See your cases</a>
          </p>
        </div>
      </main>
    )
  } else if (route.path === "sign-in") {
    view = (
      <main className="form-page">
        <div className="form-shell">
          {!loaded ? (
            <p className="loading-line" aria-live="polite">
              Checking your sign-in…
            </p>
          ) : session ? (
            <p className="loading-line">
              You're signed in as <strong>{session.user.email}</strong>.{" "}
              <a href={profile ? "/#business-profile" : "/#setup-profile"}>
                {profile ? "Go to your business" : "Set up your business"}
              </a>
            </p>
          ) : (
            <SignInGate
              title="Sign in to BothSides"
              pageTitle
              next={route.params.get("next") ?? ""}
              authError={route.params.get("auth_error")}
            />
          )}
        </div>
      </main>
    )
  } else if (route.path === "case-detail") {
    const item = allCases.find(
      (candidate) => candidate.id === route.params.get("id"),
    )
    view = item ? (
      <CaseDetail item={item} />
    ) : (
      <Home profile={profile} cases={allCases} />
    )
  } else if (route.path === "business-profile" && profile && session) {
    view = (
      <BusinessProfilePage
        profile={profile}
        cases={session.cases}
        session={session}
        onReviewerEmailsChange={(on) =>
          setSession({ ...session, user: { ...session.user, reviewerEmails: on } })
        }
      />
    )
  } else if (route.path === "about") {
    view = <About />
  } else if (
    (route.path === "new-case" ||
      route.path === "business-profile" ||
      route.path === "edit-case") &&
    !loaded
  ) {
    view = (
      <main className="form-page">
        <div className="form-shell">
          <p className="loading-line" aria-live="polite">
            Checking your sign-in…
          </p>
        </div>
      </main>
    )
  } else {
    view = <Home profile={profile} cases={allCases} />
  }

  return (
    <div className="app">
      <Header session={session} loaded={loaded} onSignOut={handleSignOut} />
      {view}
    </div>
  )
}
