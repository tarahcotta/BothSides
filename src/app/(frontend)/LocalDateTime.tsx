'use client'

import { useEffect, useState } from "react"

const dateTimeFormat = (timeZone: string | undefined, withTime: boolean) =>
  new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    ...(withTime
      ? { hour: "numeric", minute: "2-digit", timeZoneName: "short" }
      : {}),
    timeZone,
  })

/**
 * A date and time in the reader's own time zone. The server renders UTC (it
 * can't know the reader's zone), then the browser swaps in local time.
 */
export function LocalDateTime({
  iso,
  fallback,
  withTime = true,
}: {
  iso?: string
  fallback: string
  /** False for a date alone, still in the reader's zone so it lines up. */
  withTime?: boolean
}) {
  const date = iso ? new Date(iso) : null
  const valid = date && !Number.isNaN(date.getTime())
  const format = (zone?: string) =>
    dateTimeFormat(zone, withTime).format(date!).replace(" at ", ", ")
  const [text, setText] = useState(() => (valid ? format("UTC") : fallback))
  useEffect(() => {
    if (valid) setText(format())
    // Recompute only when the timestamp changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso])
  if (!valid) return <>{fallback}</>
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  )
}
