'use client'

import { forwardRef } from "react"
import { CircleAlert } from "lucide-react"

export type ErrorSummaryItem = {
  /** Field name: the link focuses `[name=…]` inside the form. */
  name: string
  message: string
}

/**
 * One error pattern for every form (GOV.UK Design System "error summary"):
 * at the top of the form, focused after a failed submit, a count in the
 * heading, and each problem a link that moves focus to its field. Inline
 * messages next to each field still say the same thing.
 */
export const ErrorSummary = forwardRef<
  HTMLDivElement,
  {
    items: ErrorSummaryItem[]
    /** Shown when there are no field items, e.g. a server error. */
    fallback?: string | null
    /** Scopes the field lookup, e.g. ".builder-form". */
    formSelector: string
  }
>(function ErrorSummary({ items, fallback, formSelector }, ref) {
  if (items.length === 0 && !fallback) return null
  const heading =
    items.length === 0
      ? fallback
      : items.length === 1
        ? "1 answer needs attention"
        : `${items.length} answers need attention`

  const focusField = (name: string) => {
    const form = document.querySelector(formSelector)
    const field =
      form?.querySelector<HTMLElement>(
        `[name="${name}"]:not([type=hidden]), [data-error-field="${name}"]`,
      ) ?? null
    if (!field) return false
    // Radio groups and custom pickers: focus the checked option or the first.
    const target =
      field.getAttribute("role") === "radiogroup"
        ? field.querySelector<HTMLElement>("[aria-checked='true'], [role=radio]")
        : field.matches("input[type=radio]")
          ? (form?.querySelector<HTMLElement>(`[name="${name}"]:checked`) ?? field)
          : field
    target?.scrollIntoView({ block: "center" })
    target?.focus({ preventScroll: true })
    return true
  }

  return (
    <div
      ref={ref}
      className="error-summary"
      role="alert"
      tabIndex={-1}
      aria-labelledby="error-summary-title"
    >
      <CircleAlert size="var(--icon-size-lg)" aria-hidden="true" />
      <div>
        <h2 id="error-summary-title">{heading}</h2>
        {items.length > 0 && (
          <ul>
            {items.map((item) => (
              <li key={item.name}>
                <a
                  href={`#${item.name}-error`}
                  onClick={(event) => {
                    if (focusField(item.name)) event.preventDefault()
                  }}
                >
                  {item.message}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
})
