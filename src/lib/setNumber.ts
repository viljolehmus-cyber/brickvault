/**
 * LEGO set number validation, normalisation and OCR candidate extraction.
 *
 * Rebrickable identifies sets as "<number>-<variant>", e.g. "75192-1".
 * Most sets printed on instruction booklets are 4–6 digit numbers ("6020",
 * "10294", "75192"), a few are 7 digits, and some promotional sets contain
 * letters ("COMCON024", "bb0101").
 */

const SET_NUM_RE = /^[a-z0-9]{2,20}(-\d{1,3})?$/i

export interface ValidationResult {
  ok: boolean
  value: string
  message?: string
}

/** Cleans up user input: trims, removes spaces and normalises dashes. */
export function cleanSetNumber(input: string): string {
  return input
    .trim()
    .replace(/[‐-―−_]/g, '-')
    .replace(/\s+/g, '')
    .replace(/^#/, '')
}

export function validateSetNumber(input: string): ValidationResult {
  const value = cleanSetNumber(input)
  if (!value) return { ok: false, value, message: 'Enter a set number, for example 75192 or 10294-1.' }
  const base = value.split('-')[0]
  if (/^\d+$/.test(base) && base.length < 3) {
    return { ok: false, value, message: 'That number looks too short for a LEGO set.' }
  }
  if (!SET_NUM_RE.test(value)) {
    return {
      ok: false,
      value,
      message: 'Set numbers contain letters or digits, optionally followed by a variant like "-1".',
    }
  }
  return { ok: true, value }
}

/** Returns base number and variant ("75192-2" -> ["75192", 2]). */
export function splitSetNumber(setNum: string): { base: string; variant: number | null } {
  const m = cleanSetNumber(setNum).match(/^(.*?)(?:-(\d{1,3}))?$/)
  return { base: m?.[1] ?? setNum, variant: m?.[2] ? Number(m[2]) : null }
}

/** "75192" -> "75192-1" (Rebrickable's default variant). */
export function withDefaultVariant(setNum: string): string {
  const { base, variant } = splitSetNumber(setNum)
  return `${base}-${variant ?? 1}`
}

/** Display form: hides the "-1" default variant. */
export function displaySetNumber(setNum: string): string {
  return setNum.replace(/-1$/, '')
}

// ---------------------------------------------------------------------------
// OCR candidate extraction
// ---------------------------------------------------------------------------

export interface OcrWord {
  text: string
  confidence: number
  bbox: { x0: number; y0: number; x1: number; y1: number }
  lineText: string
  pass: number
}

export interface SetNumberCandidate {
  value: string
  /** 0–100 relative score used for ranking. */
  score: number
  confidence: number
  occurrences: number
  reason: string
}

// Characters OCR commonly confuses with digits.
const DIGIT_LOOKALIKES: Record<string, string> = {
  O: '0', o: '0', Q: '0', D: '0', U: '0',
  I: '1', l: '1', i: '1', '|': '1', '!': '1', L: '1', j: '1', J: '1',
  Z: '2', z: '2',
  E: '3',
  A: '4', h: '4',
  S: '5', s: '5', $: '5',
  G: '6', b: '6',
  T: '7', '?': '7',
  B: '8', '&': '8',
  g: '9', q: '9',
}

function normaliseToken(token: string): string {
  const stripped = token.replace(/^[^\w|!$&?]+|[^\w|!$&?]+$/g, '')
  const digits = (stripped.match(/\d/g) ?? []).length
  // Only coerce lookalikes in tokens that are already mostly digits.
  if (digits === 0 || digits / stripped.length < 0.6) return stripped
  return stripped
    .split('')
    .map((c) => (/\d|-/.test(c) ? c : (DIGIT_LOOKALIKES[c] ?? c)))
    .join('')
}

interface RawCandidate {
  value: string
  confidence: number
  height: number
  pass: number
  context: string
  merged: boolean
}

const YEAR_MIN = 1949
const YEAR_MAX = 2035

function scoreCandidate(raw: RawCandidate[], maxHeight: number, passes: number): SetNumberCandidate {
  const value = raw[0].value
  const digits = value.split('-')[0]
  const len = digits.length
  const bestConf = Math.max(...raw.map((r) => r.confidence))
  const bestHeight = Math.max(...raw.map((r) => r.height))
  const passesSeen = new Set(raw.map((r) => r.pass)).size
  const reasons: string[] = []

  let score = (bestConf / 100) * 35
  // Length prior: 5-digit numbers are the most common modern set numbers.
  score += len === 5 ? 25 : len === 4 ? 17 : len === 6 ? 15 : len === 7 ? 4 : 0
  // Big text on a booklet cover is usually the set number.
  const relHeight = maxHeight > 0 ? bestHeight / maxHeight : 0
  score += relHeight * 25
  if (relHeight > 0.6) reasons.push('large print')
  // Seen in multiple OCR passes.
  if (passes > 1) score += ((passesSeen - 1) / (passes - 1)) * 15
  if (passesSeen > 1) reasons.push(`found in ${passesSeen} passes`)
  if (value.includes('-')) score += 6

  const n = Number(digits)
  const context = raw.map((r) => r.context).join(' ')
  if (len === 4 && n >= YEAR_MIN && n <= YEAR_MAX) {
    score -= 14
    if (/©|\(c\)|lego group|copyright/i.test(context)) score -= 20
    reasons.push('may be a year')
  }
  // 7-digit numbers starting with 4 or 6 are typically booklet/element IDs.
  if (len === 7 && /^[46]/.test(digits)) {
    score -= 25
    reasons.push('looks like a booklet ID')
  }
  if (raw.every((r) => r.merged)) score -= 8

  return {
    value,
    score: Math.max(0, Math.min(100, Math.round(score))),
    confidence: Math.round(bestConf),
    occurrences: raw.length,
    reason: reasons.join(', '),
  }
}

/**
 * Finds plausible set numbers in OCR output from one or more passes.
 * Returns candidates ranked best-first.
 */
export function extractSetNumberCandidates(words: OcrWord[], passes: number): SetNumberCandidate[] {
  const raws: RawCandidate[] = []
  const heights = words.map((w) => w.bbox.y1 - w.bbox.y0)
  const maxHeight = Math.max(0, ...heights)

  for (const w of words) {
    const token = normaliseToken(w.text)
    const height = w.bbox.y1 - w.bbox.y0
    // Long digit runs (barcodes, element IDs) are not set numbers.
    if (/\d{9,}/.test(token)) continue
    const re = /(?<!\d)(\d{4,7})(?:-(\d{1,2}))?(?!\d)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(token))) {
      raws.push({
        value: m[2] ? `${m[1]}-${m[2]}` : m[1],
        confidence: w.confidence,
        height,
        pass: w.pass,
        context: w.lineText,
        merged: false,
      })
    }
  }

  // Numbers split by OCR into neighbouring groups ("75 192", "10 29 4").
  const lines = new Map<string, OcrWord[]>()
  for (const w of words) {
    const k = `${w.pass}:${w.lineText}`
    if (!lines.has(k)) lines.set(k, [])
    lines.get(k)!.push(w)
  }
  for (const lineWords of lines.values()) {
    const tokens = lineWords.map((w) => ({ w, t: normaliseToken(w.text) }))
    for (let i = 0; i < tokens.length - 1; i++) {
      const a = tokens[i]
      const b = tokens[i + 1]
      if (!/^\d{1,4}$/.test(a.t) || !/^\d{1,4}$/.test(b.t)) continue
      const gap = b.w.bbox.x0 - a.w.bbox.x1
      const h = Math.max(a.w.bbox.y1 - a.w.bbox.y0, b.w.bbox.y1 - b.w.bbox.y0)
      if (gap > h * 0.8) continue
      const joined = a.t + b.t
      if (joined.length < 4 || joined.length > 6) continue
      raws.push({
        value: joined,
        confidence: Math.min(a.w.confidence, b.w.confidence) * 0.85,
        height: h,
        pass: a.w.pass,
        context: a.w.lineText,
        merged: true,
      })
    }
  }

  const grouped = new Map<string, RawCandidate[]>()
  for (const r of raws) {
    if (!grouped.has(r.value)) grouped.set(r.value, [])
    grouped.get(r.value)!.push(r)
  }

  // "75192-1" and "75192" refer to the same set — merge them under the base number.
  for (const key of [...grouped.keys()]) {
    if (key.endsWith('-1')) {
      const base = key.slice(0, -2)
      if (grouped.has(base)) {
        grouped.get(base)!.push(...grouped.get(key)!.map((r) => ({ ...r, value: base })))
        grouped.delete(key)
      }
    }
  }

  const ranked = [...grouped.values()]
    .map((rs) => scoreCandidate(rs, maxHeight, passes))
    .sort((a, b) => b.score - a.score || b.confidence - a.confidence)

  // A number differing by one digit from a stronger candidate is most likely a
  // misread of it (e.g. "15192" next to "75192"). Keep it as an option, ranked lower.
  for (let i = 1; i < ranked.length; i++) {
    const c = ranked[i]
    if (ranked.slice(0, i).some((s) => s.score > c.score && oneDigitApart(s.value, c.value))) {
      c.score = Math.max(0, c.score - 25)
      c.reason = c.reason ? `${c.reason}, possible misread` : 'possible misread'
    }
  }
  return ranked.sort((a, b) => b.score - a.score || b.confidence - a.confidence).slice(0, 8)
}

function oneDigitApart(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++
  return diff === 1
}
