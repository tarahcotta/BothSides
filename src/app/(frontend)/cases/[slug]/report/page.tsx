import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { SitePage } from "../../../BothSidesApp"
import { ReportForm } from "../../../ReportForm"
import { loadPublicCase } from "@/lib/cases"

// Rendered on first request and cached like the case page; the Cases and
// EvidenceFiles hooks revalidate it when the case or its files change.
export const dynamicParams = true

export function generateStaticParams() {
  return []
}

export const metadata: Metadata = {
  title: "Report a case | BothSides",
  robots: { index: false, follow: false },
}

type Props = { params: Promise<{ slug: string }> }

export default async function ReportCasePage({ params }: Props) {
  const { slug } = await params
  const item = await loadPublicCase(slug)
  if (!item) notFound()
  return (
    <SitePage>
      <ReportForm item={item} />
    </SitePage>
  )
}
