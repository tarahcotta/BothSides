import type { Metadata } from "next"
import { SitePage } from "../BothSidesApp"
import { FindCaseToReport } from "../ReportForm"

export const metadata: Metadata = {
  title: "Report a case | BothSides",
  description: "Ask BothSides to review a case or take down a file.",
}

export default function ReportPage() {
  return (
    <SitePage>
      <FindCaseToReport />
    </SitePage>
  )
}
