// Browser-only helpers for the evidence privacy check: turning a picked file
// into page images the owner can inspect, and turning those pages plus the
// owner's black boxes back into the file that uploads. Nothing here talks to
// the server; the original file never leaves the device.

import { EVIDENCE_MAX_BYTES } from "@/lib/evidence-rules"
import type { TextRun } from "@/lib/sensitive-scan"
import { pdfWorkerUrl } from "./pdf-worker"

/** A blacked-out area on one page, in fractions of that page's size. */
export type RedactionBox = {
  page: number
  x: number
  y: number
  w: number
  h: number
}

export type ReviewPage = {
  blob: Blob
  url: string
  /** Pixel size of the rendered page image. */
  width: number
  height: number
  /** PDF page size in points, so a rebuilt PDF keeps its paper size. */
  pointWidth?: number
  pointHeight?: number
  /** Text a PDF page carries, in page fractions. Absent for images. */
  text?: TextRun[]
}

export class RedactionError extends Error {}

const MAX_IMAGE_EDGE = 2400
/** Render width for PDF pages: sharp enough to read small print when zoomed. */
const PDF_RENDER_WIDTH = 1700
export const MAX_PDF_PAGES = 30

async function sizeOf(blob: Blob) {
  const bitmap = await createImageBitmap(blob)
  const size = { width: bitmap.width, height: bitmap.height }
  bitmap.close()
  return size
}

export async function imagePages(file: File): Promise<ReviewPage[]> {
  const { width, height } = await sizeOf(file)
  return [{ blob: file, url: URL.createObjectURL(file), width, height }]
}

/** Renders every page of a PDF to a PNG the owner can zoom and black out. */
export async function pdfPages(file: File): Promise<ReviewPage[]> {
  const pdfjs = await import("pdfjs-dist")
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl()
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  let doc
  try {
    doc = await task.promise
  } catch (error) {
    void task.destroy()
    if ((error as { name?: string })?.name === "PasswordException") {
      throw new RedactionError(
        "This PDF is password-protected, so it can’t be checked or read by others. Upload an unlocked copy or a screenshot instead.",
      )
    }
    throw new RedactionError(
      "We couldn’t open this PDF. Upload a screenshot of the pages you need instead.",
    )
  }
  try {
    if (doc.numPages > MAX_PDF_PAGES) {
      throw new RedactionError(
        `This PDF has ${doc.numPages} pages. Upload only the pages that back up your statement (up to ${MAX_PDF_PAGES}).`,
      )
    }
    const pages: ReviewPage[] = []
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number)
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({
        scale: Math.min(4, PDF_RENDER_WIDTH / base.width),
      })
      const canvas = document.createElement("canvas")
      canvas.width = Math.round(viewport.width)
      canvas.height = Math.round(viewport.height)
      await page.render({ canvas, viewport, background: "#ffffff" }).promise
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      )
      // Read the page's own text so the automatic scan can skip OCR.
      const text: TextRun[] = []
      try {
        const content = await page.getTextContent()
        for (const item of content.items) {
          if (!("str" in item) || !item.str.trim()) continue
          const tx = pdfjs.Util.transform(viewport.transform, item.transform)
          const size = Math.hypot(tx[2], tx[3])
          if (!size) continue
          text.push({
            text: item.str,
            box: {
              x: tx[4] / canvas.width,
              y: (tx[5] - size) / canvas.height,
              w: (item.width * viewport.scale) / canvas.width,
              h: (size * 1.2) / canvas.height,
            },
          })
        }
      } catch {
        // No readable text: the scan falls back to OCR for this page.
      }
      page.cleanup()
      if (!blob) throw new RedactionError("We couldn’t read a page of this PDF.")
      pages.push({
        blob,
        url: URL.createObjectURL(blob),
        width: canvas.width,
        height: canvas.height,
        pointWidth: base.width,
        pointHeight: base.height,
        text,
      })
    }
    return pages
  } finally {
    void task.destroy()
  }
}

/** Draws a page with its boxes filled solid black. Solid, never blur. */
async function flatten(
  page: ReviewPage,
  boxes: RedactionBox[],
  maxEdge: number,
): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(page.blob)
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext("2d")
  if (!context) throw new RedactionError("Your browser couldn’t prepare this file.")
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  context.fillStyle = "#000"
  for (const box of boxes) {
    context.fillRect(
      Math.floor(box.x * canvas.width),
      Math.floor(box.y * canvas.height),
      Math.ceil(box.w * canvas.width) + 1,
      Math.ceil(box.h * canvas.height) + 1,
    )
  }
  return canvas
}

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new RedactionError("Couldn’t encode the file.")),
      type,
      quality,
    ),
  )

