// pdf.js runs its parser in a web worker. Kept in its own module so the
// bundler resolves the worker file as an asset next to the app's chunks.
export const pdfWorkerUrl = () =>
  new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()
