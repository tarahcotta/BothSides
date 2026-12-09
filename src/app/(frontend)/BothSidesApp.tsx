'use client'

import {
  FormEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { checkStatement, tidyStatement } from "./statementCheck"
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  Clipboard,
  FileCheck2,
  FileText,
  Link2,
  ListChecks,
  MapPin,
  Menu,
  Paperclip,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  X,
} from "lucide-react"

type BusinessProfile = {
  name: string
  category: string
  city: string
  state: string
  reviewLink: string
  ownerName: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
}

type ReviewPlatform = "Google" | "Yelp" | "Other"

type EvidenceFile = {
  name: string
  type: string
  size: number
  dataUrl: string
}

type EvidenceItem = {
  label: string
  file?: EvidenceFile
}

type CaseFile = {
  id: string
  businessName: string
  category: string
  location: string
  platform: ReviewPlatform
  reviewUrl?: string
  reviewer: string
  rating: number
  review: string
  statement: string
  evidence: EvidenceItem[]
  date: string
  timeline: string
}

const PROFILE_KEY = "bothsides-profile"
const CASES_KEY = "bothsides-cases"
const iconSize = {
  xs: "var(--icon-size-xs)",
  sm: "var(--icon-size-sm)",
  md: "var(--icon-size-md)",
  lg: "var(--icon-size-lg)",
  xl: "var(--icon-size-xl)",
  xxl: "var(--icon-size-xxl)",
} as const

function sampleDocument(title: string, lines: string[]): EvidenceFile {
  const escape = (value: string) =>
    value.replace(/&/g, "&amp;").replace(/</g, "&lt;")
  const rows = lines
    .map(
      (line, index) =>
        `<text x="32" y="${132 + index * 34}" font-size="17" fill="#1e293b">${escape(line)}</text>`,
    )
    .join("")
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="320" viewBox="0 0 560 320"><rect width="560" height="320" fill="#f8fafc"/><rect x="12" y="12" width="536" height="296" rx="10" fill="#fff" stroke="#cbd5e1"/><text x="32" y="64" font-family="sans-serif" font-size="24" font-weight="700" fill="#0f172a">${escape(title)}</text><line x1="32" y1="88" x2="528" y2="88" stroke="#e2e8f0"/><g font-family="sans-serif">${rows}</g><text x="528" y="292" text-anchor="end" font-family="sans-serif" font-size="13" fill="#94a3b8">SAMPLE DOCUMENT</text></svg>`
  return {
    name: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`,
    type: "image/svg+xml",
    size: svg.length,
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  }
}

type EvidenceLevel = "attached" | "listed" | "statement"

const levelCopy: Record<
  EvidenceLevel,
  { label: string; meaning: string }
> = {
  attached: {
    label: "Records attached",
    meaning:
      "The business uploaded at least one record. You can open it and judge it yourself.",
  },
  listed: {
    label: "Records named, not shown",
    meaning:
      "The business says these records exist but has not uploaded them.",
  },
  statement: {
    label: "Owner statement only",
    meaning: "The business gave its account without naming any records.",
  },
}

function evidenceLevel(item: CaseFile): EvidenceLevel {
  if (item.evidence.some((record) => record.file)) return "attached"
  if (item.evidence.length) return "listed"
  return "statement"
}

function evidenceSummary(item: CaseFile) {
  const total = item.evidence.length
  const attached = item.evidence.filter((record) => record.file).length
  if (!total) return "No records provided"
  if (attached === total)
    return `${total} ${total === 1 ? "record" : "records"} attached`
  if (attached) return `${attached} of ${total} records attached`
  return `${total} ${total === 1 ? "record" : "records"} named, none attached`
}

function EvidenceBadge({
  item,
  className = "",
}: {
  item: CaseFile
  className?: string
}) {
  const level = evidenceLevel(item)
  const Icon =
    level === "attached" ? FileCheck2 : level === "listed" ? FileText : Store
  return (
    <div className={`evidence-badge level-${level} ${className}`}>
      <Icon size={iconSize.sm} /> {levelCopy[level].label}
    </div>
  )
}

