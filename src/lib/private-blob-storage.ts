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
 * read with the store credentials, so the only way to open an evidence file is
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

/**
 * How to reach one Blob store. Vercel now connects stores with OIDC: the
 * project gets `<PREFIX>_STORE_ID` and no token, and the SDK signs requests
 * with the deployment's OIDC token. Older connections have a read-write token.
 */
export type BlobCredentials = { token: string } | { storeId: string }

/** Credentials for the store connected with this env prefix, if any. */
export function blobCredentials(prefix: string): BlobCredentials | null {
  const token = process.env[`${prefix}_READ_WRITE_TOKEN`]?.trim()
  if (token) return { token }
  const storeId = process.env[`${prefix}_STORE_ID`]?.trim()
  return storeId ? { storeId } : null
}

/** The store id as it appears in blob hostnames. */
function hostIdOf(creds: BlobCredentials) {
  const raw =
    'token' in creds
      ? creds.token.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1]
      : creds.storeId.replace(/^store_/, '')
  return raw?.toLowerCase()
}

/**
 * SDK options that pin each call to this store. Always explicit: with two
 * stores, the SDK's env defaults (BLOB_STORE_ID) would point at the wrong one.
 */
const authOf = (creds: BlobCredentials) =>
  'token' in creds ? { token: creds.token } : { storeId: creds.storeId }

type Options = {
  /** Upload collections whose files go to this store. */
  collections: string[]
  /** The store holding them. */
  store: BlobCredentials
  /** 'private' for evidence; 'public' for site media. */
  access?: 'private' | 'public'
  /** The old public store, for evidence uploaded before the switch. */
  legacyPublicStore?: BlobCredentials | null
}

/** Blob URL for a storage path, encoding only the file name like Payload does. */
function blobUrl(hostId: string, access: 'public' | 'private', path: string) {
  const slash = path.lastIndexOf('/')
  const encoded =
    slash === -1
      ? encodeURIComponent(path)
      : `${path.slice(0, slash)}/${encodeURIComponent(path.slice(slash + 1))}`
  return `https://${hostId}.${access}.blob.vercel-storage.com/${encoded}`
}

// Private: browsers may keep a copy but must check back every time, so a
// file that's taken down stops loading at once. Never cached by the CDN.
const CACHE_CONTROL = 'private, no-cache'

export function privateBlobAdapter({
  store,
  access = 'private',
  legacyPublicStore,
}: Options): Adapter {
  const host = hostIdOf(store)!
  const auth = authOf(store)
  const urlFor = (path: string) => blobUrl(host, access, path)
  const legacyHost = legacyPublicStore ? hostIdOf(legacyPublicStore) : undefined
  const legacyAuth = legacyPublicStore ? authOf(legacyPublicStore) : undefined
  const legacyUrl = (path: string) =>
    legacyHost && legacyHost !== host ? blobUrl(legacyHost, 'public', path) : null

  const remove = async (storageFilePath: string) => {
    await del(urlFor(storageFilePath), auth)
    // Also remove any copy left in the old public store.
    const legacy = legacyUrl(storageFilePath)
    if (legacy && legacyAuth) {
      await del(legacy, legacyAuth).catch(() => {})
    }
  }

  return ({ collection, prefix }) => ({
    name: `vercel-blob-${access}`,

    async handleUpload({ file, storageFilePath }) {
      await put(storageFilePath, file.buffer, {
        access,
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: file.mimeType,
        ...auth,
      })
    },

    handleDelete: ({ storageFilePath }) => remove(storageFilePath),
    deleteFile: ({ storageFilePath }) => remove(storageFilePath),

    async copyFile({ from, to }) {
      const source = await get(urlFor(from), { access, useCache: false, ...auth })
      if (!source?.stream) throw new Error(`File ${from} not found`)
      await put(to, source.stream, {
        access,
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: source.blob.contentType ?? undefined,
        ...auth,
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
        const result = await get(urlFor(path), {
          access,
          ...auth,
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
        if (legacy && legacyAuth) {
          const meta = await head(legacy, legacyAuth).catch((error) => {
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
        req.payload.logger.error({ err, msg: 'Could not read a file from Blob' })
        return new Response('Internal Server Error', { status: 500 })
      }
    },
  })
}

export function privateBlobStorage(options: Options) {
  if (!hostIdOf(options.store)) {
    throw new Error(
      'Blob credentials are malformed: expected a vercel_blob_rw_<store id>_<secret> token or a store_<id> store id.',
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
