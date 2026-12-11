import { ArrowRight } from "lucide-react"
import { SitePage } from "./BothSidesApp"

/**
 * Shown for a case link that no longer works (notFound() in a page) and, via
 * [...missing], for any other unknown address, so a mistyped or removed link
 * still lands inside the site with its header, footer and lang attribute.
 */
export default function NotFound() {
  return (
    <SitePage>
      <main className="form-page">
        <div className="form-shell">
          <div className="form-heading">
            <span className="section-kicker">Page not found</span>
            <h1>We can’t find that page.</h1>
            <p>
              The link may be mistyped, or the case may have been removed by
              the business or taken down after a report.
            </p>
          </div>
          <a className="text-link" href="/#home?section=cases">
            Browse public cases <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </main>
    </SitePage>
  )
}
