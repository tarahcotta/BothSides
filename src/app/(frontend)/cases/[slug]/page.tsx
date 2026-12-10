import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PublicCasePage } from "../../BothSidesApp"
import { isPayloadUnavailable, toCaseFile } from "@/lib/cases"
import { findBySlug } from "@/lib/payload"
import { loadReviewerReply } from "@/lib/reviewer-replies"
import type { Case } from "@/payload-types"

// Cases are created at runtime. Each page is rendered on first request, then
// served from the cache until the Cases/BusinessProfiles hooks revalidate it.
export const dynamicParams = true

export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ slug: string }> }

async function loadCase(slug: string) {
  try {
    const doc = await findBySlug("cases", slug, { depth: 1 })
    return doc ? toCaseFile(doc as Case) : null
  } catch (error) {
    // No Payload backend (Vercel previews): show the not-found page.
    if (isPayloadUnavailable(error)) return null
    throw error
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const item = await loadCase(slug)
  if (!item) return {}
  const title = `${item.businessName} responds to a ${item.platform} review`
  const description = item.statement.slice(0, 160)
  return {
    title: `${title} | BothSides`,
    description,
    openGraph: { title, description, type: "article" },
  }
}

export default async function CasePage({ params }: Props) {
  const { slug } = await params
  const item = await loadCase(slug)
  if (!item) notFound()
  const reviewerReply = await loadReviewerReply(item.id)
  return <PublicCasePage item={item} reviewerReply={reviewerReply} />
}
