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
  file?: EvidenceFile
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
  evidence: EvidenceItem[]
  date: string
  timeline: string
}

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
  user: { name: string; email: string; avatarUrl?: string }
  profile: BusinessProfile | null
  cases: CaseFile[]
}
