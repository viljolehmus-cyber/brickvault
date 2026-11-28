import { useSyncExternalStore } from 'react'
import type { UserSettings } from '../types'

/**
 * Lightweight settings stored in LocalStorage.
 *
 * NOTE: LocalStorage is NOT a secure secret vault. Anything stored here (including
 * the optional Rebrickable API key) can be read by scripts running on this origin
 * and by anyone with access to this browser profile.
 */
const KEY = 'brickvault:settings'

export const DEFAULT_SETTINGS: UserSettings = {
  rebrickableApiKey: '',
  ocrAutoRun: true,
  ocrThorough: false,
  saveBookletPhotos: true,
}

const listeners = new Set<() => void>()
let cache: UserSettings | null = null

function read(): UserSettings {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    cache = raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<UserSettings>) } : { ...DEFAULT_SETTINGS }
  } catch {
    cache = { ...DEFAULT_SETTINGS }
  }
  return cache
}

export function getSettings(): UserSettings {
  return read()
}

export function updateSettings(patch: Partial<UserSettings>) {
  cache = { ...read(), ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    // Storage may be unavailable (private mode / quota). Settings still apply for this session.
  }
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null
      listener()
    }
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useSettings(): UserSettings {
  return useSyncExternalStore(subscribe, read, read)
}

/** Small JSON cache helper for API metadata (themes, part categories). */
export function readCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`brickvault:cache:${key}`)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function writeCache<T>(key: string, value: T) {
  try {
    localStorage.setItem(`brickvault:cache:${key}`, JSON.stringify(value))
  } catch {
    /* ignore quota errors */
  }
}