const MAX_FILE_BYTES = 1_500_000

function formatBytes(bytes: number) {
  return bytes > 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1000))} KB`
}

async function openEvidenceFile(file: EvidenceFile) {
  const blob = await (await fetch(file.dataUrl)).blob()
  const url = URL.createObjectURL(blob)
  window.open(url, "_blank", "noopener")
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

const sampleCases: CaseFile[] = [
  {
    id: "harbor-1042",
    businessName: "Harbor Street Auto",
    category: "Auto Services",
    location: "Portland, ME",
    platform: "Google",
    reviewUrl: "https://www.google.com/maps",
    reviewer: "J. Daniels",
    rating: 1,
    review:
      "They charged me for a repair I never approved and kept my car for nearly a week. No one would return my calls.",
    statement:
      "The vehicle arrived with an intermittent electrical fault. The customer approved a two-hour diagnostic in writing. We paused all work after identifying a failed control module and sent an estimate the same afternoon. No repair charge was added.",
    evidence: [
      {
        label: "Signed diagnostic authorization",
        file: sampleDocument("Diagnostic authorization", [
          "Customer approves 2.0 hr diagnostic",
          "No repairs without written estimate",
          "Signed: J. D.   May 8",
        ]),
      },
      { label: "Call log" },
      {
        label: "Estimate #1042",
        file: sampleDocument("Estimate #1042", [
          "Control module (part + labor)",
          "Sent to customer May 9, 2:14 PM",
          "Status: not approved",
        ]),
      },
    ],
    date: "May 14, 2025",
    timeline:
      "May 8 · Vehicle received   /   May 9 · Estimate sent   /   May 10 · Vehicle collected",
  },
  {
    id: "marlow-228",
    businessName: "Marlow & Pine",
    category: "Restaurant",
    location: "Austin, TX",
    platform: "Yelp",
    reviewUrl: "https://www.yelp.com/",
    reviewer: "FoodieAlex",
    rating: 2,
    review:
      "Our reservation was given away and we waited over an hour. The manager did nothing to make it right.",
    statement:
      "The party arrived 38 minutes after the reservation grace period. We seated them at the next available table 22 minutes later and removed two entrées from the bill as a courtesy.",
    evidence: [
      { label: "Reservation activity" },
      { label: "Itemized receipt" },
      { label: "Manager incident note" },
    ],
    date: "April 26, 2025",
    timeline:
      "7:00 PM · Reservation   /   7:38 PM · Arrival   /   8:00 PM · Party seated",
  },
  {
    id: "northline-77",
    businessName: "Northline Electric",
    category: "Home Services",
    location: "Boise, ID",
    platform: "Google",
    reviewUrl: "https://www.google.com/maps",
    reviewer: "Morgan R.",
    rating: 1,
    review:
      "The electrician never showed up, then billed a cancellation fee. Completely unprofessional.",
    statement:
      "Our technician arrived inside the confirmed service window and waited for 24 minutes. Three calls and one text went unanswered. The invoice reflects the disclosed dispatch fee, not a cancellation charge.",
    evidence: [
      {
        label: "GPS arrival record",
        file: sampleDocument("Vehicle GPS log", [
          "10:12 AM  Arrived at service address",
          "10:36 AM  Departed",
          "Window confirmed: 10:00 AM to 12:00 PM",
        ]),
      },
      { label: "Call attempts" },
      { label: "Service agreement" },
    ],
    date: "March 8, 2025",
    timeline:
      "10:12 AM · Arrival   /   10:15–10:31 AM · Contact attempts   /   10:36 AM · Departure",
  },
]

function readProfile(): BusinessProfile | null {
  if (typeof localStorage === "undefined") return null
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null")
  } catch {
    return null
  }
}

function readCases(): CaseFile[] {
  if (typeof localStorage === "undefined") return []
  try {
    const stored: CaseFile[] = JSON.parse(
      localStorage.getItem(CASES_KEY) || "[]",
    )
    // Cases saved before files existed stored evidence as plain names.
    return stored.map((item) => ({
      ...item,
      evidence: (item.evidence as unknown[])
        .map((record) =>
          typeof record === "string" ? { label: record } : record,
        )
        .filter(
          (record) =>
            (record as EvidenceItem).label !== "Owner statement",
        ) as EvidenceItem[],
    }))
  } catch {
    return []
  }
}

function routeFromHash() {
  if (typeof window === "undefined") {
    return { path: "home", params: new URLSearchParams() }
  }
  const hash = window.location.hash || "#home"
  const [path, query = ""] = hash.slice(1).split("?")
  return { path: path || "home", params: new URLSearchParams(query) }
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
    <span className="stars" aria-label={`${rating} out of 5 stars`}>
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
  const platformInitial = platform === "Google" ? "G" : platform === "Yelp" ? "Y" : "O"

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

function Header({ profile }: { profile: BusinessProfile | null }) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <header className="site-header">
      <div className="nav-wrap">
        <a
          className="logo"
          href="#home"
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
          <a href="#home?section=cases" onClick={close}>
            Explore Cases
          </a>
          {profile ? (
            <>
              <a
                className="business-badge"
                href="#business-profile"
                onClick={close}
              >
                <Store size={iconSize.sm} />
                {profile.name}
              </a>
              <a
                className="btn btn-primary btn-small"
                href="#new-case"
                onClick={close}
              >
                <Plus size={iconSize.sm} /> New Case
              </a>
            </>
          ) : (
            <a
              className="btn btn-primary btn-small"
              href="#setup-profile"
              onClick={close}
            >
              Set Up Business Profile
            </a>
          )}
        </nav>
        <button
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

function CaseCard({ item }: { item: CaseFile }) {
  return (
    <a className="case-card" href={`#case-detail?id=${item.id}`}>
      <div className="claim-side">
        <div className="card-meta">
          <PlatformBadge platform={item.platform} />
          <Stars rating={item.rating} />
        </div>
        <blockquote>“{item.review}”</blockquote>
        <span className="reviewer">— {item.reviewer}</span>
      </div>
      <div className="record-side">
        <EvidenceBadge item={item} />
        <h3>{item.businessName}</h3>
        <p>{item.statement}</p>
        <div className={`receipt-line level-${evidenceLevel(item)}`}>
          <Paperclip size={iconSize.sm} />
          {evidenceSummary(item)}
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
      <main>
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
                    <Plus size={iconSize.md} /> Create New Case
                  </>
                ) : (
                  <>
                    Set Up Business Profile <ArrowRight size={iconSize.md} />
                  </>
                )}
              </a>
              <a className="browse-link" href="#home?section=cases">
                Browse Public Cases <ArrowDown size={iconSize.sm} />
              </a>
            </div>
          </div>
          <div className="hero-preview" aria-label="Example case file">
            <div className="preview-top">
              <LogoMark className="mini-logo" />
              <span>PUBLIC CASE FILE</span>
              <span className="case-number">#1042</span>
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
                  <Paperclip size={iconSize.xs} /> 2 of 3 records attached
                </span>
              </div>
            </div>
            <div className="preview-seal">
              <ShieldCheck size={iconSize.sm} /> The review, the response, and the
              records.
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
            <p>Write what happened and attach your records.</p>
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
          <div className="case-list">
            {cases.map((item) => (
              <CaseCard item={item} key={item.id} />
            ))}
          </div>
        </section>
      </main>
      <footer>
        <a className="logo footer-logo" href="#home">
          <LogoMark />
          BothSides
        </a>
        <p>Fair context, backed by records.</p>
        <a className="back-link footer-about" href="#about">
          About
        </a>
      </footer>
    </>
  )
}

