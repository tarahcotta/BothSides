// Evidence records attached to a case file.
//
// Case metadata lives in localStorage (see BothSidesApp.tsx). File bytes are
// too large for localStorage (~5 MB per origin), so they are stored as Blobs
// in IndexedDB, keyed by the evidence item id. Metadata keeps a SHA-256
// fingerprint so a file can be matched against the original later.

export type EvidenceFile = {
  name: string
  type: string
  size: number
  sha256: string
  addedAt: string
}

export type EvidenceItem = {
  id: string
  label: string
  file?: EvidenceFile
}

export type VerificationLevel = "verified" | "partial" | "unverified"

export const ACCEPTED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const
export const ACCEPT_ATTR = ".pdf,.png,.jpg,.jpeg,.webp"
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_FILES_PER_CASE = 10

const DB_NAME = "bothsides-evidence"
const STORE = "files"

export function newEvidenceId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

/** Older saved cases stored evidence as plain strings. */
export function normalizeEvidence(raw: unknown): EvidenceItem[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((entry, index): EvidenceItem[] => {
    if (typeof entry === "string") {
      return entry.trim() ? [{ id: `legacy-${index}`, label: entry }] : []
    }
    if (entry && typeof entry === "object" && "label" in entry) {
      const item = entry as EvidenceItem
      return [{ id: item.id || `legacy-${index}`, label: item.label, file: item.file }]
    }
    return []
  })
}

export function verificationOf(evidence: EvidenceItem[]) {
  const total = evidence.length
  const attached = evidence.filter((item) => item.file).length
  const level: VerificationLevel =
    total > 0 && attached === total
      ? "verified"
      : attached > 0
        ? "partial"
        : "unverified"
  return { level, total, attached }
}

/** Returns an error message, or null when the file is acceptable. */
export function validateEvidenceFile(file: File): string | null {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    return `${file.name} isn't a PDF, PNG, JPG, or WebP file.`
  }
  if (file.size > MAX_FILE_BYTES) {
    return `${file.name} is ${formatBytes(file.size)}. Files must be 10 MB or smaller.`
  }
  if (file.size === 0) {
    return `${file.name} is empty.`
  }
  return null
}

export async function sha256(file: Blob) {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function labelFromFileName(name: string) {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || name
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("File storage isn't available in this browser."))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, mode)
        const request = action(tx.objectStore(STORE))
        tx.oncomplete = () => {
          db.close()
          resolve(request ? request.result : undefined)
        }
        tx.onerror = () => {
          db.close()
          reject(tx.error)
        }
        tx.onabort = () => {
          db.close()
          reject(tx.error || new Error("Saving files was cancelled."))
        }
      }),
  )
}

/** Writes all files in one transaction so a case is saved whole or not at all. */
export function saveEvidenceFiles(entries: { id: string; file: Blob }[]) {
  return run("readwrite", (store) => {
    entries.forEach(({ id, file }) => store.put(file, id))
  })
}

export async function loadEvidenceFile(id: string): Promise<Blob | null> {
  try {
    const result = await run<Blob>("readonly", (store) => store.get(id))
    return result instanceof Blob ? result : null
  } catch {
    return null
  }
}
