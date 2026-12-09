import {
  getOwnerHash,
  getSupabaseDatabase,
  logSupabaseDatabaseError,
} from "@/lib/supabase-db"

export const runtime = "nodejs"

type ProfileInput = {
  name: string
  category: string
  city: string
  state: string
  reviewLink: string
  ownerName: string
  instagramUrl?: string
  facebookUrl?: string
  tiktokUrl?: string
}

const limits = {
  name: 120,
  category: 120,
  city: 120,
  state: 64,
  ownerName: 120,
  url: 500,
} as const

function text(value: unknown, max: number) {
  if (typeof value !== "string") return null
  const clean = value.trim()
  return clean && clean.length <= max ? clean : null
}

function url(value: unknown, required: boolean) {
  if ((value === undefined || value === null || value === "") && !required) {
    return undefined
  }
  const clean = text(value, limits.url)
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

function parseProfile(value: unknown): ProfileInput | null {
  if (!value || typeof value !== "object") return null
  const input = value as Record<string, unknown>
  const profile = {
    name: text(input.name, limits.name),
    category: text(input.category, limits.category),
    city: text(input.city, limits.city),
    state: text(input.state, limits.state),
    reviewLink: url(input.reviewLink, true),
    ownerName: text(input.ownerName, limits.ownerName),
    instagramUrl: url(input.instagramUrl, false),
    facebookUrl: url(input.facebookUrl, false),
    tiktokUrl: url(input.tiktokUrl, false),
  }

  if (
    !profile.name ||
    !profile.category ||
    !profile.city ||
    !profile.state ||
    !profile.reviewLink ||
    !profile.ownerName ||
    profile.instagramUrl === null ||
    profile.facebookUrl === null ||
    profile.tiktokUrl === null
  ) {
    return null
  }

  return profile as ProfileInput
}

function toProfile(row: Record<string, unknown>): ProfileInput {
  return {
    name: String(row.name),
    category: String(row.category),
    city: String(row.city),
    state: String(row.state),
    reviewLink: String(row.review_link),
    ownerName: String(row.owner_name),
    instagramUrl: row.instagram_url ? String(row.instagram_url) : undefined,
    facebookUrl: row.facebook_url ? String(row.facebook_url) : undefined,
    tiktokUrl: row.tiktok_url ? String(row.tiktok_url) : undefined,
  }
}

export async function GET(request: Request) {
  const ownerHash = getOwnerHash(request)
  if (!ownerHash) {
    return Response.json({ error: "Missing owner session." }, { status: 401 })
  }

  try {
    const sql = await getSupabaseDatabase()
    const rows = await sql`
      SELECT name, category, city, state, review_link, owner_name,
             instagram_url, facebook_url, tiktok_url
      FROM bothsides_profiles
      WHERE owner_hash = ${ownerHash}
      LIMIT 1
    `
    return Response.json({ profile: rows[0] ? toProfile(rows[0]) : null })
  } catch (error) {
    logSupabaseDatabaseError(error)
    return Response.json(
      { error: "Could not load the business profile." },
      { status: 503 },
    )
  }
}

export async function PUT(request: Request) {
  const ownerHash = getOwnerHash(request)
  if (!ownerHash) {
    return Response.json({ error: "Missing owner session." }, { status: 401 })
  }

  let profile: ProfileInput | null = null
  try {
    profile = parseProfile(await request.json())
  } catch {
    profile = null
  }
  if (!profile) {
    return Response.json(
      { error: "Check the profile fields and URLs." },
      { status: 400 },
    )
  }

  try {
    const sql = await getSupabaseDatabase()
    await sql`
      INSERT INTO bothsides_profiles (
        owner_hash, name, category, city, state, review_link, owner_name,
        instagram_url, facebook_url, tiktok_url
      ) VALUES (
        ${ownerHash}, ${profile.name}, ${profile.category}, ${profile.city},
        ${profile.state}, ${profile.reviewLink}, ${profile.ownerName},
        ${profile.instagramUrl ?? null}, ${profile.facebookUrl ?? null},
        ${profile.tiktokUrl ?? null}
      )
      ON CONFLICT (owner_hash) DO UPDATE SET
        name = EXCLUDED.name,
        category = EXCLUDED.category,
        city = EXCLUDED.city,
        state = EXCLUDED.state,
        review_link = EXCLUDED.review_link,
        owner_name = EXCLUDED.owner_name,
        instagram_url = EXCLUDED.instagram_url,
        facebook_url = EXCLUDED.facebook_url,
        tiktok_url = EXCLUDED.tiktok_url,
        updated_at = NOW()
    `
    return Response.json({ profile })
  } catch {
    return Response.json(
      { error: "Could not save the business profile." },
      { status: 503 },
    )
  }
}
