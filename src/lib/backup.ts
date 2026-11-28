import type { BackupFile, BuildStatus, Collection, LegoSet, StoredImage } from '../types'
import { getAllImages } from './db'

const STATUSES: BuildStatus[] = ['not_started', 'in_progress', 'completed', 'missing_pieces']

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

async function dataUrlToBlob(url: string): Promise<Blob> {
  const res = await fetch(url)
  return res.blob()
}

export async function createBackup(collection: Collection, includeImages: boolean): Promise<BackupFile> {
  const backup: BackupFile = {
    app: 'BrickVault',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    collection,
  }
  if (includeImages) {
    const referenced = new Set(collection.sets.flatMap((s) => [s.imageId, s.bookletImageId]).filter(Boolean))
    const images = await getAllImages()
    backup.images = {}
    for (const img of images) {
      if (referenced.has(img.id)) backup.images[img.id] = await blobToDataUrl(img.blob)
    }
  }
  return backup
}

export function downloadJson(data: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  downloadBlob(blob, filename)
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export class BackupError extends Error {}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Validates and normalises a parsed backup file. Throws BackupError with a readable message. */
export function parseBackup(raw: unknown): { collection: Collection; images: Record<string, string> } {
  if (!isObj(raw) || raw.app !== 'BrickVault') {
    throw new BackupError('This file is not a BrickVault backup.')
  }
  if (raw.schemaVersion !== 1) {
    throw new BackupError(`Unsupported backup version (${String(raw.schemaVersion)}).`)
  }
  const c = raw.collection
  if (!isObj(c) || !Array.isArray(c.sets)) throw new BackupError('The backup is missing its collection data.')

  const now = new Date().toISOString()
  const sets: LegoSet[] = []
  for (const s of c.sets as unknown[]) {
    if (!isObj(s) || typeof s.id !== 'string' || typeof s.setNum !== 'string' || typeof s.name !== 'string') {
      throw new BackupError('The backup contains an invalid set entry.')
    }
    sets.push({
      id: s.id,
      setNum: s.setNum,
      name: s.name,
      theme: typeof s.theme === 'string' ? s.theme : 'Unknown theme',
      themeId: typeof s.themeId === 'number' ? s.themeId : undefined,
      year: typeof s.year === 'number' ? s.year : undefined,
      numParts: typeof s.numParts === 'number' ? s.numParts : 0,
      imageUrl: typeof s.imageUrl === 'string' ? s.imageUrl : undefined,
      imageId: typeof s.imageId === 'string' ? s.imageId : undefined,
      bookletImageId: typeof s.bookletImageId === 'string' ? s.bookletImageId : undefined,
      status: STATUSES.includes(s.status as BuildStatus) ? (s.status as BuildStatus) : 'not_started',
      notes: typeof s.notes === 'string' ? s.notes : '',
      source: s.source === 'rebrickable' ? 'rebrickable' : 'manual',
      rebrickableUrl: typeof s.rebrickableUrl === 'string' ? s.rebrickableUrl : undefined,
      partsStatus: s.partsStatus === 'loaded' ? 'loaded' : 'none',
      addedAt: typeof s.addedAt === 'string' ? s.addedAt : now,
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : now,
    })
  }

  const parts = isObj(c.parts) ? (c.parts as Collection['parts']) : {}
  const progress = isObj(c.progress) ? (c.progress as Collection['progress']) : {}
  const userParts = Array.isArray(c.userParts) ? (c.userParts as Collection['userParts']) : []
  for (const [setId, list] of Object.entries(parts)) {
    if (!Array.isArray(list)) throw new BackupError('The backup contains an invalid parts list.')
    const set = sets.find((s) => s.id === setId)
    if (set && list.length > 0) set.partsStatus = 'loaded'
  }
  const images = isObj(raw.images) ? (raw.images as Record<string, string>) : {}
  return { collection: { sets, parts, progress, userParts }, images }
}

export async function imagesFromBackup(images: Record<string, string>): Promise<StoredImage[]> {
  const out: StoredImage[] = []
  for (const [id, url] of Object.entries(images)) {
    if (typeof url !== 'string' || !url.startsWith('data:image/')) continue
    out.push({ id, blob: await dataUrlToBlob(url), createdAt: new Date().toISOString() })
  }
  return out
}
