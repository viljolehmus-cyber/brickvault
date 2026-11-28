/**
 * Rebrickable API v3 integration (https://rebrickable.com/api/v3/docs/).
 *
 * This is the only module that talks to Rebrickable, so the data source can be
 * swapped later without touching the UI. The API key is supplied by the user at
 * runtime (Settings) and is never bundled in the source code.
 */
import type { SetPart } from '../types'
import { readCache, writeCache } from './settings'
import { cleanSetNumber, splitSetNumber, withDefaultVariant } from './setNumber'

const API_BASE = 'https://rebrickable.com/api/v3'

export type RebrickableErrorKind =
  | 'no_key'
  | 'offline'
  | 'unauthorized'
  | 'not_found'
  | 'rate_limited'
  | 'network'
  | 'server'
  | 'invalid_response'

export class RebrickableError extends Error {
  kind: RebrickableErrorKind
  status?: number
  constructor(kind: RebrickableErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'RebrickableError'
    this.kind = kind
    this.status = status
  }
}

/** A set as returned by Rebrickable, mapped to BrickVault naming. */
export interface RemoteSet {
  setNum: string
  name: string
  year?: number
  themeId?: number
  theme: string
  numParts: number
  imageUrl?: string
  url?: string
}

interface RbSet {
  set_num: string
  name: string
  year: number
  theme_id: number
  num_parts: number
  set_img_url: string | null
  set_url: string
}

interface RbTheme {
  id: number
  parent_id: number | null
  name: string
}

interface RbPartCategory {
  id: number
  name: string
}

interface RbInventoryPart {
  part: {
    part_num: string
    name: string
    part_cat_id: number
    part_img_url: string | null
  }
  color: { id: number; name: string; rgb: string; is_trans: boolean }
  quantity: number
  is_spare: boolean
  element_id: string | null
}

interface Paged<T> {
  count: number
  next: string | null
  results: T[]
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function request<T>(pathOrUrl: string, apiKey: string, signal?: AbortSignal, attempt = 0): Promise<T> {
  const key = apiKey.trim()
  if (!key) throw new RebrickableError('no_key', 'Add your Rebrickable API key in Settings to look up sets.')
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new RebrickableError('offline', 'You are offline. Rebrickable lookups need an internet connection.')
  }

  const url = new URL(pathOrUrl.startsWith('http') ? pathOrUrl : `${API_BASE}${pathOrUrl}`)
  // The key is sent as a query parameter so the request stays a CORS "simple
  // request" (no preflight). Rebrickable accepts both this and the header form.
  url.searchParams.set('key', key)

  let res: Response
  try {
    res = await fetch(url.toString(), { headers: { Accept: 'application/json' }, signal, cache: 'no-store' })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new RebrickableError('network', 'Could not reach Rebrickable. Check your connection and try again.')
  }

  if (res.status === 429 && attempt < 2) {
    const retryAfter = Number(res.headers.get('Retry-After')) || 1.5 * (attempt + 1)
    await sleep(Math.min(10, retryAfter) * 1000)
    return request<T>(pathOrUrl, apiKey, signal, attempt + 1)
  }
  if (res.status === 401 || res.status === 403) {
    throw new RebrickableError('unauthorized', 'Rebrickable rejected the API key. Check it in Settings.', res.status)
  }
  if (res.status === 404) throw new RebrickableError('not_found', 'Not found on Rebrickable.', 404)
  if (res.status === 429) {
    throw new RebrickableError('rate_limited', 'Rebrickable is rate-limiting requests. Wait a moment and retry.', 429)
  }
  if (!res.ok) {
    throw new RebrickableError('server', `Rebrickable returned an error (${res.status}). Try again later.`, res.status)
  }
  try {
    return (await res.json()) as T
  } catch {
    throw new RebrickableError('invalid_response', 'Rebrickable sent an unexpected response.')
  }
}

// ---------------------------------------------------------------------------
// Themes & categories (cached in LocalStorage; they rarely change)
// ---------------------------------------------------------------------------

type ThemeMap = Record<number, { name: string; parentId: number | null }>

async function getThemes(apiKey: string, signal?: AbortSignal): Promise<ThemeMap> {
  const cached = readCache<{ at: number; themes: ThemeMap }>('themes')
  if (cached && Date.now() - cached.at < 1000 * 60 * 60 * 24 * 30) return cached.themes
  const themes: ThemeMap = {}
  let next: string | null = '/lego/themes/?page_size=1000'
  while (next) {
    const page: Paged<RbTheme> = await request<Paged<RbTheme>>(next, apiKey, signal)
    for (const t of page.results) themes[t.id] = { name: t.name, parentId: t.parent_id }
    next = page.next
  }
  writeCache('themes', { at: Date.now(), themes })
  return themes
}

/** "Star Wars › Ultimate Collector Series" style label, top-level first. */
function themeLabel(themes: ThemeMap, id: number): string {
  const t = themes[id]
  if (!t) return 'Unknown theme'
  if (t.parentId && themes[t.parentId]) {
    const root = themes[t.parentId].parentId ? themeLabel(themes, t.parentId) : themes[t.parentId].name
    return `${root} › ${t.name}`
  }
  return t.name
}

async function resolveThemeName(apiKey: string, themeId: number, signal?: AbortSignal) {
  try {
    return themeLabel(await getThemes(apiKey, signal), themeId)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    return 'Unknown theme'
  }
}

