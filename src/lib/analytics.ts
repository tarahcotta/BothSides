import { track } from "@vercel/analytics"
import type { ReviewPlatform } from "./case-types"

/**
 * The owner funnel, from opening the case form to pasting the reply on the
 * review site, plus where case-page readers come from.
 *
 * Privacy rule: events never carry names, review text, slugs, full URLs or
 * referrer addresses. Only the fixed values typed below are sent, so nothing
 * can identify a reviewer, an owner, or a reader.
 */
export type VisitSource = "google" | "yelp" | "other-site" | "direct"

type FunnelEvents = {
  /** The owner opened the new-case form. */
  "Case started": Record<string, never>
  /** The case was saved and its public page opened for the first time. */
  "Case published": { platform: ReviewPlatform }
  /** The owner saved an edit to a published case. */
  "Case edited": { reason: "given" | "none" }
  "Case link copied": { platform: ReviewPlatform }
  "Case reply copied": { platform: ReviewPlatform; edited: boolean }
  /** A reader (not the owner) opened a case page. */
  "Case visited": { source: VisitSource; platform: ReviewPlatform }
  /** The owner asked for an AI draft of a file description. */
  "Description suggested": { result: "ready" | "failed" }
  /** The owner put an AI draft into the description field. */
  "Description suggestion used": { replaced: boolean }
}

export function trackEvent<Name extends keyof FunnelEvents>(
  name: Name,
  properties: FunnelEvents[Name],
) {
  try {
    // Events fired while the page first loads can run before <Analytics />
    // sets up its queue, and track() drops them. Set up the same queue here;
    // the analytics script replays it once it loads.
    const w = window as typeof window & {
      va?: (...params: unknown[]) => void
      vaq?: unknown[][]
    }
    w.va ??= (...params: unknown[]) => {
      ;(w.vaq ??= []).push(params)
    }
    track(name, properties)
  } catch {
    // Analytics must never break the page.
  }
}

/**
 * Where a visit came from, reduced to a category. The Google and Yelp apps
 * send `android-app://` referrers; iOS apps and many in-app browsers send
 * none, so "direct" also includes app visits and typed links.
 */
export function visitSourceOf(referrer: string, ownHost: string): VisitSource | null {
  if (!referrer) return "direct"
  let host = ""
  try {
    host = new URL(referrer).hostname.toLowerCase()
  } catch {
    return "other-site"
  }
  // Moving around inside BothSides isn't a visit from outside.
  if (host === ownHost.toLowerCase()) return null
  if (/(^|\.)google\.[a-z.]+$/.test(host) || host.startsWith("com.google.")) {
    return "google"
  }
  if (/(^|\.)yelp\.[a-z.]+$/.test(host) || host === "com.yelp.android") {
    return "yelp"
  }
  return "other-site"
}
