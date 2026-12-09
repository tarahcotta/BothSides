// Browser-side helpers for evidence uploads. Files go to Payload's REST
// upload endpoint with the owner's session cookie; the EvidenceFiles
// collection checks the session, type and size again on the server.

import type { EvidenceFile } from "@/lib/case-types"
import {
  EVIDENCE_MAX_BYTES,
  EVIDENCE_MIME_TYPES,
  formatBytes,
} from "@/lib/evidence-rules"

const ENDPOINT = "/api/evidence-files"
const MAX_IMAGE_EDGE = 2400

export class UploadError extends Error {
  constructor(
    message: string,
    readonly signIn = false,
  ) {
    super(message)
  }
}

export function labelFromFileName(name: string) {
  return name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || name
}

/** Returns an error message, or null when the file can be uploaded. */
export function checkEvidenceType(file: File): string | null {
  if (!(EVIDENCE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return `${file.name} isn't a PDF, PNG, JPG, or WebP file.`
  }
  if (file.size === 0) return `${file.name} is empty.`
  if (!file.type.startsWith("image/") && file.size > EVIDENCE_MAX_BYTES) {
    return `${file.name} is ${formatBytes(file.size)}. PDFs must be ${formatBytes(EVIDENCE_MAX_BYTES)} or smaller.`
  }
  return null
}

/**
 * Phone photos are often bigger than the upload limit. Re-encode large
 * images at a readable size instead of rejecting them. PDFs can't be shrunk
 * here, so they must already fit.
 */
async function fitToLimit(file: File): Promise<File> {
  if (file.size <= EVIDENCE_MAX_BYTES) return file
  if (!file.type.startsWith("image/")) {
    throw new UploadError(
      `${file.name} is ${formatBytes(file.size)}. PDFs must be ${formatBytes(EVIDENCE_MAX_BYTES)} or smaller.`,
    )
  }
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  )
  if (!blob || blob.size > EVIDENCE_MAX_BYTES) {
    throw new UploadError(`${file.name} is too large to upload, even after resizing.`)
  }
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", {
    type: "image/jpeg",
  })
}

function firstError(body: unknown, fallback: string) {
  const errors = (body as { errors?: { message?: string }[] })?.errors
  return errors?.[0]?.message || fallback
}

export async function uploadEvidence(original: File): Promise<EvidenceFile> {
  const file = await fitToLimit(original)
  const form = new FormData()
  form.append("file", file)
  form.append("_payload", "{}")
  let response: Response
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      body: form,
      credentials: "same-origin",
    })
  } catch {
    throw new UploadError(`${original.name} didn't upload. Check your connection and try again.`)
  }
  const body = await response.json().catch(() => null)
  if (response.status === 401 || response.status === 403) {
    throw new UploadError("Your sign-in expired. Sign in with Google again to upload files.", true)
  }
  if (!response.ok || !body?.doc?.id) {
    throw new UploadError(firstError(body, `${original.name} didn't upload. Try again.`))
  }
  const doc = body.doc
  return {
    id: String(doc.id),
    url: doc.url ?? "",
    name: doc.filename ?? file.name,
    type: doc.mimeType ?? file.type,
    size: doc.filesize ?? file.size,
    sha256: doc.sha256 ?? "",
  }
}

/** Best effort: removing an unpublished file the owner took back. */
export async function deleteEvidence(id: string) {
  try {
    await fetch(`${ENDPOINT}/${encodeURIComponent(id)}`, {
      method: "DELETE",
      credentials: "same-origin",
    })
  } catch {
    // The file stays private to the owner; nothing else to do.
  }
}
