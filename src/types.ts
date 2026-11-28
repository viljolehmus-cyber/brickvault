/**
 * Core BrickVault data model.
 *
 * Important distinction used throughout the app:
 *  - SetPart  = a part an official LEGO set *requires* (from Rebrickable or entered manually).
 *  - UserPart = a loose part the user has *physically confirmed* they own, not tied to a set.
 *  - BuildProgress.found = parts the user has physically found for a specific set rebuild.
 * BrickVault never assumes the user owns a part just because a set lists it.
 */

export type BuildStatus = 'not_started' | 'in_progress' | 'completed' | 'missing_pieces'

export type SetSource = 'rebrickable' | 'manual'

/** State of a set's required-parts list. */
export type PartsStatus = 'none' | 'loading' | 'loaded' | 'error'

export interface LegoSet {
  id: string
  /** Rebrickable-style set number, e.g. "75192-1". */
  setNum: string
  name: string
  theme: string
  themeId?: number
  year?: number
  /** Official piece count. */
  numParts: number
  /** Remote image (Rebrickable CDN). */
  imageUrl?: string
  /** Locally stored photo of the set (IndexedDB image id). */
  imageId?: string
  /** Locally stored photo of the instruction booklet (IndexedDB image id). */
  bookletImageId?: string
  status: BuildStatus
  notes: string
  source: SetSource
  rebrickableUrl?: string
  partsStatus: PartsStatus
  partsError?: string
  addedAt: string
  updatedAt: string
}

/** A part required by a set. */
export interface SetPart {
  /** Unique within a set: `${partNum}|${colorId}|${isSpare ? 's' : 'r'}` */
  key: string
  partNum: string
  name: string
  colorId: number | null
  colorName: string
  /** Hex without '#'. */
  colorRgb?: string
  isTrans?: boolean
  quantity: number
  isSpare: boolean
  imageUrl?: string
  categoryId?: number
  category: string
  elementId?: string
}

export interface SetPartsList {
  setId: string
  parts: SetPart[]
  updatedAt: string
}

export interface PartProgress {
  /** Pieces physically found for this rebuild. */
  found: number
  /** Pieces confirmed missing. found + missing <= quantity. */
  missing: number
}

export interface BuildProgress {
  setId: string
  /** Keyed by SetPart.key */
  parts: Record<string, PartProgress>
  startedAt?: string
  updatedAt: string
}

/** A loose part the user has physically confirmed they own (not assigned to a set). */
export interface UserPart {
  /** `${partNum}|${colorId}` */
  key: string
  partNum: string
  name: string
  colorId: number | null
  colorName: string
  colorRgb?: string
  imageUrl?: string
  category: string
  quantity: number
  updatedAt: string
}

export interface Collection {
  sets: LegoSet[]
  /** setId -> required parts */
  parts: Record<string, SetPart[]>
  /** setId -> rebuild progress */
  progress: Record<string, BuildProgress>
  userParts: UserPart[]
}

export interface UserSettings {
  rebrickableApiKey: string
  /** Run OCR automatically as soon as a photo is chosen. */
  ocrAutoRun: boolean
  /** Run extra OCR passes (slower, better for difficult photos). */
  ocrThorough: boolean
  /** Store the booklet photo with the set when adding from the scanner. */
  saveBookletPhotos: boolean
}

export interface StoredImage {
  id: string
  blob: Blob
  createdAt: string
}

export interface BackupFile {
  app: 'BrickVault'
  schemaVersion: 1
  exportedAt: string
  collection: Collection
  /** image id -> data URL (only when exported with photos) */
  images?: Record<string, string>
}
