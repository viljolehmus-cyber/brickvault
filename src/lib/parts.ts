import type { BuildProgress, Collection, LegoSet, PartProgress, SetPart, UserPart } from '../types'

export interface ProgressSummary {
  required: number
  found: number
  missing: number
  remaining: number
  /** 0–100 */
  percent: number
  lots: number
  lotsComplete: number
}

const EMPTY: PartProgress = { found: 0, missing: 0 }

export function partProgress(progress: BuildProgress | undefined, key: string): PartProgress {
  return progress?.parts[key] ?? EMPTY
}

/** Progress counts exclude spare parts (they are extras, not required). */
export function summarizeProgress(parts: SetPart[] | undefined, progress: BuildProgress | undefined): ProgressSummary {
  let required = 0
  let found = 0
  let missing = 0
  let lots = 0
  let lotsComplete = 0
  for (const p of parts ?? []) {
    if (p.isSpare) continue
    const pp = partProgress(progress, p.key)
    required += p.quantity
    found += Math.min(pp.found, p.quantity)
    missing += Math.min(pp.missing, p.quantity)
    lots++
    if (pp.found >= p.quantity) lotsComplete++
  }
  const remaining = Math.max(0, required - found - missing)
  return {
    required,
    found,
    missing,
    remaining,
    percent: required ? Math.round((found / required) * 100) : 0,
    lots,
    lotsComplete,
  }
}

/** Identity of a physical part regardless of set or spare flag. */
export function ownedKey(partNum: string, colorId: number | null) {
  return `${partNum}|${colorId ?? 'x'}`
}

export interface PartUsage {
  set: LegoSet
  part: SetPart
  progress: PartProgress
}

export interface AggregatedPart {
  key: string
  partNum: string
  name: string
  colorId: number | null
  colorName: string
  colorRgb?: string
  isTrans?: boolean
  imageUrl?: string
  category: string
  /** Total required across all sets (non-spare). */
  required: number
  /** Physically found for set rebuilds. */
  foundInSets: number
  missing: number
  /** Loose pieces the user confirmed they own. */
  loose: number
  usages: PartUsage[]
}

/** Builds one row per physical part (part number + colour) across all sets and loose parts. */
export function aggregateParts(collection: Collection): AggregatedPart[] {
  const map = new Map<string, AggregatedPart>()
  const setsById = new Map(collection.sets.map((s) => [s.id, s]))

  for (const [setId, parts] of Object.entries(collection.parts)) {
    const set = setsById.get(setId)
    if (!set) continue
    const prog = collection.progress[setId]
    for (const p of parts) {
      const key = ownedKey(p.partNum, p.colorId)
      let agg = map.get(key)
      if (!agg) {
        agg = {
          key,
          partNum: p.partNum,
          name: p.name,
          colorId: p.colorId,
          colorName: p.colorName,
          colorRgb: p.colorRgb,
          isTrans: p.isTrans,
          imageUrl: p.imageUrl,
          category: p.category,
          required: 0,
          foundInSets: 0,
          missing: 0,
          loose: 0,
          usages: [],
        }
        map.set(key, agg)
      }
      if (!agg.imageUrl && p.imageUrl) agg.imageUrl = p.imageUrl
      const pp = partProgress(prog, p.key)
      if (!p.isSpare) agg.required += p.quantity
      agg.foundInSets += Math.min(pp.found, p.quantity)
      agg.missing += Math.min(pp.missing, p.quantity)
      agg.usages.push({ set, part: p, progress: pp })
    }
  }

  for (const u of collection.userParts) {
    let agg = map.get(u.key)
    if (!agg) {
      agg = {
        key: u.key,
        partNum: u.partNum,
        name: u.name,
        colorId: u.colorId,
        colorName: u.colorName,
        colorRgb: u.colorRgb,
        imageUrl: u.imageUrl,
        category: u.category,
        required: 0,
        foundInSets: 0,
        missing: 0,
        loose: 0,
        usages: [],
      }
      map.set(u.key, agg)
    }
    agg.loose += u.quantity
  }
  return [...map.values()]
}

export function userPartFromAggregate(a: AggregatedPart, quantity: number): UserPart {
  return {
    key: a.key,
    partNum: a.partNum,
    name: a.name,
    colorId: a.colorId,
    colorName: a.colorName,
    colorRgb: a.colorRgb,
    imageUrl: a.imageUrl,
    category: a.category,
    quantity,
    updatedAt: new Date().toISOString(),
  }
}

/** CSV of missing parts (Part, Color, Quantity) – handy for ordering replacements. */
export function missingPartsCsv(parts: SetPart[], progress: BuildProgress | undefined) {
  const rows = [['Part', 'Name', 'Color', 'Quantity']]
  for (const p of parts) {
    const pp = partProgress(progress, p.key)
    if (pp.missing > 0) rows.push([p.partNum, p.name, p.colorName, String(pp.missing)])
  }
  return rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')
}
