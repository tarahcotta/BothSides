import type { Metadata } from "next"
import { SitePage } from "../../BothSidesApp"
import { TurnOffReviewerEmails } from "../../EmailNotices"

export const metadata: Metadata = {
  title: "Email notices | BothSides",
  robots: { index: false, follow: false },
}

/** Static page; the signed link's parameters are read in the browser. */
export default function TurnOffReviewerEmailsPage() {
  return (
    <SitePage>
      <TurnOffReviewerEmails />
    </SitePage>
  )
}
