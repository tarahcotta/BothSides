import type { ReactNode } from "react"

/**
 * Layout for policy pages. Every policy here is a DRAFT until a lawyer has
 * reviewed it; keep the banner until then.
 */
export function LegalPage({
  kicker,
  title,
  updated,
  intro,
  children,
}: {
  kicker: string
  title: string
  updated: string
  intro: ReactNode
  children: ReactNode
}) {
  return (
    <main className="legal-page">
      <div className="legal-shell">
        <div className="legal-draft" role="note">
          <strong>Draft, not yet reviewed by a lawyer.</strong>
          <span>
            This text explains how BothSides intends to work. It may change
            before it’s final. Items in [brackets] are still to be decided.
          </span>
        </div>
        <span className="section-kicker">{kicker}</span>
        <h1>{title}</h1>
        <p className="legal-updated">Draft dated {updated}</p>
        <div className="legal-intro">{intro}</div>
        <div className="legal-body">{children}</div>
      </div>
    </main>
  )
}
