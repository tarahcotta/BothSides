// Drafts of the case form, kept in this browser so an owner who leaves the
// form (a header link, a closed tab, a crash) finds their work when they come
// back. Only what can be restored is kept: text, choices, dates, and files
// that already finished uploading. Files still waiting for their privacy check
// exist only in memory, so the form warns before leaving while it has any.

import type { TimelineDraft } from "./CaseTimeline"

const PREFIX = "bothsides-case-draft:"
const VERSION = 1

export type CaseDraft<Evidence> = {
  v: number
  savedAt: string
  /** For edits: the published version this draft started from. */
  base?: string
  platform?: string
  rating?: number
  reviewUrl?: string
  reviewer?: string
  review?: string
  statement: string
  evidence: Evidence[]
  timeline: TimelineDraft[]
  editReason?: string
}

export function caseDraftKey(owner: string | number | undefined, slug?: string) {
  return `${PREFIX}${owner ?? "owner"}:${slug ?? "new"}`
}

export function readCaseDraft<Evidence>(key: string): CaseDraft<Evidence> | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    const draft = JSON.parse(raw) as CaseDraft<Evidence>
    if (draft?.v !== VERSION || !Array.isArray(draft.timeline)) return null
    return draft
  } catch {
    return null
  }
}

export function writeCaseDraft<Evidence>(
  key: string,
  draft: Omit<CaseDraft<Evidence>, "v" | "savedAt">,
): string | null {
  const savedAt = new Date().toISOString()
  try {
    window.localStorage.setItem(key, JSON.stringify({ ...draft, v: VERSION, savedAt }))
    return savedAt
  } catch {
    // Storage full or blocked (private mode): the form still works.
    return null
  }
}

export function removeCaseDraft(key: string) {
  try {
    window.localStorage.removeItem(key)
  } catch {}
}

/** On sign-out, so the next person on a shared computer can't read them. */
export function clearCaseDrafts() {
  try {
    const keys: string[] = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)
      if (key?.startsWith(PREFIX)) keys.push(key)
    }
    keys.forEach((key) => window.localStorage.removeItem(key))
  } catch {}
}
