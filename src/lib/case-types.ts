import type { EvidenceSource, RecordCheckAnswer } from "./evidence-rules"
import type { TimelineEventType } from "./timeline-rules"
export type ReviewPlatform = "Google" | "Yelp" | "Other"

export type BusinessProfile = {
  /** Server id once the profile is saved to Payload. */
  id?: string | number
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

export type EvidenceFile = {
  /** Server id of the uploaded file (evidence-files collection). */
  id: string
  url: string
  name: string
  type: string
  size: number
  sha256: string
}

export type EvidenceItem = {
  id: string
  label: string
  /** The owner's words for what the file shows; its text alternative. */
  description?: string
  file?: EvidenceFile
  /** True when moderators took the file down after a report. */
  removed?: boolean
  /** Who made the record, as the business states it. Unset on older cases. */
  source?: EvidenceSource
  /**
   * The verified reviewer's answer for a customer-signed file. Unset means
   * unconfirmed: nobody has checked the business's label.
   */
  check?: RecordCheckAnswer
}

/** A date the business put on the case timeline. */
export type TimelineEvent = {
  /** Row id; date checks are keyed by it. */
  id: string
  type: TimelineEventType
  /** "2026-03-14", or "2026-03" when only the month is known. */
  date: string
  note?: string
  /** Evidence file the business says shows this date. */
  fileId?: string
  /** The verified reviewer's answer about this exact date, if any. */
  check?: RecordCheckAnswer
  /**
   * True when the reviewer disputed an earlier date on this row and the
   * business has since changed it. Editing a date can't erase a dispute.
   */
  disputedEarlier?: boolean
}

export type CaseFile = {
  id: string
  /** Public URL slug (/cases/[slug]) for cases saved on the server. */
  slug?: string
  businessName: string
  category: string
  location: string
  platform: ReviewPlatform
  reviewUrl?: string
  reviewer: string
  rating: number
  review: string
  statement: string
  /**
   * True once the business published a statement after using the tone fixes
   * in "Check my statement". The case page says so.
   */
  toneEdited?: boolean
  evidence: EvidenceItem[]
  /**
   * When the case was published on BothSides, formatted. Not when the review
   * was posted: that's the "review" row in `events`.
   */
  date: string
  /** ISO publish time, so the page can show the date in the reader's zone. */
  publishedAt?: string
  timeline: string
  /** Dated events from the business. Unset on cases from before timelines. */
  events?: TimelineEvent[]
  /** Formatted date of the last edit readers can see; unset if never edited. */
  updated?: string
  /** ISO time of that edit, so the page can show it in the reader's time zone. */
  updatedAt?: string
  /** The owner's optional reason for the latest edit. */
  updateReason?: string
  /** Earlier versions, newest first. */
  revisions?: CaseRevision[]
  /**
   * True when moderators hid the case after a report. Only the business that
   * published it can still load it.
   */
  hidden?: boolean
  /** The business took this case down; readers get "page not found". */
  unpublished?: boolean
}

/** What a case said before an edit replaced it. */
export type CaseRevision = {
  id: string
  /** Formatted date this version stopped being current. */
  replaced: string
  /** ISO time this version stopped being current. */
  replacedAt: string
  /** The owner's optional reason for the edit that replaced this version. */
  reason?: string
  platform: ReviewPlatform
  rating: number
  reviewer: string
  review: string
  reviewUrl?: string
  statement: string
  timeline: string
  events: TimelineEvent[]
  evidence: EvidenceItem[]
}

/** Longest "reason for this edit" an owner can give. */
export const EDIT_REASON_MAX = 200

export type FieldErrors = Record<string, string>

export type ActionResult<T> =
  | ({ ok: true } & T)
  | {
      ok: false
      error: string
      fieldErrors?: FieldErrors
      /** "signin" when the owner must sign in with Google again. */
      code?: "signin"
    }

/** The signed-in business owner as the app sees them. */
export type OwnerSession = {
  user: {
    name: string
    email: string
    avatarUrl?: string
    /** Emails when the reviewer replies or answers (users.reviewerEmails). */
    reviewerEmails: boolean
  }
  profile: BusinessProfile | null
  cases: CaseFile[]
  /** "Suggest a description" (AI drafts of file descriptions) can run here. */
  aiDescriptions: boolean
}

/** The reviewer's published reply to a case, as readers see it. */
export type ReviewerReply = {
  response: string
  /** Formatted date it went public. */
  published: string
  /** ISO time it went public, for the case timeline. */
  publishedAt?: string
  /** Formatted date of the last edit after publishing; unset if never. */
  updated?: string
  /** Earlier wordings, newest first. */
  revisions: { id: string; replaced: string; response: string }[]
}

/** What the signed-in visitor's own reply to a case looks like to them. */
export type OwnReviewerReply = {
  id: string
  response: string
  status: "pending" | "published" | "declined"
  claimCode: string
  codeAdded: boolean
  declineReason?: string
}

/** A customer-signed record the verified reviewer can confirm or dispute. */
export type RecordToCheck = {
  fileId: string
  label: string
  url: string
  kind: "PDF" | "Image"
  answer?: RecordCheckAnswer
}

/** A date on the timeline the verified reviewer can confirm or dispute. */
export type DateToCheck = {
  eventId: string
  type: TimelineEventType
  date: string
  note?: string
  answer?: RecordCheckAnswer
  /** The reviewer disputed an earlier date on this row. */
  disputedEarlier?: boolean
}

export type ReviewerState =
  | { signedIn: false }
  | { signedIn: true; isOwner: true }
  | {
      signedIn: true
      isOwner: false
      reply: OwnReviewerReply | null
      /** Someone else's reply is already public on this case. */
      answeredByOther: boolean
    }
