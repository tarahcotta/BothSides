// Browser-only: reads the text on each page of an evidence file so
// findSensitive() can suggest black-out boxes. PDFs with real text use that
// text directly (exact, instant). Images and scanned PDF pages go through
// tesseract.js OCR, which runs in a web worker on the owner's device. The
// engine and English model are served from this site (see ocr-assets.ts);
// the file being checked never leaves the device.

import type { Worker as OcrWorker } from "tesseract.js"
import {
  SensitiveMatch,
  TextLine,
  TextRun,
  findSensitive,
  groupIntoLines,
} from "@/lib/sensitive-scan"
import type { ReviewPage } from "./redaction"

/** Fewer characters than this and a PDF page is treated as a scan. */
const MIN_PDF_TEXT = 12
/** OCR reads small print badly, so small images are enlarged first. */
const OCR_MIN_EDGE = 1600
const OCR_MAX_EDGE = 2600

export type PageMatch = SensitiveMatch & { page: number }

export type ScanProgress = { page: number; pages: number }

async function pageCanvas(page: ReviewPage) {
  // createImageBitmap applies the photo's rotation, so boxes line up with
  // the preview the owner sees.
  const bitmap = await createImageBitmap(page.blob)
  const edge = Math.max(bitmap.width, bitmap.height)
  const scale = Math.min(3, Math.max(OCR_MIN_EDGE / edge, Math.min(1, OCR_MAX_EDGE / edge)))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext("2d")
  if (!context) throw new Error("No canvas")
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas
}

async function ocrLines(worker: OcrWorker, page: ReviewPage): Promise<TextLine[]> {
  const canvas = await pageCanvas(page)
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false })
  const lines: TextLine[] = []
  for (const block of data.blocks ?? []) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        lines.push(
          line.words
            .filter((word) => word.text.trim())
            .map(
              (word): TextRun => ({
                text: word.text,
                box: {
                  x: word.bbox.x0 / canvas.width,
                  y: word.bbox.y0 / canvas.height,
                  w: (word.bbox.x1 - word.bbox.x0) / canvas.width,
                  h: (word.bbox.y1 - word.bbox.y0) / canvas.height,
                },
              }),
            ),
        )
      }
    }
  }
  return lines
}

/**
 * Scans every page and returns the likely private details on each, with
 * boxes in page fractions. Call stop() to cancel; the promise then rejects
 * with a ScanStopped error.
 */
export function scanPages(
  pages: ReviewPage[],
  onProgress: (progress: ScanProgress) => void,
) {
  let worker: OcrWorker | null = null
  let stopped = false

  const run = async (): Promise<PageMatch[]> => {
    const found: PageMatch[] = []
    try {
      for (const [index, page] of pages.entries()) {
        if (stopped) throw new ScanStopped()
        onProgress({ page: index + 1, pages: pages.length })
        let lines: TextLine[]
        const pdfText = page.text?.reduce((sum, run) => sum + run.text.trim().length, 0) ?? 0
        if (page.text && pdfText >= MIN_PDF_TEXT) {
          lines = groupIntoLines(page.text)
        } else {
          if (!worker) {
            const [{ createWorker, OEM }, { ocrAssets }] = await Promise.all([
              import("tesseract.js"),
              import("./ocr-assets"),
            ])
            const assets = ocrAssets()
            const created = createWorker("eng", OEM.LSTM_ONLY, {
              workerPath: assets.workerPath,
              corePath: assets.corePath,
              langPath: assets.languagePath,
              // Keep the model in the browser's storage after the first scan.
              cacheMethod: "write",
              errorHandler: (error) => console.warn("OCR error", error),
            })
            // A broken engine can hang instead of failing; give up after a minute.
            worker = await withTimeout(created, 60_000)
            if (stopped) throw new ScanStopped()
          }
          lines = await withTimeout(ocrLines(worker!, page), 90_000)
        }
        found.push(...findSensitive(lines).map((match) => ({ ...match, page: index })))
      }
      return found
    } finally {
      release()
    }
  }

  const release = () => {
    const current = worker as OcrWorker | null
    worker = null
    current?.terminate().catch(() => {})
  }
  let rejectStop: (error: Error) => void = () => {}
  const stopSignal = new Promise<never>((_, reject) => (rejectStop = reject))
  const work = run()
  // After a stop, the work promise may still settle; nobody needs it.
  work.catch(() => {})
  stopSignal.catch(() => {})

  return {
    result: Promise.race([work, stopSignal]),
    stop() {
      if (stopped) return
      stopped = true
      rejectStop(new ScanStopped())
      release()
    },
  }
}

export class ScanStopped extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("The automatic check took too long")), ms)
    }),
  ]).finally(() => clearTimeout(timer))
}