/**
 * The image that uploads: re-drawn with the boxes burned in. Re-encoding also
 * drops hidden metadata (EXIF), including where a photo was taken, so every
 * image goes through here even with no boxes.
 */
export async function redactedImage(
  file: File,
  page: ReviewPage,
  boxes: RedactionBox[],
): Promise<File> {
  const canvas = await flatten(page, boxes, MAX_IMAGE_EDGE)
  // Screenshots stay PNG so text stays sharp; photos become JPEG.
  const type = file.type === "image/png" ? "image/png" : "image/jpeg"
  const blob = await toBlob(canvas, type, 0.9)
  const base = file.name.replace(/\.[^.]+$/, "")
  return new File([blob], `${base}${type === "image/png" ? ".png" : ".jpg"}`, {
    type,
  })
}

/**
 * The PDF that uploads: every page as a flat image with the boxes burned in.
 * Flattening removes the text under a box, and also any hidden text, form
 * data, or fake "redactions" (black shapes over live text) in the original.
 * Readers lose selectable text in exchange.
 */
export async function redactedPdf(
  file: File,
  pages: ReviewPage[],
  boxes: RedactionBox[],
): Promise<File> {
  // Try sharp first, then smaller and softer until it fits the upload limit.
  for (const [edge, quality] of [
    [1700, 0.85],
    [1400, 0.75],
    [1100, 0.65],
  ] as const) {
    const images: { jpeg: Uint8Array; width: number; height: number; page: ReviewPage }[] = []
    for (const [index, page] of pages.entries()) {
      const canvas = await flatten(
        page,
        boxes.filter((box) => box.page === index),
        edge,
      )
      const jpeg = new Uint8Array(
        await (await toBlob(canvas, "image/jpeg", quality)).arrayBuffer(),
      )
      images.push({ jpeg, width: canvas.width, height: canvas.height, page })
    }
    const pdf = imagePdf(images)
    if (pdf.size <= EVIDENCE_MAX_BYTES) {
      return new File([pdf], file.name.replace(/\.[^.]+$/, "") + ".pdf", {
        type: "application/pdf",
      })
    }
  }
  throw new RedactionError(
    "This PDF is too large to upload once blacked out. Upload fewer pages.",
  )
}

/** A minimal PDF with one full-page JPEG per page. */
function imagePdf(
  images: { jpeg: Uint8Array; width: number; height: number; page: ReviewPage }[],
): Blob {
  const encoder = new TextEncoder()
  const parts: (Uint8Array | string)[] = []
  const offsets: number[] = []
  let length = 0
  const push = (part: Uint8Array | string) => {
    const bytes = typeof part === "string" ? encoder.encode(part) : part
    parts.push(bytes)
    length += bytes.length
  }
  const object = (id: number, body: (Uint8Array | string)[]) => {
    offsets[id] = length
    push(`${id} 0 obj\n`)
    body.forEach(push)
    push("\nendobj\n")
  }

  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")
  // Objects: 1 catalog, 2 page tree, then 3 per page (page, content, image).
  const pageIds = images.map((_, index) => 3 + index * 3)
  object(1, ["<< /Type /Catalog /Pages 2 0 R >>"])
  object(2, [
    `<< /Type /Pages /Count ${images.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`,
  ])
  images.forEach((image, index) => {
    const id = pageIds[index]
    const w = (image.page.pointWidth ?? image.width).toFixed(2)
    const h = (image.page.pointHeight ?? image.height).toFixed(2)
    const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`
    object(id, [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> >> /Contents ${id + 1} 0 R >>`,
    ])
    object(id + 1, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`])
    object(id + 2, [
      `<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.jpeg.length} >>\nstream\n`,
      image.jpeg,
      "\nendstream",
    ])
  })
  const count = 3 + images.length * 3
  const xref = length
  push(`xref\n0 ${count}\n0000000000 65535 f \n`)
  for (let id = 1; id < count; id += 1) {
    push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`)
  }
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`)
  return new Blob(parts as BlobPart[], { type: "application/pdf" })
}