function About() {
  return (
    <main className="about-page">
      <div className="about-shell">
        <a className="back-link" href="#home">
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
              <a className="btn btn-primary btn-large" href="#setup-profile">
                Set up your business <ArrowRight size={iconSize.sm} />
              </a>
              <a className="browse-link" href="#home?section=cases">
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
              When my dad took over the shop, the old reviews came with it.
              Some described experiences from before he owned the business. He
              tried to get them removed. They stayed up.
            </p>
            <p>
              There is also a tow truck company on the land next to his shop.
              It has a similar name, and people mix the two businesses up.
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
              mistakes. But when a review belongs to the old owner, the
              business next door, or only tells part of what happened, the
              owner should have somewhere to show the receipts. I want
              customers to read both sides and make up their own minds.
            </p>
          </div>
        </section>
      </div>
    </main>
  )
}

function ProfileForm({
  existing,
  notice,
  onSave,
}: {
  existing: BusinessProfile | null
  notice: boolean
  onSave: (profile: BusinessProfile) => void
}) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onSave(Object.fromEntries(data) as unknown as BusinessProfile)
  }
  return (
    <main className="form-page">
      <div className="form-shell profile-shell">
        <a className="back-link" href="#home">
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
          <h1>Set up your business profile</h1>
          <p>
            Your business name, category, and location will appear on every case
            you publish.
          </p>
        </div>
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
                placeholder="Portland"
              />
            </Field>
            <Field label="State">
              <input
                name="state"
                required
                autoComplete="address-level1"
                defaultValue={existing?.state}
                placeholder="ME"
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
                hint="Kept private. It is never shown on your cases."
              >
                <input
                  name="ownerName"
                  required
                  autoComplete="name"
                  defaultValue={existing?.ownerName}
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
            <Button type="submit">
              Save Profile & Continue to New Case <ArrowRight size={iconSize.sm} />
            </Button>
          </div>
        </form>
      </div>
    </main>
  )
}

