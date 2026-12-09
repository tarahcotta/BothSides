import "server-only"

import { createHash } from "node:crypto"
import postgres from "postgres"

type DatabaseClient = ReturnType<typeof postgres>

let client: DatabaseClient | undefined
let schemaReady: Promise<void> | undefined
let activeConnectionString: string | undefined

async function ensureSchema(sql: DatabaseClient) {
  await sql`
    CREATE TABLE IF NOT EXISTS bothsides_profiles (
      owner_hash TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      review_link TEXT NOT NULL,
      owner_name TEXT NOT NULL,
      instagram_url TEXT,
      facebook_url TEXT,
      tiktok_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`
    CREATE TABLE IF NOT EXISTS bothsides_cases (
      id TEXT PRIMARY KEY,
      owner_hash TEXT NOT NULL REFERENCES bothsides_profiles(owner_hash) ON DELETE CASCADE,
      business_name TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      platform TEXT NOT NULL CHECK (platform IN ('Google', 'Yelp', 'Other')),
      review_url TEXT,
      reviewer TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      review TEXT NOT NULL,
      statement TEXT NOT NULL,
      evidence JSONB NOT NULL DEFAULT '[]'::JSONB,
      display_date TEXT NOT NULL,
      timeline TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `

  await sql`
    CREATE INDEX IF NOT EXISTS bothsides_cases_created_at_idx
    ON bothsides_cases (created_at DESC)
  `
}

export async function getSupabaseDatabase() {
  const sessionPoolerUrl = process.env.SUPABASE_SESSION_POOLER_URL
  const poolerUrl = process.env.SUPABASE_POOLER_URL
  const connectionString =
    sessionPoolerUrl ?? poolerUrl ?? process.env.SUPABASE_DATABASE_URL
  if (!connectionString) {
    throw new Error("A Supabase database URL is not configured")
  }

  if (client && activeConnectionString !== connectionString) {
    await client.end({ timeout: 1 })
    client = undefined
    schemaReady = undefined
  }

  if (!client) {
    const parsedConnection = new URL(connectionString)
    console.info("Supabase database transport", {
      source: sessionPoolerUrl
        ? "session-pooler-variable"
        : poolerUrl
          ? "transaction-pooler-variable"
          : "direct-variable",
      isPoolerHost: parsedConnection.hostname.endsWith(".pooler.supabase.com"),
      port: parsedConnection.port || "default",
    })
  }
  client ??= postgres(connectionString, {
    max: 4,
    prepare: false,
    ssl: "require",
  })
  activeConnectionString = connectionString
  schemaReady ??= ensureSchema(client)
  await schemaReady
  return client
}

export function getOwnerHash(request: Request) {
  const token = request.headers.get("x-bothsides-owner")?.trim()
  if (!token || token.length < 20 || token.length > 200) return null
  return createHash("sha256").update(token).digest("hex")
}

export function logSupabaseDatabaseError(error: unknown) {
  const details =
    error && typeof error === "object"
      ? {
          code:
            "code" in error && typeof error.code === "string"
              ? error.code
              : "unknown",
          name:
            "name" in error && typeof error.name === "string"
              ? error.name
              : "unknown",
        }
      : { code: "unknown", name: "unknown" }
  console.error("Supabase database request failed", details)
}
