"use client"

import { useEffect, useRef } from "react"
import { adSlotFor, adsenseClient, type AdPlacement } from "@/lib/ads"

type AdQueue = unknown[] & {
  requestNonPersonalizedAds?: number
}

declare global {
  interface Window {
    adsbygoogle?: AdQueue
  }
}

const SCRIPT_ID = "bothsides-adsense"

function loadAdSense(client: string) {
  const queue: AdQueue = (window.adsbygoogle = window.adsbygoogle || [])
  // Set before the script runs so no request is ever personalized.
  queue.requestNonPersonalizedAds = 1
  if (document.getElementById(SCRIPT_ID)) return queue
  const script = document.createElement("script")
  script.id = SCRIPT_ID
  script.async = true
  script.crossOrigin = "anonymous"
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`
  document.head.appendChild(script)
  return queue
}

/**
 * One fixed-size, labeled ad. Renders nothing unless ads are switched on for
 * this placement (see src/lib/ads.ts). Only place it below a page's main
 * content, and never on case, form or reviewer pages.
 */
export function AdSlot({ placement }: { placement: AdPlacement }) {
  const slot = adSlotFor(placement)
  const unitRef = useRef<HTMLModElement>(null)

  useEffect(() => {
    const unit = unitRef.current
    if (!slot || !adsenseClient || !unit) return
    const client = adsenseClient
    // Wait a tick: on a direct visit to "/#new-case" the home view mounts for
    // one render before the hash route takes over. Loading Google's script
    // then would set ad cookies on a form page that shows no ad.
    const timer = window.setTimeout(() => {
      // A unit may only be filled once; hash navigation can remount the view.
      if (!unit.isConnected || unit.dataset.adsbygoogleStatus) return
      try {
        loadAdSense(client).push({})
      } catch {
        // A blocked or failed ad script must never break the page.
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [slot])

  if (!slot || !adsenseClient) return null

  return (
    <aside className="ad-slot" aria-label="Advertisement">
      <span className="ad-label" aria-hidden="true">
        Advertisement
      </span>
      <div className="ad-frame">
        <ins
          ref={unitRef}
          className="adsbygoogle ad-unit"
          data-ad-client={adsenseClient}
          data-ad-slot={slot}
        />
      </div>
      <p className="ad-note">
        Ads keep BothSides free. Google picks them without using your browsing
        history, and they never appear on case pages.{" "}
        <a href="/privacy#ads">About ads</a>
      </p>
    </aside>
  )
}
