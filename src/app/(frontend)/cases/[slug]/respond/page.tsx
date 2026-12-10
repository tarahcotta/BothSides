import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ReviewerRespond } from "../../../ReviewerRespond"
import { isPayloadUnavailable, toCaseFile } from "@/lib/cases"
import { findBySlug } from "@/lib/payload"
import type { Case } from "@/payload-types"

// Same lifecycle as the case page: rendered on first request, then cached
// until the Cases hooks revalidate it. The visitor's own reply loads in the
// browser through server actions, so nothing personal is cached here.
export const dynamicParams = true

export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ slug: string }> }

export const metadata: Metadata = {
  title: "Add your side | BothSides",
  robots: { index: false },
}

export default async function RespondPage({ params }: Props) {
  const { slug } = await params
  let item: ReturnType<typeof toCaseFile> | null = null
  try {
    const doc = await findBySlug("cases", slug, { depth: 1 })
    item = doc ? toCaseFile(doc as Case) : null
  } catch (error) {
    if (!isPayloadUnavailable(error)) throw error
  }
  if (!item?.slug) notFound()
  return (
    <div className="app">
      <ReviewerRespond
        item={{
          slug: item.slug,
          businessName: item.businessName,
          reviewer: item.reviewer,
          rating: item.rating,
          review: item.review,
          platform: item.platform,
          reviewUrl: item.reviewUrl,
          date: item.date,
        }}
      />
    </div>
  )
}