function RatingPicker({
  value,
  onChange,
}: {
  value: number
  onChange: (value: number) => void
}) {
  return (
    <div className="rating-picker" role="radiogroup" aria-label="Star rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={star === value}
          onClick={() => onChange(star)}
          aria-label={`${star} stars`}
        >
          <Star size={iconSize.xl} fill={star <= value ? "currentColor" : "none"} />
        </button>
      ))}
      <span>
        {value} star{value === 1 ? "" : "s"}
      </span>
    </div>
  )
}

function NewCase({
  profile,
  onPublish,
}: {
  profile: BusinessProfile
  onPublish: (item: CaseFile) => string | null
}) {
  const [platform, setPlatform] = useState<ReviewPlatform>("Google")
  const [rating, setRating] = useState(1)
  const [notes, setNotes] = useState("")
  const [checked, setChecked] = useState(false)
  const [beforeFixes, setBeforeFixes] = useState<string | null>(null)
  const [evidence, setEvidence] = useState<EvidenceItem[]>([])
  const [evidenceInput, setEvidenceInput] = useState("")
  const [pendingFile, setPendingFile] = useState<EvidenceFile | null>(null)
  const [fileError, setFileError] = useState("")
  const [publishError, setPublishError] = useState("")
  const fileInput = useRef<HTMLInputElement>(null)

  const issues = useMemo(
    () => checkStatement(notes, evidence.length),
    [notes, evidence.length],
  )
  const tidied = useMemo(() => tidyStatement(notes), [notes])
  const mustFix = issues.filter((issue) => issue.severity === "fix").length
  const hasFiles = evidence.some((record) => record.file)

  const applyFixes = () => {
    setBeforeFixes(notes)
    setNotes(tidied)
  }

  const pickFile = (file: File | undefined) => {
    setFileError("")
    if (!file) return
    if (!/^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(file.type)) {
      setFileError("Attach a photo (PNG, JPG, WebP) or a PDF.")
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileError(
        `That file is ${formatBytes(file.size)}. Files must be under ${formatBytes(MAX_FILE_BYTES)}.`,
      )
      return
    }
    const reader = new FileReader()
    reader.onload = () =>
      setPendingFile({
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: String(reader.result),
      })
    reader.onerror = () => setFileError("That file couldn't be read.")
    reader.readAsDataURL(file)
  }

  const addEvidence = () => {
    const label =
      evidenceInput.trim() ||
      pendingFile?.name.replace(/\.[a-z0-9]+$/i, "") ||
      ""
    if (!label) return
    setEvidence([...evidence, { label, file: pendingFile ?? undefined }])
    setEvidenceInput("")
    setPendingFile(null)
    if (fileInput.current) fileInput.current.value = ""
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPublishError("")
    const data = new FormData(event.currentTarget)
    const id = `${profile.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${Date.now().toString().slice(-5)}`
    const error = onPublish({
      id,
      businessName: profile.name,
      category: profile.category,
      location: `${profile.city}, ${profile.state.toUpperCase()}`,
      platform,
      reviewUrl: String(data.get("reviewUrl")),
      reviewer: String(data.get("reviewer")),
      rating,
      review: String(data.get("review")),
      statement: notes,
      evidence,
      date: new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      timeline: `Published ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
    })
    if (error) setPublishError(error)
  }

  return (
    <main className="builder-page">
      <div className="builder-shell">
        <div className="builder-top">
          <a className="back-link" href="#home">
            <ArrowLeft size={iconSize.sm} /> Back to home
          </a>
          <div className="publishing-as">
            <span>Publishing as</span>
            <strong>
              <Store size={iconSize.sm} /> {profile.name}
            </strong>
            <a href="#setup-profile">Edit profile</a>
          </div>
        </div>
        <div className="builder-heading">
          <div>
            <h1>Write down what happened. Back it up with records.</h1>
            <p>
              Stick to what you can show. Add dates and attach the records you
              have.
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="builder-form">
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
                      />
                    </div>
                  </Field>
                </div>
                <Field label="Reviewer name or username">
                  <input
                    name="reviewer"
                    required
                    autoComplete="off"
                    placeholder="J. Daniels"
                  />
                </Field>
                <Field label="Star rating">
                  <RatingPicker value={rating} onChange={setRating} />
                </Field>
                <div className="full-span">
                  <Field label="Full review">
                    <textarea
                      name="review"
                      required
                      autoComplete="off"
                      rows={5}
                      placeholder="Paste the full review..."
                    />
                  </Field>
                </div>
              </div>
            </div>
          </section>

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
                    setBeforeFixes(null)
                  }}
                  placeholder={
                    "Write rough notes here.\n\nWhat did the customer agree to?\nWhat did your team do?\nWhich records back this up?"
                  }
                />
              </Field>
              {!checked ? (
                <div className="ai-row">
                  <button
                    type="button"
                    className="ai-button"
                    onClick={() => setChecked(true)}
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
                <div className="statement-check" aria-live="polite">
                  <div className="check-summary">
                    <strong>
                      {!notes.trim()
                        ? "Write your statement to check it."
                        : issues.length === 0
                          ? "Nothing to flag."
                          : mustFix
                            ? `${mustFix} ${mustFix === 1 ? "thing" : "things"} to fix before publishing`
                            : `${issues.length} ${issues.length === 1 ? "suggestion" : "suggestions"}`}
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
                  <div className="check-actions">
                    {beforeFixes !== null ? (
                      <button
                        type="button"
                        className="ai-button"
                        onClick={() => {
                          setNotes(beforeFixes)
                          setBeforeFixes(null)
                        }}
                      >
                        <RotateCcw size={iconSize.sm} /> Undo fixes
                      </button>
                    ) : (
                      tidied !== notes &&
                      notes.trim() && (
                        <button
                          type="button"
                          className="ai-button"
                          onClick={applyFixes}
                        >
                          <Sparkles size={iconSize.sm} /> Apply safe fixes
                        </button>
                      )
                    )}
                    <span>
                      {beforeFixes !== null
                        ? "Fixed capitals, punctuation, and line breaks. Your words are unchanged."
                        : tidied !== notes && notes.trim()
                          ? "Tones down capitals and exclamation marks and joins bullet points into sentences. Wording stays yours."
                          : ""}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="form-section">
            <div className="section-number">3</div>
            <div className="section-content">
              <h2>Records that back this up</h2>
              <p>
                Attach the records that support your statement. Readers can open
                attached files. Records you only name show as “not shown”.
              </p>
              <div className="evidence-entry">
                <FileText size={iconSize.lg} />
                <input
                  value={evidenceInput}
                  name="evidence"
                  aria-label="Record name"
                  autoComplete="off"
                  onChange={(e) => setEvidenceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addEvidence()
                    }
                  }}
                  placeholder="Example: Invoice 1042 or security camera log"
                />
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                  className="sr-only"
                  id="evidence-file"
                  onChange={(e) => pickFile(e.target.files?.[0])}
                />
                <label htmlFor="evidence-file" className="btn btn-ghost attach-button">
                  <Paperclip size={iconSize.sm} />
                  {pendingFile ? "Change file" : "Attach file"}
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={addEvidence}
                  disabled={!evidenceInput.trim() && !pendingFile}
                >
                  Add record
                </Button>
              </div>
              {pendingFile && (
                <p className="pending-file">
                  <Paperclip size={iconSize.xs} /> {pendingFile.name} (
                  {formatBytes(pendingFile.size)}) will be attached when you add
                  this record.
                </p>
              )}
              {fileError && (
                <p className="form-error" role="alert">
                  {fileError}
                </p>
              )}
              {evidence.length > 0 && (
                <div className="evidence-list">
                  {evidence.map((item, index) => (
                    <span
                      key={`${item.label}-${index}`}
                      className={item.file ? "is-attached" : "is-named"}
                    >
                      {item.file ? (
                        <FileCheck2 size={iconSize.xs} />
                      ) : (
                        <FileText size={iconSize.xs} />
                      )}
                      {item.label}
                      <small>{item.file ? "Attached" : "Name only"}</small>
                      <button
                        type="button"
                        aria-label={`Remove ${item.label}`}
                        onClick={() =>
                          setEvidence(evidence.filter((_, i) => i !== index))
                        }
                      >
                        <X size={iconSize.xs} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {hasFiles && (
                <label className="privacy-confirm">
                  <input type="checkbox" required name="privacyConfirmed" />
                  <span>
                    I have covered customer names, contact details, and payment
                    numbers in these files. Anyone with the link can open them.
                  </span>
                </label>
              )}
            </div>
          </section>
          <div className="publish-bar">
            <div>
              <ShieldCheck size={iconSize.lg} />
              <span>
                <strong>Ready to publish?</strong>{" "}
                {mustFix
                  ? `Your statement has ${mustFix} flagged ${mustFix === 1 ? "problem" : "problems"}. Fix ${mustFix === 1 ? "it" : "them"} first so readers take it seriously.`
                  : "Anyone with the link can read the review, your statement, and any files you attach."}
              </span>
            </div>
            <Button type="submit">
              Publish case and get link <ArrowRight size={iconSize.sm} />
            </Button>
          </div>
          {publishError && (
            <p className="form-error publish-error" role="alert">
              {publishError}
            </p>
          )}
        </form>
      </div>
    </main>
  )
}

function CaseDetail({
  item,
  shareOpen,
}: {
  item: CaseFile
  shareOpen: boolean
}) {
  const [copied, setCopied] = useState("")
  const link = `bothsides.to/b/${item.id}`
  const snippet = `We’ve published the timeline, our response, and the supporting records for this review here: ${link}`

  const copy = async (value: string, label: string) => {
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
    setCopied(label)
    window.setTimeout(() => setCopied(""), 1800)
  }

  return (
    <main className="detail-page">
      <div className="detail-shell">
        <a className="back-link" href="#home?section=cases">
          <ArrowLeft size={iconSize.sm} /> Back to public cases
        </a>
        <div className="case-status">
          <span>
            <span className="live-dot" /> PUBLIC CASE FILE
          </span>
          <span>Published {item.date}</span>
        </div>
        <section className="business-card">
          <div className="business-avatar large">
            {item.businessName
              .split(" ")
              .map((word) => word[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div>
            <div className="profile-label">
              <Store size={iconSize.sm} /> Business-provided profile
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
            CASE ID<strong>{item.id.toUpperCase()}</strong>
          </div>
        </section>
        <section className="detail-comparison">
          <div className="detail-claim">
            <div className="detail-meta">
              <PlatformBadge platform={item.platform} />
              <span>{item.date}</span>
            </div>
            <Stars rating={item.rating} showNumber />
            <blockquote>“{item.review}”</blockquote>
            <div className="reviewer-card">
              <div>{item.reviewer.slice(0, 1)}</div>
              <span>
                <strong>{item.reviewer}</strong>Public reviewer on{" "}
                {item.platform}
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
          </div>
          <div className="detail-record">
            <div className="record-heading">
              <EvidenceBadge item={item} />
              <span>Published by {item.businessName}</span>
            </div>
            <div className="timeline">
              <span>TIMELINE</span>
              <p>{item.timeline}</p>
            </div>
            <div className="statement">
              <span>OWNER’S STATEMENT</span>
              <p>{item.statement}</p>
            </div>
            <div className="attachments">
              <span>SUPPORTING RECORDS</span>
              {item.evidence.length ? (
                <ul className="record-list">
                  {item.evidence.map((record, index) => (
                    <li key={`${record.label}-${index}`}>
                      {record.file ? (
                        <button
                          type="button"
                          className="record-file"
                          onClick={() => openEvidenceFile(record.file!)}
                          aria-label={`Open ${record.label} (opens in a new tab)`}
                        >
                          {record.file.type.startsWith("image/") ? (
                            <img src={record.file.dataUrl} alt="" />
                          ) : (
                            <span className="record-file-icon">
                              <FileText size={iconSize.lg} />
                              PDF
                            </span>
                          )}
                          <span className="record-file-meta">
                            <strong>{record.label}</strong>
                            <span>
                              <FileCheck2 size={iconSize.xs} /> Attached ·
                              Open file
                            </span>
                          </span>
                        </button>
                      ) : (
                        <div className="record-named">
                          <FileText size={iconSize.sm} />
                          <span>
                            <strong>{record.label}</strong>
                            <span>Named only. File not provided.</span>
                          </span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="no-records">
                  The business did not name any records for this case.
                </p>
              )}
            </div>
            <details className="level-explainer">
              <summary>What does “{levelCopy[evidenceLevel(item)].label}” mean?</summary>
              <ul>
                {(Object.keys(levelCopy) as EvidenceLevel[]).map((level) => (
                  <li
                    key={level}
                    className={level === evidenceLevel(item) ? "current" : ""}
                  >
                    <strong>{levelCopy[level].label}</strong>
                    <span>{levelCopy[level].meaning}</span>
                  </li>
                ))}
              </ul>
              <p>
                BothSides has not checked these records. The label only tells
                you what the business has shared.
              </p>
            </details>
          </div>
        </section>
        <section className={`share-tool ${shareOpen ? "highlight" : ""}`}>
          <div className="share-heading">
            <div className="share-icon">
              <Link2 />
            </div>
            <div>
              <h2>Share this case in your reply</h2>
              <p>
                Copy this neutral response into Google or Yelp so readers can
                see the full record.
              </p>
            </div>
          </div>
          <div className="reply-snippet">
            <span>SUGGESTED PUBLIC REPLY</span>
            <p>{snippet}</p>
          </div>
          <div className="share-actions">
            <Button onClick={() => copy(snippet, "reply")} aria-live="polite">
              <StateIcon
                active={copied === "reply"}
                idle={<Clipboard size={iconSize.sm} />}
                activeIcon={<Check size={iconSize.sm} />}
              />
              {copied === "reply" ? "Reply copied" : "Copy Reply with Link"}
            </Button>
          </div>
        </section>
        <div className="integrity-note">
          <ShieldCheck size={iconSize.lg} />
          <p>
            <strong>About this record</strong>BothSides displays records
            supplied by the business alongside the original review. It does not
            check those records, remove reviews, or decide which side is
            right.
          </p>
        </div>
      </div>
    </main>
  )
}

function BusinessProfilePage({
  profile,
  cases,
}: {
  profile: BusinessProfile
  cases: CaseFile[]
}) {
  const ownCases = cases.filter((item) => item.businessName === profile.name)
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
            <div className="profile-label light">
              <Store size={iconSize.sm} /> Business-provided profile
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
            <a className="btn btn-inverse" href="#setup-profile">
              Edit profile
            </a>
            <a className="btn btn-light" href="#new-case">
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
            <h3>No cases published yet</h3>
            <p>
              Add the facts and supporting records missing from a review, then
              share the case in your reply.
            </p>
            <a className="btn btn-primary" href="#new-case">
              <Plus size={iconSize.sm} /> Create your first case
            </a>
          </div>
        )}
      </div>
    </main>
  )
}

export default function App() {
  const [route, setRoute] = useState(routeFromHash)
  const [profile, setProfile] = useState<BusinessProfile | null>(readProfile)
  const [userCases, setUserCases] = useState<CaseFile[]>(readCases)
  const [profileNotice, setProfileNotice] = useState(false)
  const shareNext = useRef(false)
  const allCases = useMemo(() => [...userCases, ...sampleCases], [userCases])

  useEffect(() => {
    const onHashChange = () => {
      const next = routeFromHash()
      if (next.path === "new-case" && !readProfile()) {
        setProfileNotice(true)
        window.location.hash = "#setup-profile"
        return
      }
      setRoute(next)
      window.scrollTo({ top: 0 })
    }
    window.addEventListener("hashchange", onHashChange)
    if (!window.location.hash) window.location.hash = "#home"
    else onHashChange()
    return () => window.removeEventListener("hashchange", onHashChange)
  }, [])

  const saveProfile = (next: BusinessProfile) => {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
    setProfile(next)
    setProfileNotice(false)
    window.location.hash = "#new-case"
  }

  const publishCase = (item: CaseFile): string | null => {
    const next = [item, ...userCases]
    try {
      localStorage.setItem(CASES_KEY, JSON.stringify(next))
    } catch {
      return "This browser is out of space for attached files. Remove a file or use smaller photos, then publish again."
    }
    setUserCases(next)
    shareNext.current = true
    window.location.hash = `#case-detail?id=${item.id}`
    return null
  }

  let view: ReactNode
  if (route.path === "setup-profile") {
    view = (
      <ProfileForm
        existing={profile}
        notice={profileNotice}
        onSave={saveProfile}
      />
    )
  } else if (route.path === "new-case" && profile) {
    view = <NewCase profile={profile} onPublish={publishCase} />
  } else if (route.path === "case-detail") {
    const item =
      allCases.find((candidate) => candidate.id === route.params.get("id")) ||
      allCases[0]
    view = <CaseDetail item={item} shareOpen={shareNext.current} />
    shareNext.current = false
  } else if (route.path === "business-profile" && profile) {
    view = <BusinessProfilePage profile={profile} cases={userCases} />
  } else if (route.path === "about") {
    view = <About />
  } else {
    view = <Home profile={profile} cases={allCases} />
  }

  return (
    <div className="app">
      <Header profile={profile} />
      {view}
    </div>
  )
}
