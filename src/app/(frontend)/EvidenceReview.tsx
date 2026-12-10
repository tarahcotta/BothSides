'use client'

// The privacy check every evidence file passes through before it uploads.
// Files on a published case are public, and earlier versions keep removed
// files reachable, so the check happens here, on the owner's device, before
// the original ever leaves it. Images and PDF pages can be zoomed and
// blacked out; what uploads is the blacked-out copy.
//
// An automatic scan reads the text on the file (PDF text, or OCR for
// images and scans) and blacks out likely card numbers, phone numbers,
// emails, addresses, birthdays and labelled names up front. Owners can turn each one off.
// The scan only helps: it can't see names, faces, signatures or
// handwriting, so the owner still checks the whole file.

import {
  PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import {
  EyeOff,
  Hand,
  LoaderCircle,
  Sparkles,
  Maximize2,
  Minimize2,
  RotateCcw,
  ScanSearch,
  SquareDashedMousePointer,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import {
  RedactionBox,
  RedactionError,
  ReviewPage,
  imagePages,
  pdfPages,
  redactedImage,
  redactedPdf,
} from "./redaction"
import { KIND_LABEL } from "@/lib/sensitive-scan"
import { PageMatch, ScanProgress, ScanStopped, scanPages } from "./text-scan"

/** A box the scan suggested. On by default: missing one can't be undone. */
type Suggestion = PageMatch & { id: number; on: boolean }

type ScanState =
  | { status: "waiting" }
  | { status: "running"; progress?: ScanProgress }
  | { status: "done" }
  | { status: "stopped" }
  | { status: "failed" }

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

const ZOOM_STEPS = [1, 1.5, 2, 3, 4]
const MIN_BOX = 0.006

type Mode = "draw" | "move"

function normalise(
  page: number,
  a: { x: number; y: number },
  b: { x: number; y: number },
): RedactionBox {
  return {
    page,
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  }
}

function PageSurface({
  page,
  index,
  total,
  width,
  mode,
  boxes,
  suggestions,
  focused,
  onAdd,
}: {
  page: ReviewPage
  index: number
  total: number
  width: number
  mode: Mode
  boxes: RedactionBox[]
  suggestions: Suggestion[]
  focused: number | null
  onAdd: (box: RedactionBox) => void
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
  const drawing = mode === "draw"

  return (
    <div
      ref={surface}
      className={`redactor-surface ${drawing ? "is-drawing" : "is-moving"}`}
      style={{ width, height: (width * page.height) / page.width }}
      onPointerDown={(event) => {
        if (!drawing || event.button > 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        setStart(point(event))
      }}
      onPointerMove={(event) => {
        if (start) setDraft(normalise(index, start, point(event)))
      }}
      onPointerUp={(event) => {
        if (start) {
          const box = normalise(index, start, point(event))
          if (box.w > MIN_BOX && box.h > MIN_BOX) onAdd(box)
        }
        setStart(null)
        setDraft(null)
      }}
      onPointerCancel={() => {
        setStart(null)
        setDraft(null)
      }}
    >
      {/* Local render of the owner's file (blob: URL), never uploaded as is. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={page.url}
        alt={total > 1 ? `Page ${index + 1} of ${total}` : "Preview of the file you picked"}
        draggable={false}
      />
      {suggestions.map((item) => (
        <span
          key={`s${item.id}`}
          id={`scan-suggestion-${item.id}`}
          className={`suggested-box${item.on ? " is-on" : ""}${focused === item.id ? " is-focused" : ""}`}
          style={{
            left: `${item.box.x * 100}%`,
            top: `${item.box.y * 100}%`,
            width: `${item.box.w * 100}%`,
            height: `${item.box.h * 100}%`,
          }}
        />
      ))}
      {[...boxes, ...(draft ? [draft] : [])].map((box, key) => (
        <span
          key={key}
          className={`redaction-box${draft && key === boxes.length ? " drafting" : ""}`}
          style={{
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
          }}
        />
      ))}
      {total > 1 && (
        <span className="page-number" aria-hidden="true">
          {index + 1} / {total}
        </span>
      )}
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
  const viewport = useRef<HTMLDivElement>(null)
  const isPdf = file.type === "application/pdf"
  const [pages, setPages] = useState<ReviewPage[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [boxes, setBoxes] = useState<RedactionBox[]>([])
  const [zoomIndex, setZoomIndex] = useState(0)
  const [mode, setMode] = useState<Mode>("draw")
  const [large, setLarge] = useState(false)
  const [area, setArea] = useState({ width: 0, height: 0 })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const panFrom = useRef<{ x: number; y: number; left: number; top: number } | null>(
    null,
  )
  const pendingCentre = useRef<{ x: number; y: number } | null>(null)
  const zoom = ZOOM_STEPS[zoomIndex]
  const [scan, setScan] = useState<ScanState>({ status: "waiting" })
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [focused, setFocused] = useState<number | null>(null)
  const stopScan = useRef<(() => void) | null>(null)

  // Turn the file into page images on the device.
  useEffect(() => {
    let cancelled = false
    let made: ReviewPage[] = []
    ;(isPdf ? pdfPages(file) : imagePages(file))
      .then((result) => {
        made = result
        if (cancelled) result.forEach((page) => URL.revokeObjectURL(page.url))
        else setPages(result)
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(
            error instanceof RedactionError
              ? error.message
              : "We couldn’t open this file to check it. Remove it and try a PNG, JPG, or PDF copy.",
          )
        }
      })
    return () => {
      cancelled = true
      made.forEach((page) => URL.revokeObjectURL(page.url))
    }
  }, [file, isPdf])

  useEffect(() => {
    const node = dialog.current
    if (node && !node.open) node.showModal()
    // Start on the heading, not the close button or the upload button.
    node?.querySelector<HTMLElement>("h2")?.focus()
    // Phones and tablets scroll with a finger, so start by moving around a
    // multi-page PDF rather than drawing on it.
    if (isPdf && window.matchMedia("(pointer: coarse)").matches) setMode("move")
    return () => node?.close()
  }, [isPdf])

  // Scan the pages for likely private details once they're ready.
  useEffect(() => {
    if (!pages) return
    setScan({ status: "running" })
    const job = scanPages(pages, (progress) => setScan({ status: "running", progress }))
    stopScan.current = job.stop
    let cancelled = false
    job.result
      .then((found) => {
        if (cancelled) return
        setSuggestions(found.map((match, id) => ({ ...match, id, on: true })))
        setScan({ status: "done" })
      })
      .catch((error) => {
        if (cancelled) return
        setScan({ status: error instanceof ScanStopped ? "stopped" : "failed" })
      })
      .finally(() => {
        if (stopScan.current === job.stop) stopScan.current = null
      })
    return () => {
      cancelled = true
      job.stop()
    }
  }, [pages])

  // Track the preview area so "fit" means fit on this screen.
  useEffect(() => {
    const node = viewport.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) =>
      setArea({ width: entry.contentRect.width, height: entry.contentRect.height }),
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // Fit width: a lone image fits the whole box; PDF pages fit the width and
  // scroll, like any document viewer.
  const fitWidth = (() => {
    if (!pages?.length || !area.width) return 0
    const first = pages[0]
    if (pages.length === 1 && !isPdf) {
      return Math.min(area.width, (area.height * first.width) / first.height, first.width)
    }
    return area.width
  })()
  const pageWidth = Math.floor(fitWidth * zoom)

  const changeZoom = useCallback((next: number) => {
    const node = viewport.current
    if (node) {
      // Keep the spot in the middle of the view in the middle after zooming.
      pendingCentre.current = {
        x: (node.scrollLeft + node.clientWidth / 2) / Math.max(1, node.scrollWidth),
        y: (node.scrollTop + node.clientHeight / 2) / Math.max(1, node.scrollHeight),
      }
    }
    setZoomIndex(Math.max(0, Math.min(ZOOM_STEPS.length - 1, next)))
  }, [])

  useLayoutEffect(() => {
    const node = viewport.current
    const centre = pendingCentre.current
    if (!node || !centre) return
    node.scrollLeft = centre.x * node.scrollWidth - node.clientWidth / 2
    node.scrollTop = centre.y * node.scrollHeight - node.clientHeight / 2
    pendingCentre.current = null
  }, [zoomIndex])

  const approve = async () => {
    if (!pages) return
    setBusy(true)
    setProblem(null)
    try {
      const prepared = isPdf
        ? await redactedPdf(file, pages, allBoxes)
        : await redactedImage(file, pages[0], allBoxes)
      onApprove(prepared, allBoxes.length)
    } catch (error) {
      setProblem(
        error instanceof RedactionError
          ? error.message
          : "We couldn’t prepare this file. Try a PNG or JPG copy of it, or remove it.",
      )
    } finally {
      setBusy(false)
    }
  }

  const pageCount = pages?.length ?? 0
  const acceptedBoxes: RedactionBox[] = suggestions
    .filter((item) => item.on)
    .map((item) => ({ page: item.page, ...item.box }))
  const allBoxes = [...acceptedBoxes, ...boxes]
  const scanning = scan.status === "running" || scan.status === "waiting"

  const showSuggestion = (id: number) => {
    setFocused(id)
    document
      .getElementById(`scan-suggestion-${id}`)
      ?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" })
  }

  return (
    <dialog
      ref={dialog}
      className={`evidence-review${large ? " is-large" : ""}`}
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
          <h2 id="evidence-review-title" tabIndex={-1}>
            Check {file.name} before it goes public
          </h2>
          <p className="evidence-review-hint">
            Look for names, addresses, phone and card numbers, birthdays, and
            signatures.
          </p>
        </div>
        <div className="evidence-review-head-actions">
          <button
            type="button"
            aria-label={large ? "Smaller window" : "Bigger window"}
            aria-pressed={large}
            title={large ? "Smaller window" : "Bigger window"}
            onClick={() => setLarge(!large)}
          >
            {large ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
          <button type="button" aria-label="Decide later" title="Decide later" onClick={onLater}>
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="evidence-review-body">
        <div className="evidence-review-preview">
          <div className="redactor-toolbar" role="toolbar" aria-label="Preview tools">
            <div className="segmented" role="group" aria-label="What dragging does">
              <button
                type="button"
                aria-pressed={mode === "draw"}
                onClick={() => setMode("draw")}
              >
                <SquareDashedMousePointer size={15} aria-hidden="true" /> Black out
              </button>
              <button
                type="button"
                aria-pressed={mode === "move"}
                onClick={() => setMode("move")}
              >
                <Hand size={15} aria-hidden="true" /> Move
              </button>
            </div>
            <div className="zoom-controls" role="group" aria-label="Zoom">
              <button
                type="button"
                aria-label="Zoom out"
                disabled={zoomIndex === 0}
                onClick={() => changeZoom(zoomIndex - 1)}
              >
                <ZoomOut size={16} />
              </button>
              <button
                type="button"
                className="zoom-level"
                aria-label={`Zoom ${Math.round(zoom * 100)}%. Fit to window`}
                title="Fit to window"
                onClick={() => changeZoom(0)}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={zoomIndex === ZOOM_STEPS.length - 1}
                onClick={() => changeZoom(zoomIndex + 1)}
              >
                <ZoomIn size={16} />
              </button>
            </div>
          </div>

          {!scanning && suggestions.length > 0 && (
            <p className="scan-summary">
              <Sparkles size={15} aria-hidden="true" />
              <span>
                {suggestions.filter((item) => item.on).length} of {suggestions.length}{" "}
                details blacked out automatically.
              </span>
              {/* A button, not a #link: the app routes on the URL hash. */}
              <button
                type="button"
                onClick={() => {
                  const title = document.getElementById("scan-panel-title")
                  title?.focus({ preventScroll: true })
                  title?.scrollIntoView({ behavior: "smooth", block: "start" })
                }}
              >
                Review them
              </button>
            </p>
          )}

          <div
            ref={viewport}
            className={`redactor${mode === "move" ? " is-moving" : ""}${isPdf ? " is-document" : ""}`}
            tabIndex={0}
            aria-label="File preview. Use arrow keys to scroll."
            onPointerDown={(event) => {
              // Mouse and pen drag-to-move; fingers scroll natively.
              if (mode !== "move" || event.pointerType === "touch") return
              const node = event.currentTarget
              node.setPointerCapture(event.pointerId)
              panFrom.current = {
                x: event.clientX,
                y: event.clientY,
                left: node.scrollLeft,
                top: node.scrollTop,
              }
            }}
            onPointerMove={(event) => {
              const from = panFrom.current
              if (!from) return
              event.currentTarget.scrollLeft = from.left - (event.clientX - from.x)
              event.currentTarget.scrollTop = from.top - (event.clientY - from.y)
            }}
            onPointerUp={() => (panFrom.current = null)}
            onPointerCancel={() => (panFrom.current = null)}
          >
            {loadError ? (
              <p className="redactor-status" role="alert">
                {loadError}
              </p>
            ) : !pages || !pageWidth ? (
              <p className="redactor-status">
                <LoaderCircle size={18} className="spin" aria-hidden="true" />
                {isPdf ? "Opening the PDF on your device…" : "Opening the image…"}
              </p>
            ) : (
              <div className="redactor-pages">
                {pages.map((page, index) => (
                  <PageSurface
                    key={page.url}
                    page={page}
                    index={index}
                    total={pageCount}
                    width={pageWidth}
                    mode={mode}
                    boxes={boxes.filter((box) => box.page === index)}
                    suggestions={suggestions.filter((item) => item.page === index)}
                    focused={focused}
                    onAdd={(box) => setBoxes((current) => [...current, box])}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="redactor-tools">
            <span>
              <EyeOff size={16} aria-hidden="true" />
              {mode === "draw"
                ? "Drag across anything private to black it out. Zoom in for small print."
                : "Drag to move around. Switch to Black out to cover details."}
            </span>
            <button
              type="button"
              disabled={!boxes.length}
              onClick={() => setBoxes(boxes.slice(0, -1))}
            >
              <Undo2 size={14} aria-hidden="true" /> Undo
            </button>
            <button type="button" disabled={!boxes.length} onClick={() => setBoxes([])}>
              <RotateCcw size={14} aria-hidden="true" /> Clear
            </button>
          </div>
        </div>

        <div className="evidence-review-list">
          <section className="scan-panel" aria-labelledby="scan-panel-title" aria-live="polite">
            <h3 id="scan-panel-title" tabIndex={-1}>
              <Sparkles size={18} aria-hidden="true" /> Automatic check
            </h3>
            {scanning ? (
              <div className="scan-status">
                <LoaderCircle size={16} className="spin" aria-hidden="true" />
                <span>
                  {scan.status === "running" && scan.progress && scan.progress.pages > 1
                    ? `Reading page ${scan.progress.page} of ${scan.progress.pages} for card numbers, phone numbers, addresses and birthdays…`
                    : "Reading the file for card numbers, phone numbers, addresses and birthdays…"}
                </span>
                <button type="button" onClick={() => stopScan.current?.()}>
                  Skip
                </button>
              </div>
            ) : scan.status === "failed" || scan.status === "stopped" ? (
              <p className="scan-note is-warning">
                {scan.status === "failed"
                  ? "The automatic check couldn’t run on this device. Check the file yourself using the list below."
                  : "You skipped the automatic check. Check the file yourself using the list below."}
              </p>
            ) : suggestions.length ? (
              <>
                <p className="scan-note">
                  We blacked out {suggestions.length}{" "}
                  {suggestions.length === 1 ? "thing that looks" : "things that look"} private.
                  Untick any that should stay visible, like your own business phone.
                </p>
                <ul className="scan-list">
                  {suggestions.map((item) => (
                    <li key={item.id}>
                      <label onMouseEnter={() => setFocused(item.id)}>
                        <input
                          type="checkbox"
                          checked={item.on}
                          onFocus={() => showSuggestion(item.id)}
                          onBlur={() => setFocused(null)}
                          onChange={(event) =>
                            setSuggestions((current) =>
                              current.map((other) =>
                                other.id === item.id
                                  ? { ...other, on: event.target.checked }
                                  : other,
                              ),
                            )
                          }
                        />
                        <span>
                          <strong>{KIND_LABEL[item.kind]}</strong> {item.preview}
                          {pageCount > 1 ? ` · page ${item.page + 1}` : ""}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="scan-note">
                Nothing found that looks like a card number, phone number,
                email, address, birthday or labelled name.
              </p>
            )}
            {!scanning && (
              <p className="scan-limits">
                It only catches names written after a label like “Bill to” or
                “Customer”. It can’t see faces, signatures or handwriting, and
                it can misread blurry photos. Still look yourself.
              </p>
            )}
          </section>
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
            {isPdf
              ? " Pages upload as images, so hidden text and anything under your black boxes is gone for good."
              : " We also strip the photo’s hidden location data."}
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
        {!loadError && (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !pages || scanning}
            aria-busy={busy || scanning}
            onClick={() => void approve()}
          >
            {busy
              ? "Preparing…"
              : scanning
                ? "Checking the file…"
                : allBoxes.length
                  ? `Upload with ${allBoxes.length} ${allBoxes.length === 1 ? "area" : "areas"} blacked out`
                  : "Nothing private shows. Upload it"}
          </button>
        )}
      </div>
    </dialog>
  )
}
