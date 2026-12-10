/**
 * Storage for evidence files in a PRIVATE Vercel Blob store (Vercel only).
 *
 * Payload's own Vercel Blob adapter serves files by fetching their public
 * URL, so it only works with public stores. In a public store every evidence
 * file has a permanent public URL that skips Payload's access rules: a draft
 * upload, or a file an owner deleted, stays reachable to anyone who has the
 * link, and Vercel's CDN can keep serving it for a while after deletion.
 *
 * This adapter writes to a private store instead. A private blob can only be
 * read with the store token, so the only way to open an evidence file is
 * /api/evidence-files/file/<name>, where Payload checks the collection's read
 * access first (attached to a published case, or the owner's own file).
 *
 * Files uploaded before the switch still live in the old public store. Reads
 * fall back to it so old cases keep working; vercel/move-evidence-to-private.mjs
 * copies them across and deletes the public copies.
 */
import { BlobNotFoundError, del, get, head, put } from '@vercel/blob'
import { cloudStoragePlugin } from '@payloadcms/plugin-cloud-storage'
import type { Adapter } from '@payloadcms/plugin-cloud-storage/types'
import { buildStoragePathData, getFilePrefix } from '@payloadcms/plugin-cloud-storage/utilities'
import type { Config } from 'payload'

type Options = {
  /** Upload collections whose files go to the private store. */
  collections: string[]
  /** Read-write token of the private store. */
  token: string
  /** Token of the old public store, for files uploaded before the switch. */
  legacyPublicToken?: string
}

const storeIdOf = (token?: string) =>
  token?.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1]?.toLowerCase()

/** Blob URL for a storage path, encoding only the file name like Payload does. */
function blobUrl(storeId: string, access: 'public' | 'private', path: string) {
  const slash = path.lastIndexOf('/')
  const encoded =
    slash === -1
      ? encodeURIComponent(path)
      : `${path.slice(0, slash)}/${encodeURIComponent(path.slice(slash + 1))}`
  return `https://${storeId}.${access}.blob.vercel-storage.com/${encoded}`
}


// Private: browsers may keep a copy but must check back every time, so a
// file that's taken down stops loading at once. Never cached by the CDN.
const CACHE_CONTROL = 'private, no-cache'

export function privateBlobAdapter({ token, legacyPublicToken }: Options): Adapter {
  const store = storeIdOf(token)!
  const privateUrl = (path: string) => blobUrl(store, 'private', path)
  const legacyStore = storeIdOf(legacyPublicToken)
  const legacyUrl = (path: string) => (legacyStore ? blobUrl(legacyStore, 'public', path) : null)

  const remove = async (storageFilePath: string) => {
    await del(privateUrl(storageFilePath), { token })
    // Also remove any copy left in the old public store.
    const legacy = legacyUrl(storageFilePath)
    if (legacy && legacyPublicToken) {
      await del(legacy, { token: legacyPublicToken }).catch(() => {})
    }
  }

  return ({ collection, prefix }) => ({
    name: 'vercel-blob-private',

    async handleUpload({ file, storageFilePath }) {
      await put(storageFilePath, file.buffer, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: file.mimeType,
        token,
      })
    },

    handleDelete: ({ storageFilePath }) => remove(storageFilePath),
    deleteFile: ({ storageFilePath }) => remove(storageFilePath),

    async copyFile({ from, to }) {
      const source = await get(privateUrl(from), { access: 'private', token, useCache: false })
      if (!source?.stream) throw new Error(`Evidence file ${from} not found`)
      await put(to, source.stream, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: source.blob.contentType ?? undefined,
        token,
      })
    },

    // Payload runs the collection's read access before calling this.
    async staticHandler(req, { doc, params }) {
      const headers = new Headers({
        'Cache-Control': CACHE_CONTROL,
        'X-Content-Type-Options': 'nosniff',
      })
      try {
        // Payload stores each upload under its own folder; find it the same
        // way Payload's own Blob adapter does.
        const docPrefix = await getFilePrefix({
          collection: collection as never,
          collectionPrefix: prefix,
          doc: doc as never,
          filename: params.filename,
          isOriginal: params.isOriginal,
          req,
          uploadReference: params.uploadReference,
        })
        const path = buildStoragePathData({
          collectionPrefix: prefix,
          docPrefix,
          filename: params.filename,
        }).storageFilePath
        const result = await get(privateUrl(path), {
          access: 'private',
          token,
          ifNoneMatch: req.headers.get('if-none-match') ?? undefined,
        })
        if (result) {
          headers.set('ETag', result.blob.etag)
          if (result.statusCode === 304) return new Response(null, { status: 304, headers })
          headers.set('Content-Type', result.blob.contentType ?? 'application/octet-stream')
          if (result.blob.size != null) headers.set('Content-Length', String(result.blob.size))
          return new Response(result.stream, { status: 200, headers })
        }

        // Not in the private store: a file uploaded before the switch.
        const legacy = legacyUrl(path)
        if (legacy && legacyPublicToken) {
          const meta = await head(legacy, { token: legacyPublicToken }).catch((error) => {
            if (error instanceof BlobNotFoundError) return null
            throw error
          })
          if (meta) {
            const response = await fetch(legacy, { cache: 'no-store' })
            if (response.ok && response.body) {
              headers.set('Content-Type', meta.contentType)
              return new Response(response.body, { status: 200, headers })
            }
          }
        }
        return new Response(null, { status: 404, statusText: 'Not Found' })
      } catch (err) {
        req.payload.logger.error({ err, msg: 'Could not read a private evidence file' })
        return new Response('Internal Server Error', { status: 500 })
      }
    },
  })
}

export function privateBlobStorage(options: Options) {
  if (!storeIdOf(options.token)) {
    throw new Error(
      'EVIDENCE_BLOB_READ_WRITE_TOKEN should look like vercel_blob_rw_<store id>_<secret>.',
    )
  }
  const adapter = privateBlobAdapter(options)
  return (incoming: Config): Config => {
    const config: Config = {
      ...incoming,
      collections: (incoming.collections ?? []).map((collection) =>
        options.collections.includes(collection.slug)
          ? {
              ...collection,
              upload: {
                ...(typeof collection.upload === 'object' ? collection.upload : {}),
                disableLocalStorage: true,
              },
            }
          : collection,
      ),
    }
    return cloudStoragePlugin({
      collections: Object.fromEntries(options.collections.map((slug) => [slug, { adapter }])),
    })(config)
  }
}