async function getPartCategories(apiKey: string, signal?: AbortSignal): Promise<Record<number, string>> {
  const cached = readCache<{ at: number; cats: Record<number, string> }>('partCategories')
  if (cached && Date.now() - cached.at < 1000 * 60 * 60 * 24 * 30) return cached.cats
  const page = await request<Paged<RbPartCategory>>('/lego/part_categories/?page_size=1000', apiKey, signal)
  const cats = Object.fromEntries(page.results.map((c) => [c.id, c.name]))
  writeCache('partCategories', { at: Date.now(), cats })
  return cats
}

function mapSet(s: RbSet, theme: string): RemoteSet {
  return {
    setNum: s.set_num,
    name: s.name,
    year: s.year || undefined,
    themeId: s.theme_id,
    theme,
    numParts: s.num_parts,
    imageUrl: s.set_img_url ?? undefined,
    url: s.set_url,
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Verifies the API key with a tiny request. */
export async function testApiKey(apiKey: string): Promise<void> {
  await request('/lego/colors/?page_size=1', apiKey)
}

export async function getSet(apiKey: string, setNum: string, signal?: AbortSignal): Promise<RemoteSet> {
  const s = await request<RbSet>(`/lego/sets/${encodeURIComponent(setNum)}/`, apiKey, signal)
  return mapSet(s, await resolveThemeName(apiKey, s.theme_id, signal))
}

/**
 * Looks up a set number as printed on a booklet. "75192" tries "75192-1" and
 * also lists other variants ("75192-2"…). Returns best matches first.
 * Throws RebrickableError('not_found') when nothing matches.
 */
export async function findSetsByNumber(apiKey: string, input: string, signal?: AbortSignal): Promise<RemoteSet[]> {
  const clean = cleanSetNumber(input)
  const { base, variant } = splitSetNumber(clean)

  const exact = request<RbSet>(`/lego/sets/${encodeURIComponent(withDefaultVariant(clean))}/`, apiKey, signal).catch(
    (err) => {
      if (err instanceof RebrickableError && err.kind === 'not_found') return null
      throw err
    },
  )
  const search =
    variant === null
      ? request<Paged<RbSet>>(`/lego/sets/?search=${encodeURIComponent(base)}&page_size=40`, apiKey, signal)
          .then((p) => p.results.filter((s) => s.set_num.toLowerCase().startsWith(`${base.toLowerCase()}-`)))
          .catch((err) => {
            if (err instanceof RebrickableError && err.kind === 'not_found') return []
            throw err
          })
      : Promise.resolve([] as RbSet[])

  const [exactSet, variants] = await Promise.all([exact, search])
  const all = [...(exactSet ? [exactSet] : []), ...variants]
  const unique = [...new Map(all.map((s) => [s.set_num, s])).values()]
  if (unique.length === 0) {
    throw new RebrickableError('not_found', `No set with number ${clean} was found on Rebrickable.`, 404)
  }
  unique.sort((a, b) => a.set_num.localeCompare(b.set_num, undefined, { numeric: true }))

  let themes: ThemeMap = {}
  try {
    themes = await getThemes(apiKey, signal)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
  }
  return unique.map((s) => mapSet(s, themeLabel(themes, s.theme_id)))
}

/** Free-text search (name or number), used for manual lookup. */
export async function searchSets(apiKey: string, query: string, signal?: AbortSignal): Promise<RemoteSet[]> {
  const page = await request<Paged<RbSet>>(
    `/lego/sets/?search=${encodeURIComponent(query)}&page_size=24&ordering=-year`,
    apiKey,
    signal,
  )
  let themes: ThemeMap = {}
  try {
    themes = await getThemes(apiKey, signal)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
  }
  return page.results.map((s) => mapSet(s, themeLabel(themes, s.theme_id)))
}

export function partKey(partNum: string, colorId: number | null, isSpare: boolean) {
  return `${partNum}|${colorId ?? 'x'}|${isSpare ? 's' : 'r'}`
}

/** Downloads the full required-parts inventory for a set (all pages). */
export async function getSetParts(
  apiKey: string,
  setNum: string,
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<SetPart[]> {
  let cats: Record<number, string> = {}
  try {
    cats = await getPartCategories(apiKey, signal)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
  }
  const byKey = new Map<string, SetPart>()
  let next: string | null = `/lego/sets/${encodeURIComponent(setNum)}/parts/?page_size=1000`
  let loaded = 0
  while (next) {
    const page: Paged<RbInventoryPart> = await request<Paged<RbInventoryPart>>(next, apiKey, signal)
    for (const r of page.results) {
      const key = partKey(r.part.part_num, r.color.id, r.is_spare)
      const existing = byKey.get(key)
      if (existing) {
        existing.quantity += r.quantity
        continue
      }
      byKey.set(key, {
        key,
        partNum: r.part.part_num,
        name: r.part.name,
        colorId: r.color.id,
        colorName: r.color.name,
        colorRgb: r.color.rgb,
        isTrans: r.color.is_trans,
        quantity: r.quantity,
        isSpare: r.is_spare,
        imageUrl: r.part.part_img_url ?? undefined,
        categoryId: r.part.part_cat_id,
        category: cats[r.part.part_cat_id] ?? 'Other',
        elementId: r.element_id ?? undefined,
      })
    }
    loaded += page.results.length
    onProgress?.(loaded, page.count)
    next = page.next
  }
  return [...byKey.values()]
}

export function describeError(err: unknown): string {
  if (err instanceof RebrickableError) return err.message
  if ((err as Error)?.name === 'AbortError') return 'Cancelled.'
  return 'Something went wrong while contacting Rebrickable.'
}
