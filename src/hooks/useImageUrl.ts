import { useEffect, useState } from 'react'
import { getImage } from '../lib/db'

/** Object URLs for images stored in IndexedDB, shared between components. */
const cache = new Map<string, Promise<string | null>>()

function load(id: string) {
  let p = cache.get(id)
  if (!p) {
    p = getImage(id)
      .then((blob) => (blob ? URL.createObjectURL(blob) : null))
      .catch(() => null)
    cache.set(id, p)
  }
  return p
}

export function invalidateImage(id: string) {
  const p = cache.get(id)
  cache.delete(id)
  void p?.then((url) => url && URL.revokeObjectURL(url))
}

export function useImageUrl(id: string | undefined | null): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    if (!id) {
      setUrl(null)
      return
    }
    void load(id).then((u) => active && setUrl(u))
    return () => {
      active = false
    }
  }, [id])
  return url
}
