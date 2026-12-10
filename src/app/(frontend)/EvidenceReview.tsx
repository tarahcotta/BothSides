'use client'

// The privacy check every evidence file passes through before it uploads.
// Files on a published case are public, and earlier versions keep removed
// files reachable, so the check happens here, on the owner's device, before
// the original ever leaves it. Images can be blacked out in place; PDFs can
// only be approved or dropped.

import { PointerEvent, useEffect, useMemo, useRef, useState } from "react"
import { EyeOff, FileText, RotateCcw, ScanSearch, Undo2, X } from "lucide-react"

/** A blacked-out area, in fractions of the image's width and height. */
export type RedactionBox = { x: number; y: number; w: number; h: number }

/**
 * What to look for. Specific nouns, not "sensitive information": people skim
 * past abstractions but recognise a card number when they are told to look
 * for one.
 */
const LOOK_FOR = [
  "Customer’s full name, home address, phone number, or email",
  "Card, bank, or account numbers, even the last four digits",
  "Birthdays, ID or driver’s license numbers, license plates",
  "Signatures, and health or medical details",
  "Faces or names of other customers and your staff",
]

const MAX_EDGE = 2400
const MIN_BOX = 0.01

/**
 * Re-draws an image with the boxes filled solid black. Solid fill, not blur:
 * blurred text can often be recovered. Re-encoding also drops the photo's
 * hidden metadata (EXIF), including the GPS location where it was taken, so
 * every image goes through here even with no boxes.
 */
export async function redactImage(file: File, boxes: RedactionBox[]): Promise<File> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext("2d")
  if (!context) throw new Error("Canvas unavailable")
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
  // Screenshots stay PNG so text stays sharp; photos become JPEG.
  const type = file.type === "image/png" ? "image/png" : "image/jpeg"
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, 0.9),
  )
  if (!blob) throw new Error("Could not encode image")
  const base = file.name.replace(/\.[^.]+$/, "")
  return new File([blob], `${base}${type === "image/png" ? ".png" : ".jpg"}`, {
    type,
  })
}

function normalise(a: { x: number; y: number }, b: { x: number; y: number }) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  }
}

