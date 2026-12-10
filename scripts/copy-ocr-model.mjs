// Copies the English OCR model from @tesseract.js-data/eng into public/ocr/
// so the upload privacy check can load it from this site. Runs after every
// `pnpm install` (postinstall). The file isn't committed: the repo stores
// .gz files in Git LFS, which builds don't fetch.
import { copyFileSync, mkdirSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)
const root = path.dirname(require.resolve("@tesseract.js-data/eng/package.json"))
const target = path.resolve(import.meta.dirname, "../public/ocr")
mkdirSync(target, { recursive: true })
copyFileSync(path.join(root, "4.0.0_best_int/eng.traineddata.gz"), path.join(target, "eng.traineddata.gz"))
console.log("Copied the OCR model to public/ocr/eng.traineddata.gz")
