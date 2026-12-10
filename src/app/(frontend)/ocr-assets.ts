// The OCR engine's files, served from this site rather than a CDN, so the
// scan works where third-party CDNs are blocked and no one else learns that
// a file is being checked. Kept in its own module so the bundler resolves
// each file as an asset next to the app's chunks (like pdf-worker.ts).
export const ocrAssets = () => ({
  workerPath: new URL("tesseract.js/dist/worker.min.js", import.meta.url).toString(),
  // SIMD build: every browser from 2023 on supports it. Older ones fail the
  // scan, and the owner is told to check the file by eye.
  corePath: new URL(
    "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
    import.meta.url,
  ).toString(),
  // English model, compact "best_int" variant (about 3 MB), copied into
  // public/ocr/ from @tesseract.js-data/eng (MIT) by scripts/copy-ocr-model.mjs. The worker runs from a
  // blob: URL, so this has to be an absolute URL.
  languagePath: new URL("/ocr", window.location.origin).toString(),
})
