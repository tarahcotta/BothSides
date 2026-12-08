import {
  FormEvent,
  ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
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
  MapPin,
  Menu,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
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

type CaseFile = {
  id: string
  businessName: string
  category: string
  location: string
  platform: "Google" | "Yelp"
  reviewUrl?: string
  reviewer: string
  rating: number
  review: string
  statement: string
  evidence: string[]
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
    evidence: ["Signed diagnostic authorization", "Call log", "Estimate #1042"],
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
      "Reservation activity",
      "Itemized receipt",
      "Manager incident note",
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
    evidence: ["GPS arrival record", "Call attempts", "Service agreement"],
    date: "March 8, 2025",
    timeline:
      "10:12 AM · Arrival   /   10:15–10:31 AM · Contact attempts   /   10:36 AM · Departure",
  },
]

function readProfile(): BusinessProfile | null {
  try {
    return JSON.parse(localStorage.getItem(PROFILE_KEY) || "null")
  } catch {
    return null
  }
}

function readCases(): CaseFile[] {
  try {
    return JSON.parse(localStorage.getItem(CASES_KEY) || "[]")
  } catch {
    return []
  }
}

function routeFromHash() {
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

function PlatformBadge({ platform }: { platform: "Google" | "Yelp" }) {
  return (
    <span className={`platform platform-${platform.toLowerCase()}`}>
      <span>{platform === "Google" ? "G" : "Y"}</span>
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
                <BadgeCheck size={iconSize.sm} />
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
        <div className="verified-label">
          <BadgeCheck size={iconSize.sm} /> Verified owner record
        </div>
        <h3>{item.businessName}</h3>
        <p>{item.statement}</p>
        <div className="receipt-line">
          <FileCheck2 size={iconSize.sm} />
          {item.evidence.length} supporting records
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
          <div className="hero-preview" aria-label="Example verified case">
            <div className="preview-top">
              <LogoMark className="mini-logo" />
              <span>VERIFIED CASE FILE</span>
              <span className="case-number">#1042</span>
            </div>
            <div className="preview-business">
              <div className="business-avatar">HA</div>
              <div>
                <strong>Harbor Street Auto</strong>
                <span>Portland, Maine</span>
              </div>
              <BadgeCheck className="verified-icon" size={iconSize.lg} />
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
                  <Check size={iconSize.xs} /> 3 records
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
            <span className="section-kicker">WHY BOTHSIDES EXISTS</span>
            <h1>A fair record for businesses caught in the middle.</h1>
            <p>
              I created BothSides after watching a good business inherit a
              reputation it did not earn—and seeing how hard it was to set the
              record straight.
            </p>
            <div className="about-actions">
              <a className="btn btn-primary btn-large" href="#setup-profile">
                Tell your side <ArrowRight size={iconSize.sm} />
              </a>
              <a className="browse-link" href="#home?section=cases">
                Explore public cases <ArrowDown size={iconSize.sm} />
              </a>
            </div>
          </div>

          <aside className="origin-card">
            <div className="origin-icon">
              <Sparkles size={iconSize.lg} />
            </div>
            <span>THE MOMENT THAT STARTED IT</span>
            <blockquote>
              “The review was hurting his shop, but it was not even about his
              business.”
            </blockquote>
            <p>
              That gap between what happened and what people saw online became
              the reason to build something better.
            </p>
          </aside>
        </section>

        <section className="about-story">
          <article className="story-copy">
            <span className="section-kicker">A PERSONAL START</span>
            <h2>My father’s new shop inherited an old problem.</h2>
            <p>
              My father recently opened his own auto shop. As he worked to earn
              the trust of his customers, he found reviews attached to the
              business that had been posted before he took over. He was not
              responsible for those experiences, but getting the reviews
              removed proved frustrating and difficult.
            </p>
            <p>
              The confusion went beyond the change in ownership. A tow truck
              company operates on the land next to his shop and has a similar
              name. Customers often leave negative reviews meant for that
              company on my father’s business profile instead. To someone
              browsing online, the mistake is nearly impossible to see.
            </p>
            <div className="story-callout">
              <MapPin size={iconSize.lg} />
              <p>
                Two nearby businesses. Similar names. One review profile taking
                the blame.
              </p>
            </div>
          </article>

          <aside className="about-principles">
            <span className="section-kicker">WHAT BUSINESSES NEED</span>
            <div className="principle">
              <FileCheck2 size={iconSize.lg} />
              <div>
                <strong>A place for verifiable context</strong>
                <p>
                  Not a heated reply—a clear account supported by records.
                </p>
              </div>
            </div>
            <div className="principle">
              <Link2 size={iconSize.lg} />
              <div>
                <strong>One link that tells the full story</strong>
                <p>
                  Easy to share wherever an incomplete review appears.
                </p>
              </div>
            </div>
            <div className="principle">
              <ShieldCheck size={iconSize.lg} />
              <div>
                <strong>Trust earned through transparency</strong>
                <p>
                  Readers can weigh both sides and decide for themselves.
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
            <span className="section-kicker">THE BELIEF BEHIND THE PRODUCT</span>
            <h2>Fairness does not mean silencing criticism.</h2>
            <p>
              BothSides gives responsible owners a durable way to add factual
              context when a review is mistaken, incomplete, or attached to the
              wrong business. The goal is simple: help people judge the full
              record, not just the loudest version of it.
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
                Readers need to know which verified business is responding.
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
                hint="For verification only. This name stays private."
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
  onPublish: (item: CaseFile) => void
}) {
  const [platform, setPlatform] = useState<"Google" | "Yelp">("Google")
  const [rating, setRating] = useState(1)
  const [notes, setNotes] = useState("")
  const [originalNotes, setOriginalNotes] = useState("")
  const [polished, setPolished] = useState(false)
  const [evidence, setEvidence] = useState<string[]>([])
  const [evidenceInput, setEvidenceInput] = useState("")

  const polish = () => {
    if (!notes.trim()) return
    setOriginalNotes(notes)
    const cleaned = notes
      .split(/\n|•|-/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(" ")
    setNotes(
      `Our records show the following: ${cleaned} We have attached the relevant documentation so readers can review the complete context and timeline.`,
    )
    setPolished(true)
  }

  const addEvidence = () => {
    const value = evidenceInput.trim()
    if (value) {
      setEvidence([...evidence, value])
      setEvidenceInput("")
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const id = `${profile.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")}-${Date.now().toString().slice(-5)}`
    onPublish({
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
      evidence: evidence.length ? evidence : ["Owner statement"],
      date: new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      timeline: `Case record published ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`,
    })
  }

  return (
    <main className="builder-page">
      <div className="builder-shell">
        <div className="builder-top">
          <a className="back-link" href="#home">
            <ArrowLeft size={iconSize.sm} /> Exit builder
          </a>
          <div className="publishing-as">
            <span>Publishing as</span>
            <strong>
              <BadgeCheck size={iconSize.sm} /> {profile.name}
            </strong>
            <a href="#setup-profile">Edit profile</a>
          </div>
        </div>
        <div className="builder-heading">
          <div>
            <h1>Show what happened—and what your records support.</h1>
            <p>
              Keep it factual. Add the timeline, your response, and the records
              you can provide.
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="builder-form">
          <section className="form-section">
            <div className="section-number">1</div>
            <div className="section-content">
              <h2>Original customer review</h2>
              <p>Copy the review exactly as it appears on the platform.</p>
              <div className="platform-toggle">
                {(["Google", "Yelp"] as const).map((item) => (
                  <button
                    type="button"
                    aria-pressed={platform === item}
                    className={platform === item ? "active" : ""}
                    onClick={() => setPlatform(item)}
                    key={item}
                  >
                    <span>{item === "Google" ? "G" : "Y"}</span>
                    {item}
                    {platform === item && <Check size={iconSize.xs} />}
                  </button>
                ))}
              </div>
              <div className="form-grid review-grid">
                <div className="full-span">
                  <Field
                    label={`Link to this ${platform} review`}
                    hint="Paste the URL for the exact review this case addresses."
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
                <Field label="Reviewer name or handle">
                  <input
                    name="reviewer"
                    required
                    autoComplete="off"
                    placeholder="e.g. J. Daniels"
                  />
                </Field>
                <Field label="Star rating">
                  <RatingPicker value={rating} onChange={setRating} />
                </Field>
                <div className="full-span">
                  <Field label="Review text">
                    <textarea
                      name="review"
                      required
                      autoComplete="off"
                      rows={5}
                      placeholder="Paste the full review here…"
                    />
                  </Field>
                </div>
              </div>
            </div>
          </section>

          <section className="form-section">
            <div className="section-number">2</div>
            <div className="section-content">
              <h2>Your perspective</h2>
              <p>
                Start with rough notes. Include what was agreed, what your team
                did, and when each step happened.
              </p>
              <Field label="What actually happened?">
                <textarea
                  required
                  name="statement"
                  autoComplete="off"
                  rows={8}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={
                    "Paste rough bullet points, timeline, or notes\n\n• What happened?\n• What did your team do?\n• What documentation supports it?"
                  }
                />
              </Field>
              <div className="ai-row">
                {polished ? (
                  <button
                    type="button"
                    className="ai-button"
                    onClick={() => {
                      setNotes(originalNotes)
                      setPolished(false)
                    }}
                  >
                    <RotateCcw size={iconSize.sm} /> Undo / Revert to Notes
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ai-button"
                    onClick={polish}
                    disabled={!notes.trim()}
                  >
                    <Sparkles size={iconSize.sm} /> Polish with AI
                  </button>
                )}
                <span>
                  {polished
                    ? "Rewritten for clarity. Check every detail before publishing."
                    : "Turns your notes into a neutral statement without adding claims."}
                </span>
              </div>
            </div>
          </section>

          <section className="form-section">
            <div className="section-number">3</div>
            <div className="section-content">
              <h2>Supporting records</h2>
              <p>
                Name the documents that support your account. Do not include
                private customer information.
              </p>
              <div className="evidence-entry">
                <FileText size={iconSize.lg} />
                <input
                  value={evidenceInput}
                  name="evidence"
                  aria-label="Supporting record name"
                  autoComplete="off"
                  onChange={(e) => setEvidenceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addEvidence()
                    }
                  }}
                  placeholder='e.g. "Invoice #1042" or "CCTV Timestamp Log"'
                />
                <Button type="button" variant="secondary" onClick={addEvidence}>
                  Add record
                </Button>
              </div>
              {evidence.length > 0 && (
                <div className="evidence-list">
                  {evidence.map((item, index) => (
                    <span key={`${item}-${index}`}>
                      <FileCheck2 size={iconSize.xs} />
                      {item}
                      <button
                        type="button"
                        aria-label={`Remove ${item}`}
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
            </div>
          </section>
          <div className="publish-bar">
            <div>
              <ShieldCheck size={iconSize.lg} />
              <span>
                <strong>Ready to publish?</strong>Anyone with the link will be
                able to read this case.
              </span>
            </div>
            <Button type="submit">
              Publish Case & Generate Link <ArrowRight size={iconSize.sm} />
            </Button>
          </div>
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
            <div className="verified-label">
              <BadgeCheck size={iconSize.sm} /> Verified business owner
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
              <ShieldCheck size={iconSize.lg} />
              <div>
                <strong>Verified owner record</strong>
                <span>Published by {item.businessName}</span>
              </div>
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
              <div>
                {item.evidence.map((file) => (
                  <span key={file}>
                    <FileCheck2 size={iconSize.sm} />
                    {file}
                  </span>
                ))}
              </div>
            </div>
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
            remove reviews or decide which side is right.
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
            <div className="verified-label light">
              <BadgeCheck size={iconSize.sm} /> Verified business profile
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

  const publishCase = (item: CaseFile) => {
    const next = [item, ...userCases]
    localStorage.setItem(CASES_KEY, JSON.stringify(next))
    setUserCases(next)
    shareNext.current = true
    window.location.hash = `#case-detail?id=${item.id}`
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
