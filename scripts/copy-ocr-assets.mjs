// Copies the Tesseract.js worker, WebAssembly core and English language data
// from node_modules into public/ocr so BrickVault can serve OCR assets itself
// (no third-party CDN, and the service worker can cache them for offline use).
import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const nm = join(root, 'node_modules')
const out = join(root, 'public', 'ocr')

const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  // LSTM-only builds (BrickVault always uses the LSTM engine). Tesseract picks
  // the best variant for the browser at runtime.
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core/tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core/tesseract-core-simd-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz'],
]

for (const [from, to] of files) {
  const src = join(nm, from)
  if (!existsSync(src)) {
    console.error(`[copy-ocr-assets] Missing ${from}. Did you run "npm install"?`)
    process.exit(1)
  }
  const dest = join(out, to)
  mkdirSync(dirname(dest), { recursive: true })
  cpSync(src, dest)
}
console.log(`[copy-ocr-assets] Copied ${files.length} OCR assets to public/ocr`)
