/**
 * Canvas-based image preprocessing for OCR on imperfect booklet photos
 * (angled, dark, low-contrast, any size).
 */

export type Rotation = 0 | 90 | 180 | 270

/** Normalised crop rectangle (0–1 relative to the rotated image). */
export interface CropRect {
  x: number
  y: number
  w: number
  h: number
}

export async function loadImage(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    // Applies EXIF orientation so phone photos are upright.
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(blob)
      const img = new Image()
      img.onload = () => {
        URL.revokeObjectURL(url)
        resolve(img)
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        reject(new Error('This file could not be read as an image.'))
      }
      img.src = url
    })
  }
}

function sourceSize(src: ImageBitmap | HTMLImageElement) {
  return 'naturalWidth' in src ? { w: src.naturalWidth, h: src.naturalHeight } : { w: src.width, h: src.height }
}

function createCanvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

/**
 * Draws the image rotated and (optionally) cropped, resized so the long side is
 * within [minLong, maxLong]. Upscaling small crops helps Tesseract a lot.
 */
export function renderSource(
  src: ImageBitmap | HTMLImageElement,
  opts: { rotation?: Rotation; crop?: CropRect | null; minLong?: number; maxLong?: number } = {},
): HTMLCanvasElement {
  const { rotation = 0, crop = null, minLong = 1400, maxLong = 2200 } = opts
  const { w: sw, h: sh } = sourceSize(src)
  const rotated = rotation === 90 || rotation === 270
  const rw = rotated ? sh : sw
  const rh = rotated ? sw : sh

  // 1) rotate at full resolution
  const rot = createCanvas(rw, rh)
  const rctx = rot.getContext('2d')!
  rctx.translate(rw / 2, rh / 2)
  rctx.rotate((rotation * Math.PI) / 180)
  rctx.drawImage(src, -sw / 2, -sh / 2)

  // 2) crop + scale
  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 }
  const cx = c.x * rw
  const cy = c.y * rh
  const cw = Math.max(8, c.w * rw)
  const ch = Math.max(8, c.h * rh)
  const long = Math.max(cw, ch)
  const scale = long > maxLong ? maxLong / long : long < minLong ? Math.min(3, minLong / long) : 1
  const out = createCanvas(cw * scale, ch * scale)
  const octx = out.getContext('2d')!
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = 'high'
  octx.drawImage(rot, cx, cy, cw, ch, 0, 0, out.width, out.height)
  return out
}

/** Luminance grayscale, returned as a single-channel array. */
function toGray(data: ImageData): Uint8ClampedArray {
  const { data: px } = data
  const g = new Uint8ClampedArray(px.length / 4)
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    g[j] = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
  }
  return g
}

/** Percentile-based contrast stretch with automatic gamma for dark photos. */
function stretch(gray: Uint8ClampedArray, low = 0.01, high = 0.99) {
  const hist = new Uint32Array(256)
  let sum = 0
  for (const v of gray) {
    hist[v]++
    sum += v
  }
  const total = gray.length
  let acc = 0
  let lo = 0
  let hi = 255
  for (let i = 0; i < 256; i++) {
    acc += hist[i]
    if (acc >= total * low) {
      lo = i
      break
    }
  }
  acc = 0
  for (let i = 255; i >= 0; i--) {
    acc += hist[i]
    if (acc >= total * (1 - high)) {
      hi = i
      break
    }
  }
  const range = Math.max(1, hi - lo)
  const mean = sum / total
  // Brighten dark images (mean < 100) with gamma < 1.
  const gamma = mean < 100 ? Math.max(0.55, mean / 140) : 1
  const lut = new Uint8ClampedArray(256)
  for (let i = 0; i < 256; i++) {
    const n = Math.min(1, Math.max(0, (i - lo) / range))
    lut[i] = Math.round(Math.pow(n, gamma) * 255)
  }
  for (let i = 0; i < gray.length; i++) gray[i] = lut[gray[i]]
}

/**
 * Bradley–Roth adaptive threshold using an integral image. Copes with uneven
 * lighting, shadows and glare much better than one global threshold.
 */
function adaptiveThreshold(gray: Uint8ClampedArray, w: number, h: number, t = 0.15) {
  const integral = new Float64Array((w + 1) * (h + 1))
  for (let y = 1; y <= h; y++) {
    let rowSum = 0
    for (let x = 1; x <= w; x++) {
      rowSum += gray[(y - 1) * w + (x - 1)]
      integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + rowSum
    }
  }
  const s = Math.max(8, Math.round(Math.max(w, h) / 16))
  const half = s >> 1
  const out = new Uint8ClampedArray(gray.length)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - half)
    const y1 = Math.min(h - 1, y + half)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - half)
      const x1 = Math.min(w - 1, x + half)
      const count = (x1 - x0 + 1) * (y1 - y0 + 1)
      const sum =
        integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
        integral[y0 * (w + 1) + (x1 + 1)] -
        integral[(y1 + 1) * (w + 1) + x0] +
        integral[y0 * (w + 1) + x0]
      out[y * w + x] = gray[y * w + x] * count <= sum * (1 - t) ? 0 : 255
    }
  }
  return out
}

function writeGray(canvas: HTMLCanvasElement, gray: Uint8ClampedArray) {
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(canvas.width, canvas.height)
  for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
    img.data[i] = img.data[i + 1] = img.data[i + 2] = gray[j]
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
}

function readGray(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  return toGray(ctx.getImageData(0, 0, canvas.width, canvas.height))
}

function cloneCanvas(src: HTMLCanvasElement) {
  const c = createCanvas(src.width, src.height)
  c.getContext('2d')!.drawImage(src, 0, 0)
  return c
}

export type PreprocessVariant = 'enhanced' | 'binary' | 'inverted'

/**
 * Produces an OCR-ready canvas:
 *  - enhanced: grayscale + contrast stretch (+ gamma for dark photos)
 *  - binary:   enhanced + adaptive threshold, normalised to dark text on light
 *  - inverted: binary, inverted (catches light digits on dark printed bands)
 */
export function preprocess(base: HTMLCanvasElement, variant: PreprocessVariant): HTMLCanvasElement {
  const c = cloneCanvas(base)
  const gray = readGray(c)
  stretch(gray)
  if (variant === 'enhanced') {
    writeGray(c, gray)
    return c
  }
  let bin = adaptiveThreshold(gray, c.width, c.height)
  let dark = 0
  for (const v of bin) if (v === 0) dark++
  const mostlyDark = dark > bin.length / 2
  // Tesseract expects dark text on a light background.
  const invert = variant === 'inverted' ? !mostlyDark : mostlyDark
  if (invert) bin = bin.map((v) => 255 - v)
  writeGray(c, bin)
  return c
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), type, quality),
  )
}

/** Downscales a photo for storage (keeps IndexedDB usage reasonable). */
export async function compressForStorage(blob: Blob, maxLong = 1600, rotation: Rotation = 0): Promise<Blob> {
  const img = await loadImage(blob)
  const canvas = renderSource(img, { rotation, minLong: 1, maxLong })
  return canvasToBlob(canvas, 'image/jpeg', 0.85)
}
