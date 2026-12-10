/**
 * One-off: move evidence files uploaded before the private store existed
 * from the public Vercel Blob store into the private one, then delete the
 * public copies so their old public URLs stop working.
 *
 * Run it once, after EVIDENCE_BLOB_READ_WRITE_TOKEN is set, against the
 * production database and stores (values from `vercel env pull`):
 *
 *   PAYLOAD_STANDALONE=true pnpm exec payload run vercel/move-evidence-to-private.ts           # dry run
 *   PAYLOAD_STANDALONE=true pnpm exec payload run vercel/move-evidence-to-private.ts --apply   # copy + delete
 *
 * Safe to run again: files already in the private store are skipped, and a
 * public copy is only deleted after its private copy is confirmed.
 * Site media (the Media collection) stays in the public store.
 */
import { BlobNotFoundError, del, head, put } from '@vercel/blob'
import { buildStoragePathData, getFilePrefix } from '@payloadcms/plugin-cloud-storage/utilities'
import { getPayload } from 'payload'
import config from '../src/payload.config'

const apply = process.argv.includes('--apply')
const privateToken = process.env.EVIDENCE_BLOB_READ_WRITE_TOKEN
const publicToken = process.env.BLOB_READ_WRITE_TOKEN
if (!privateToken || !publicToken) {
  throw new Error('Set both EVIDENCE_BLOB_READ_WRITE_TOKEN and BLOB_READ_WRITE_TOKEN.')
}
const storeOf = (token: string) => token.split('_')[3]?.toLowerCase()
const url = (token: string, access: 'public' | 'private', path: string) => {
  const slash = path.lastIndexOf('/')
  const encoded =
    slash === -1
      ? encodeURIComponent(path)
      : `${path.slice(0, slash)}/${encodeURIComponent(path.slice(slash + 1))}`
  return `https://${storeOf(token)}.${access}.blob.vercel-storage.com/${encoded}`
}
const exists = (target: string, token: string) =>
  head(target, { token }).then(
    () => true,
    (error) => {
      if (error instanceof BlobNotFoundError) return false
      throw error
    },
  )

const payload = await getPayload({ config })
const collection = payload.collections['evidence-files'].config
let moved = 0
let skipped = 0
let missing = 0

for (let page = 1; ; page += 1) {
  const result = await payload.find({
    collection: 'evidence-files',
    depth: 0,
    limit: 100,
    page,
    overrideAccess: true,
    showHiddenFields: true,
  })
  for (const doc of result.docs) {
    if (!doc.filename) continue
    const docPrefix = await getFilePrefix({
      collection,
      doc: doc as never,
      filename: doc.filename,
      req: { payload } as never,
    })
    const path = buildStoragePathData({ docPrefix, filename: doc.filename }).storageFilePath
    const publicUrl = url(publicToken, 'public', path)
    const privateUrl = url(privateToken, 'private', path)

    const inPublic = await exists(publicUrl, publicToken)
    const inPrivate = await exists(privateUrl, privateToken)
    if (!inPublic) {
      if (inPrivate) skipped += 1
      else {
        missing += 1
        console.warn(`missing everywhere: ${path}`)
      }
      continue
    }
    console.log(`${apply ? 'moving' : 'would move'}: ${path}`)
    if (!apply) continue
    if (!inPrivate) {
      const response = await fetch(publicUrl, { cache: 'no-store' })
      if (!response.ok) throw new Error(`Could not download ${publicUrl}: ${response.status}`)
      await put(path, Buffer.from(await response.arrayBuffer()), {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: doc.mimeType ?? undefined,
        token: privateToken,
      })
    }
    if (!(await exists(privateUrl, privateToken))) {
      throw new Error(`Private copy of ${path} not found after upload; public copy kept.`)
    }
    await del(publicUrl, { token: publicToken })
    moved += 1
  }
  if (!result.hasNextPage) break
}

console.log(
  `${apply ? 'Moved' : 'Would move'} ${moved || (apply ? 0 : '(see list above)')}; already private ${skipped}; missing ${missing}.`,
)
process.exit(0)
