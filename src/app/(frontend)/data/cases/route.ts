import {
  getOwnerHash,
  getSupabaseDatabase,
  logSupabaseDatabaseError,
} from "@/lib/supabase-db"

export const runtime = "nodejs"

type ReviewPlatform = "Google" | "Yelp" | "Other"

type CaseInput = {
  id: string
  platform: ReviewPlatform
  reviewUrl?: string
  reviewer: string
  rating: number
  review: string
  statement: string
  evidence: string[]
  date: string
  timeline: string
}

function text(value: unknown, max: number) {
  if (typeof value !== "string") return null
  const clean = value.trim()
  return clean && clean.length <= max ? clean : null
}

function optionalUrl(value: unknown) {
  if (value === undefined || value === null || value === "") return undefined
  const clean = text(value, 500)
  if (!clean) return null
  try {
    const parsed = new URL(clean)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? clean
      : null
  } catch (error) {
    logSupabaseDatabaseError(error)
    return null
  }
}

function parseCase(value: unknown): CaseInput | null {
  if (!value || typeof value !== "object") return null
  const input = value as Record<string, unknown>
  const evidence = Array.isArray(input.evidence)
    ? input.evidence
        .slice(0, 20)
        .map((item) => text(item, 200))
        .filter((item): item is string => Boolean(item))
    : []
  const platform =
    input.platform === "Google" ||
    input.platform === "Yelp" ||
    input.platform === "Other"
      ? input.platform
      : null
  const rating =
    typeof input.rating === "number" &&
    Number.isInteger(input.rating) &&
    input.rating >= 1 &&
    input.rating <= 5
      ? input.rating
      : null
  const reviewUrl = optionalUrl(input.reviewUrl)
  const result = {
    id: text(input.id, 180),
    platform,
    reviewUrl,
    reviewer: text(input.reviewer, 160),
    rating,
    review: text(input.review, 8000),
    statement: text(input.statement, 12000),
    evidence,
    date: text(input.date, 80),
    timeline: text(input.timeline, 160),
  }

  if (
    !result.id ||
    !/^[a-z0-9-]+$/.test(result.id) ||
    !result.platform ||
    result.reviewUrl === null ||
    !result.reviewer ||
    !result.rating ||
    !result.review ||
    !result.statement ||
    !result.date ||
    !result.timeline
  ) {
    return null
  }

  return result as CaseInput
}

function toCase(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    businessName: String(row.business_name),
    category: String(row.category),
    location: String(row.location),
    platform: String(row.platform) as ReviewPlatform,
    reviewUrl: row.review_url ? String(row.review_url) : undefined,
    reviewer: String(row.reviewer),
    rating: Number(row.rating),
    review: String(row.review),
    statement: String(row.statement),
    evidence: Array.isArray(row.evidence)
      ? row.evidence.map((item) => String(item))
      : [],
    date: String(row.display_date),
    timeline: String(row.timeline),
  }
}

export async function GET() {
  try {
    const sql = await getSupabaseDatabase()
    const rows = await sql`
      SELECT id, business_name, category, location, platform, review_url,
             reviewer, rating, review, statement, evidence, display_date, timeline
      FROM bothsides_cases
      ORDER BY created_at DESC
      LIMIT 100
    `
    return Response.json({ cases: rows.map(toCase) })
  } catch (error) {
    logSupabaseDatabaseError(error)
    return Response.json(
      { error: "Could not load published cases." },
      { status: 503 },
    )
  }
}

export async function POST(request: Request) {
  const ownerHash = getOwnerHash(request)
  if (!ownerHash) {
    return Response.json({ error: "Missing owner session." }, { status: 401 })
  }

  let caseFile: CaseInput | null = null
  try {
    caseFile = parseCase(await request.json())
  } catch {
    caseFile = null
  }
  if (!caseFile) {
    return Response.json(
      { error: "Check the review and statement fields." },
      { status: 400 },
    )
  }

  try {
    const sql = await getSupabaseDatabase()
    const profiles = await sql`
      SELECT name, category, city, state
      FROM bothsides_profiles
      WHERE owner_hash = ${ownerHash}
      LIMIT 1
    `
    const profile = profiles[0]
    if (!profile) {
      return Response.json(
        { error: "Create a business profile before publishing a case." },
        { status: 409 },
      )
    }

    const businessName = String(profile.name)
    const category = String(profile.category)
    const location = `${String(profile.city)}, ${String(profile.state).toUpperCase()}`
    await sql`
      INSERT INTO bothsides_cases (
        id, owner_hash, business_name, category, location, platform, review_url,
        reviewer, rating, review, statement, evidence, display_date, timeline
      ) VALUES (
        ${caseFile.id}, ${ownerHash}, ${businessName}, ${category}, ${location},
        ${caseFile.platform}, ${caseFile.reviewUrl ?? null}, ${caseFile.reviewer},
        ${caseFile.rating}, ${caseFile.review}, ${caseFile.statement},
        ${sql.json(caseFile.evidence)}, ${caseFile.date}, ${caseFile.timeline}
      )
    `

    return Response.json({
      case: {
        ...caseFile,
        businessName,
        category,
        location,
      },
    })
  } catch {
    return Response.json(
      { error: "Could not publish this case." },
      { status: 503 },
    )
  }
}