function Redactor({
  src,
  boxes,
  onChange,
}: {
  src: string
  boxes: RedactionBox[]
  onChange: (boxes: RedactionBox[]) => void
}) {
  const surface = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const [draft, setDraft] = useState<RedactionBox | null>(null)

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const rect = surface.current!.getBoundingClientRect()
    const clamp = (value: number) => Math.min(1, Math.max(0, value))
    return {
      x: clamp((event.clientX - rect.left) / rect.width),
      y: clamp((event.clientY - rect.top) / rect.height),
    }
  }

  return (
    <div className="redactor">
      <div
        ref={surface}
        className="redactor-surface"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          setStart(point(event))
        }}
        onPointerMove={(event) => {
          if (start) setDraft(normalise(start, point(event)))
        }}
        onPointerUp={(event) => {
          if (start) {
            const box = normalise(start, point(event))
            if (box.w > MIN_BOX && box.h > MIN_BOX) onChange([...boxes, box])
          }
          setStart(null)
          setDraft(null)
        }}
        onPointerCancel={() => {
          setStart(null)
          setDraft(null)
        }}
      >
        {/* Local preview of the owner's file (blob: URL), never uploaded as is. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="Preview of the file you picked" draggable={false} />
        {[...boxes, ...(draft ? [draft] : [])].map((box, index) => (
          <span
            key={index}
            className={`redaction-box${draft && index === boxes.length ? " drafting" : ""}`}
            style={{
              left: `${box.x * 100}%`,
              top: `${box.y * 100}%`,
              width: `${box.w * 100}%`,
              height: `${box.h * 100}%`,
            }}
          />
        ))}
      </div>
    </div>
  )
}

export function EvidenceReview({
  file,
  position,
  total,
  onApprove,
  onDiscard,
  onLater,
}: {
  file: File
  position: number
  total: number
  onApprove: (prepared: File, blackedOut: number) => void
  onDiscard: () => void
  onLater: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [boxes, setBoxes] = useState<RedactionBox[]>([])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const isImage = file.type.startsWith("image/")
  const url = useMemo(() => URL.createObjectURL(file), [file])

  useEffect(() => () => URL.revokeObjectURL(url), [url])
  useEffect(() => {
    setBoxes([])
    setProblem(null)
  }, [file])
  useEffect(() => {
    const node = dialog.current
    if (node && !node.open) node.showModal()
    // Start on the heading, not the close button or the upload button.
    node?.querySelector<HTMLElement>("h2")?.focus()
    return () => node?.close()
  }, [])

  const approve = async () => {
    setBusy(true)
    setProblem(null)
    try {
      onApprove(isImage ? await redactImage(file, boxes) : file, boxes.length)
    } catch {
      setProblem(
        "We couldn’t prepare this image. Try a PNG or JPG copy of it, or remove it.",
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialog}
      className="evidence-review"
      aria-labelledby="evidence-review-title"
      onCancel={(event) => {
        event.preventDefault()
        onLater()
      }}
    >
      <div className="evidence-review-head">
        <div>
          <span>
            {total > 1 ? `File ${position} of ${total} · ` : ""}Not uploaded yet
          </span>
          <h2 id="evidence-review-title" tabIndex={-1}>Check {file.name} before it goes public</h2>
          <p className="evidence-review-hint">
            Look for names, addresses, phone and card numbers, birthdays, and
            signatures.
          </p>
        </div>
        <button type="button" aria-label="Decide later" onClick={onLater}>
          <X size={18} />
        </button>
      </div>

      <div className="evidence-review-body">
        <div className="evidence-review-preview">
          {isImage ? (
            <>
              <Redactor src={url} boxes={boxes} onChange={setBoxes} />
              <div className="redactor-tools">
                <span>
                  <EyeOff size={16} aria-hidden="true" />
                  Drag across anything private to black it out.
                </span>
                <button
                  type="button"
                  disabled={!boxes.length}
                  onClick={() => setBoxes(boxes.slice(0, -1))}
                >
                  <Undo2 size={14} aria-hidden="true" /> Undo
                </button>
                <button
                  type="button"
                  disabled={!boxes.length}
                  onClick={() => setBoxes([])}
                >
                  <RotateCcw size={14} aria-hidden="true" /> Clear
                </button>
              </div>
            </>
          ) : (
            <>
              <object data={url} type="application/pdf" aria-label={`Preview of ${file.name}`}>
                <a className="pdf-fallback" href={url} target="_blank" rel="noreferrer">
                  <FileText size={20} aria-hidden="true" /> Open {file.name} to read it
                </a>
              </object>
              <p className="redactor-note">
                Scroll through every page. PDFs can’t be blacked out here: if one
                shows private details, remove it and upload a screenshot instead,
                then black out the details on that.
              </p>
            </>
          )}
        </div>

        <div className="evidence-review-list">
          <h3>
            <ScanSearch size={18} aria-hidden="true" /> Look for
          </h3>
          <ul>
            {LOOK_FOR.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>
            Anyone with the case link can open this file, and it stays in the
            case’s history even if you remove it later.
            {isImage
              ? " We also strip the photo’s hidden location data."
              : ""}
          </p>
        </div>
      </div>

      {problem && (
        <p className="evidence-review-problem" role="alert">
          {problem}
        </p>
      )}

      <div className="evidence-review-actions">
        <button type="button" className="btn btn-ghost" onClick={onDiscard}>
          Don’t use this file
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void approve()}
        >
          {busy
            ? "Preparing…"
            : boxes.length
              ? `Upload with ${boxes.length} ${boxes.length === 1 ? "area" : "areas"} blacked out`
              : "Nothing private shows. Upload it"}
        </button>
      </div>
    </dialog>
  )
}
