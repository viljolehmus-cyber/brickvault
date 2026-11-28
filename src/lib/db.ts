import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { BuildProgress, Collection, LegoSet, SetPartsList, StoredImage, UserPart } from '../types'

/**
 * IndexedDB persistence. Collection data and photos live here because they can
 * grow far beyond what LocalStorage handles well. Lightweight settings live in
 * LocalStorage (see settings.ts).
 */
interface BrickVaultDB extends DBSchema {
  sets: { key: string; value: LegoSet }
  parts: { key: string; value: SetPartsList }
  progress: { key: string; value: BuildProgress }
  userParts: { key: string; value: UserPart }
  images: { key: string; value: StoredImage }
}

const DB_NAME = 'brickvault'
const DB_VERSION = 1

let dbPromise: Promise<IDBPDatabase<BrickVaultDB>> | null = null

function db() {
  if (!dbPromise) {
    dbPromise = openDB<BrickVaultDB>(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('sets')) database.createObjectStore('sets', { keyPath: 'id' })
        if (!database.objectStoreNames.contains('parts')) database.createObjectStore('parts', { keyPath: 'setId' })
        if (!database.objectStoreNames.contains('progress')) database.createObjectStore('progress', { keyPath: 'setId' })
        if (!database.objectStoreNames.contains('userParts')) database.createObjectStore('userParts', { keyPath: 'key' })
        if (!database.objectStoreNames.contains('images')) database.createObjectStore('images', { keyPath: 'id' })
      },
    })
    dbPromise.catch(() => {
      dbPromise = null
    })
  }
  return dbPromise
}

export async function loadCollection(): Promise<Collection> {
  const d = await db()
  const [sets, parts, progress, userParts] = await Promise.all([
    d.getAll('sets'),
    d.getAll('parts'),
    d.getAll('progress'),
    d.getAll('userParts'),
  ])
  return {
    sets,
    parts: Object.fromEntries(parts.map((p) => [p.setId, p.parts])),
    progress: Object.fromEntries(progress.map((p) => [p.setId, p])),
    userParts,
  }
}

export async function putSet(set: LegoSet) {
  await (await db()).put('sets', set)
}

export async function putParts(list: SetPartsList) {
  await (await db()).put('parts', list)
}

export async function putProgress(progress: BuildProgress) {
  await (await db()).put('progress', progress)
}

export async function deleteProgress(setId: string) {
  await (await db()).delete('progress', setId)
}

export async function putUserPart(part: UserPart) {
  await (await db()).put('userParts', part)
}

export async function deleteUserPart(key: string) {
  await (await db()).delete('userParts', key)
}

/** Deletes a set together with its parts list, progress and photos. */
export async function deleteSetCascade(set: LegoSet) {
  const d = await db()
  const tx = d.transaction(['sets', 'parts', 'progress', 'images'], 'readwrite')
  await Promise.all([
    tx.objectStore('sets').delete(set.id),
    tx.objectStore('parts').delete(set.id),
    tx.objectStore('progress').delete(set.id),
    set.imageId ? tx.objectStore('images').delete(set.imageId) : Promise.resolve(),
    set.bookletImageId ? tx.objectStore('images').delete(set.bookletImageId) : Promise.resolve(),
    tx.done,
  ])
}

export async function putImage(id: string, blob: Blob) {
  await (await db()).put('images', { id, blob, createdAt: new Date().toISOString() })
}

export async function getImage(id: string): Promise<Blob | undefined> {
  return (await (await db()).get('images', id))?.blob
}

export async function deleteImage(id: string) {
  await (await db()).delete('images', id)
}

export async function getAllImages(): Promise<StoredImage[]> {
  return (await db()).getAll('images')
}

/** Replaces the whole database content (used by backup restore and "clear all"). */
export async function replaceAll(collection: Collection, images: StoredImage[] | null) {
  const d = await db()
  const stores = ['sets', 'parts', 'progress', 'userParts', 'images'] as const
  const tx = d.transaction(stores, 'readwrite')
  const ops: Promise<unknown>[] = []
  for (const s of stores) {
    if (s === 'images' && images === null) continue
    ops.push(tx.objectStore(s).clear())
  }
  const now = new Date().toISOString()
  for (const set of collection.sets) ops.push(tx.objectStore('sets').put(set))
  for (const [setId, parts] of Object.entries(collection.parts)) {
    ops.push(tx.objectStore('parts').put({ setId, parts, updatedAt: now }))
  }
  for (const p of Object.values(collection.progress)) ops.push(tx.objectStore('progress').put(p))
  for (const u of collection.userParts) ops.push(tx.objectStore('userParts').put(u))
  if (images) for (const img of images) ops.push(tx.objectStore('images').put(img))
  ops.push(tx.done)
  await Promise.all(ops)
}

/** Writes on top of the existing data without clearing (used by backup merge). */
export async function mergeAll(collection: Collection, images: StoredImage[]) {
  const d = await db()
  const tx = d.transaction(['sets', 'parts', 'progress', 'userParts', 'images'], 'readwrite')
  const now = new Date().toISOString()
  const ops: Promise<unknown>[] = []
  for (const set of collection.sets) ops.push(tx.objectStore('sets').put(set))
  for (const [setId, parts] of Object.entries(collection.parts)) {
    ops.push(tx.objectStore('parts').put({ setId, parts, updatedAt: now }))
  }
  for (const p of Object.values(collection.progress)) ops.push(tx.objectStore('progress').put(p))
  for (const u of collection.userParts) ops.push(tx.objectStore('userParts').put(u))
  for (const img of images) ops.push(tx.objectStore('images').put(img))
  ops.push(tx.done)
  await Promise.all(ops)
}
