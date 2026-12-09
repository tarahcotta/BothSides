/**
 * Payload config for running outside Figma Make (Vercel previews and
 * production). Figma Make never loads this file: payload.config.ts only
 * imports it when the app runs on Vercel or PAYLOAD_STANDALONE=true.
 *
 * Figma Make supplies the database, file storage and secret through
 * buildFigmaConfig(). Here they come from environment variables set in the
 * Vercel project:
 *   DATABASE_URL           Neon Postgres (Vercel Marketplace integration;
 *                          POSTGRES_URL also works)
 *   PAYLOAD_SECRET         long random string, used to sign login tokens
 *   BLOB_READ_WRITE_TOKEN  Vercel Blob store connected to the project
 */
import path from 'path'
import { fileURLToPath } from 'url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import { buildConfig, type Config } from 'payload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Thrown when a required environment variable is missing, so pages that read
 * Payload at build time can fall back instead of failing the whole build.
 * See isPayloadUnavailable() in src/lib/cases.ts.
 */
export class PayloadBackendUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PayloadBackendUnavailableError'
  }
}

function requireEnv(...names: string[]) {
  const value = names.map((name) => process.env[name]).find(Boolean)
  if (!value) {
    throw new PayloadBackendUnavailableError(
      `${names.join(' or ')} is not set. Add it in the Vercel project's environment variables to enable Payload outside Figma Make.`,
    )
  }
  return value
}

export function buildStandaloneConfig(config: Omit<Config, 'db' | 'secret'>) {
  const db = postgresAdapter({
    pool: { connectionString: requireEnv('DATABASE_URL', 'POSTGRES_URL') },
    // Figma's database uses string IDs; UUIDs keep payload-types.ts the same.
    idType: 'uuid',
    // Postgres needs a migration for every schema change. They live outside
    // src/migrations because Figma Make must never run them, and
    // vercel/build.sh applies them with `payload migrate` before `next build`.
    // After changing a collection, run vercel/new-migration.sh.
    migrationDir: path.resolve(dirname, '../vercel/migrations'),
    // Never auto-alter a shared database from a dev server.
    push: false,
  })
  const secret = requireEnv('PAYLOAD_SECRET')

  // Every upload collection goes to Vercel Blob, the way Figma storage covers
  // every upload collection in Make. Without a token the adapter is off and
  // uploads fail, because Vercel's disk is read-only.
  const uploadSlugs = (config.collections ?? []).filter((c) => c.upload).map((c) => c.slug)
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN
  if (!blobToken) {
    console.warn('BLOB_READ_WRITE_TOKEN is not set; file uploads will not work.')
  }

  return buildConfig({
    ...config,
    db,
    secret,
    editor: config.editor ?? lexicalEditor(),
    storage: [
      ...(config.storage ?? []),
      vercelBlobStorage({
        enabled: Boolean(blobToken),
        collections: Object.fromEntries(uploadSlugs.map((slug) => [slug, true])),
        token: blobToken,
      }),
    ],
  })
}
