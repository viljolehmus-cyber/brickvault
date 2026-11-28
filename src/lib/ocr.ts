import { createWorker, OEM, PSM, type Worker } from 'tesseract.js'
import { relaxedSimd, simd } from 'wasm-feature-detect'
import { preprocess, type PreprocessVariant } from './imageProcessing'
import { extractSetNumberCandidates, type OcrWord, type SetNumberCandidate } from './setNumber'

/**
 * Browser-side OCR using Tesseract.js. The worker, WebAssembly core and English
 * language data are served by BrickVault itself from `<base>/ocr/`
 * (see scripts/copy-ocr-assets.mjs). They download on first use (~7 MB) and are
 * cached by the service worker afterwards, so OCR keeps working offline.
 */

export interface OcrProgress {
  stage: 'loading' | 'recognizing'
  /** 0–1 overall progress. */
  progress: number
  message: string
}

export interface OcrResult {
  candidates: SetNumberCandidate[]
  text: string
  durationMs: number
  passes: number
}

function assetUrl(path: string) {
  return new URL(`${import.meta.env.BASE_URL}ocr/${path}`, window.location.origin).href
}

let workerPromise: Promise<Worker> | null = null
let progressListener: ((p: number, status: string) => void) | null = null

/** Must match the runtime cache name in vite.config.ts. */
const OCR_CACHE = 'brickvault-ocr'

/**
 * Stores the OCR files in the offline cache explicitly. The service worker
 * caches them on use too, but not if OCR ran before it took control of the page.
 */
async function cacheOcrAssets() {
  if (!('caches' in window)) return
  const core = (await relaxedSimd())
    ? 'tesseract-core-relaxedsimd-lstm.wasm.js'
    : (await simd())
      ? 'tesseract-core-simd-lstm.wasm.js'
      : 'tesseract-core-lstm.wasm.js'
  const cache = await caches.open(OCR_CACHE)
  for (const url of [assetUrl('worker.min.js'), assetUrl(`core/${core}`), assetUrl('lang/eng.traineddata.gz')]) {
    if (!(await cache.match(url))) await cache.add(url)
  }
}

function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: assetUrl('worker.min.js'),
      corePath: assetUrl('core'),
      langPath: assetUrl('lang'),
      workerBlobURL: false,
      logger: (m) => progressListener?.(m.progress, m.status),
    })
    workerPromise.then(
      () => void cacheOcrAssets().catch(() => {}),
      () => {
        workerPromise = null
      },
    )
  }
  return workerPromise
}

export function isOcrEngineLoaded() {
  return workerPromise !== null
}

/** Downloads and initialises the OCR engine ahead of time (e.g. for offline use). */
export async function prepareOcr(onProgress?: (p: OcrProgress) => void): Promise<void> {
  progressListener = (p, status) =>
    onProgress?.({ stage: 'loading', progress: p, message: describeStatus(status) })
  try {
    await getWorker()
    await cacheOcrAssets()
  } finally {
    progressListener = null
  }
}

function describeStatus(status: string) {
  if (status.includes('loading tesseract core')) return 'Loading OCR engine…'
  if (status.includes('loading language')) return 'Loading language data…'
  if (status.includes('initializ')) return 'Starting OCR engine…'
  if (status.includes('recognizing')) return 'Reading text…'
  return 'Preparing…'
}

interface Pass {
  variant: PreprocessVariant
  psm: PSM
  digitsOnly: boolean
  rotateAuto: boolean
}

const STANDARD_PASSES: Pass[] = [
  { variant: 'enhanced', psm: PSM.SPARSE_TEXT, digitsOnly: false, rotateAuto: true },
  { variant: 'binary', psm: PSM.SPARSE_TEXT, digitsOnly: true, rotateAuto: true },
]

const THOROUGH_PASSES: Pass[] = [
  ...STANDARD_PASSES,
  { variant: 'inverted', psm: PSM.SPARSE_TEXT, digitsOnly: true, rotateAuto: true },
  { variant: 'enhanced', psm: PSM.AUTO, digitsOnly: false, rotateAuto: true },
]

/**
 * Runs several OCR passes over differently pre-processed versions of the image
 * and merges the detected set-number candidates.
 */
export async function recognizeSetNumbers(
  base: HTMLCanvasElement,
  opts: { thorough?: boolean; onProgress?: (p: OcrProgress) => void; signal?: AbortSignal } = {},
): Promise<OcrResult> {
  const start = performance.now()
  const passes = opts.thorough ? THOROUGH_PASSES : STANDARD_PASSES
  const report = opts.onProgress ?? (() => {})

  const firstLoad = !isOcrEngineLoaded()
  progressListener = (p, status) => {
    if (!status.includes('recognizing'))
      report({ stage: 'loading', progress: p * 0.2, message: describeStatus(status) })
  }
  report({
    stage: 'loading',
    progress: 0,
    message: firstLoad ? 'Loading OCR engine (first time only)…' : 'Preparing image…',
  })
  const worker = await getWorker()

  const words: OcrWord[] = []
  const texts: string[] = []
  try {
    for (let i = 0; i < passes.length; i++) {
      if (opts.signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
      const pass = passes[i]
      const passStart = 0.2 + (i / passes.length) * 0.8
      const passSpan = 0.8 / passes.length
      report({
        stage: 'recognizing',
        progress: passStart,
        message: `Reading text · pass ${i + 1} of ${passes.length}`,
      })
      progressListener = (p, status) => {
        if (status.includes('recognizing'))
          report({
            stage: 'recognizing',
            progress: passStart + p * passSpan,
            message: `Reading text · pass ${i + 1} of ${passes.length}`,
          })
      }
      const canvas = preprocess(base, pass.variant)
      await worker.setParameters({
        tessedit_pageseg_mode: pass.psm,
        tessedit_char_whitelist: pass.digitsOnly ? '0123456789-' : '',
        // Photos carry no reliable DPI; a fixed value avoids Tesseract's estimation warnings.
        user_defined_dpi: '300',
      })
      const { data } = await worker.recognize(canvas, { rotateAuto: pass.rotateAuto }, { text: true, blocks: true })
      texts.push(data.text)
      for (const block of data.blocks ?? []) {
        for (const para of block.paragraphs) {
          for (const line of para.lines) {
            for (const word of line.words) {
              words.push({
                text: word.text,
                confidence: word.confidence,
                bbox: word.bbox,
                lineText: line.text,
                pass: i,
              })
            }
          }
        }
      }
    }
  } finally {
    progressListener = null
  }

  report({ stage: 'recognizing', progress: 1, message: 'Done' })
  return {
    candidates: extractSetNumberCandidates(words, passes.length),
    text: texts[0] ?? '',
    durationMs: Math.round(performance.now() - start),
    passes: passes.length,
  }
}
