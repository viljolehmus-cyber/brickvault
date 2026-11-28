import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as db from '../lib/db'
import { createId } from '../lib/id'
import { getSetParts, describeError } from '../lib/rebrickable'
import { getSettings } from '../lib/settings'
import { invalidateImage } from '../hooks/useImageUrl'
import type { BuildProgress, Collection, LegoSet, PartProgress, SetPart, StoredImage, UserPart } from '../types'

export type NewSetInput = Omit<LegoSet, 'id' | 'addedAt' | 'updatedAt' | 'partsStatus' | 'imageId' | 'bookletImageId'> & {
  partsStatus?: LegoSet['partsStatus']
}

interface CollectionContextValue {
  loading: boolean
  error: string | null
  collection: Collection
  getSet: (id: string) => LegoSet | undefined
  addSet: (input: NewSetInput, files?: { image?: Blob | null; booklet?: Blob | null }) => Promise<LegoSet>
  updateSet: (id: string, patch: Partial<LegoSet>) => Promise<void>
  /** Saves (or removes, with null) the set photo or booklet photo. */
  setSetImage: (id: string, kind: 'image' | 'booklet', blob: Blob | null) => Promise<void>
  deleteSet: (id: string) => Promise<void>
  loadPartsFromRebrickable: (id: string) => Promise<void>
  setParts: (id: string, parts: SetPart[]) => Promise<void>
  updatePartProgress: (setId: string, key: string, next: PartProgress) => void
  setAllProgress: (setId: string, mode: 'found' | 'reset') => Promise<void>
  upsertUserPart: (part: UserPart) => Promise<void>
  removeUserPart: (key: string) => Promise<void>
  replaceCollection: (c: Collection, images: StoredImage[] | null) => Promise<void>
  mergeCollection: (c: Collection, images: StoredImage[]) => Promise<void>
}

const EMPTY: Collection = { sets: [], parts: {}, progress: {}, userParts: [] }

const CollectionContext = createContext<CollectionContextValue | null>(null)

export function CollectionProvider({ children }: { children: ReactNode }) {
  const [collection, setCollection] = useState<Collection>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef(collection)
  ref.current = collection

  const reload = useCallback(async () => {
    try {
      const c = await db.loadCollection()
      // A parts download interrupted by closing the app should not stay "loading".
      c.sets = c.sets.map((s) => (s.partsStatus === 'loading' ? { ...s, partsStatus: 'none' } : s))
      setCollection(c)
      setError(null)
    } catch (e) {
      console.error(e)
      setError(
        'BrickVault could not open its local database. Private browsing modes or blocked site storage can cause this.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const commit = useCallback((updater: (c: Collection) => Collection) => {
    const next = updater(ref.current)
    ref.current = next
    setCollection(next)
    return next
  }, [])

  const getSet = useCallback((id: string) => ref.current.sets.find((s) => s.id === id), [])

  const updateSet = useCallback(
    async (id: string, patch: Partial<LegoSet>) => {
      let updated: LegoSet | undefined
      commit((c) => ({
        ...c,
        sets: c.sets.map((s) => {
          if (s.id !== id) return s
          updated = { ...s, ...patch, id: s.id, updatedAt: new Date().toISOString() }
          return updated
        }),
      }))
      if (updated) await db.putSet(updated)
    },
    [commit],
  )

  const setParts = useCallback(
    async (id: string, parts: SetPart[]) => {
      commit((c) => ({
        ...c,
        parts: { ...c.parts, [id]: parts },
        sets: c.sets.map((s) => (s.id === id ? { ...s, partsStatus: 'loaded', partsError: undefined } : s)),
      }))
      const set = ref.current.sets.find((s) => s.id === id)
      await db.putParts({ setId: id, parts, updatedAt: new Date().toISOString() })
      if (set) await db.putSet(set)
    },
    [commit],
  )

  const loadPartsFromRebrickable = useCallback(
    async (id: string) => {
      const set = ref.current.sets.find((s) => s.id === id)
      if (!set) return
      await updateSet(id, { partsStatus: 'loading', partsError: undefined })
      try {
        const parts = await getSetParts(getSettings().rebrickableApiKey, set.setNum)
        await setParts(id, parts)
      } catch (err) {
        await updateSet(id, {
          partsStatus: ref.current.parts[id]?.length ? 'loaded' : 'error',
          partsError: describeError(err),
        })
        throw err
      }
    },
    [setParts, updateSet],
  )

  const addSet = useCallback(
    async (input: NewSetInput, files?: { image?: Blob | null; booklet?: Blob | null }) => {
      const now = new Date().toISOString()
      const set: LegoSet = {
        ...input,
        id: createId('set'),
        partsStatus: input.partsStatus ?? 'none',
        addedAt: now,
        updatedAt: now,
      }
      if (files?.image) {
        set.imageId = createId('img')
        await db.putImage(set.imageId, files.image)
      }
      if (files?.booklet) {
        set.bookletImageId = createId('img')
        await db.putImage(set.bookletImageId, files.booklet)
      }
      await db.putSet(set)
      commit((c) => ({ ...c, sets: [...c.sets, set] }))
      return set
    },
    [commit],
  )

  const setSetImage = useCallback(
    async (id: string, kind: 'image' | 'booklet', blob: Blob | null) => {
      const set = ref.current.sets.find((s) => s.id === id)
      if (!set) return
      const field = kind === 'image' ? 'imageId' : 'bookletImageId'
      const oldId = set[field]
      let newId: string | undefined
      if (blob) {
        newId = createId('img')
        await db.putImage(newId, blob)
      }
      await updateSet(id, { [field]: newId })
      if (oldId) {
        await db.deleteImage(oldId)
        invalidateImage(oldId)
      }
    },
    [updateSet],
  )

  const deleteSet = useCallback(
    async (id: string) => {
      const set = ref.current.sets.find((s) => s.id === id)
      if (!set) return
      await db.deleteSetCascade(set)
      if (set.imageId) invalidateImage(set.imageId)
      if (set.bookletImageId) invalidateImage(set.bookletImageId)
      commit((c) => {
        const parts = { ...c.parts }
        const progress = { ...c.progress }
        delete parts[id]
        delete progress[id]
        return { ...c, sets: c.sets.filter((s) => s.id !== id), parts, progress }
      })
    },
    [commit],
  )

  // Progress writes are debounced per set so rapid tapping stays smooth.
  const pendingWrites = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const flushProgress = useCallback((setId: string) => {
    const p = ref.current.progress[setId]
    if (p) void db.putProgress(p)
  }, [])
  const scheduleProgressWrite = useCallback(
    (setId: string) => {
      const timers = pendingWrites.current
      const t = timers.get(setId)
      if (t) clearTimeout(t)
      timers.set(
        setId,
        setTimeout(() => {
          timers.delete(setId)
          flushProgress(setId)
        }, 250),
      )
    },
    [flushProgress],
  )
  useEffect(() => {
    const flushAll = () => {
      for (const [setId, t] of pendingWrites.current) {
        clearTimeout(t)
        flushProgress(setId)
      }
      pendingWrites.current.clear()
    }
    const onHide = () => document.visibilityState === 'hidden' && flushAll()
    window.addEventListener('pagehide', flushAll)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flushAll)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [flushProgress])

  const updatePartProgress = useCallback(
    (setId: string, key: string, next: PartProgress) => {
      const now = new Date().toISOString()
      let autoStart: LegoSet | undefined
      commit((c) => {
        const prev: BuildProgress = c.progress[setId] ?? { setId, parts: {}, updatedAt: now }
        const progress: BuildProgress = {
          ...prev,
          startedAt: prev.startedAt ?? now,
          parts: { ...prev.parts, [key]: next },
          updatedAt: now,
        }
        const sets = c.sets.map((s) => {
          // Starting to mark parts means the rebuild is in progress.
          if (s.id === setId && s.status === 'not_started' && (next.found > 0 || next.missing > 0)) {
            autoStart = { ...s, status: 'in_progress', updatedAt: now }
            return autoStart
          }
          return s
        })
        return { ...c, sets, progress: { ...c.progress, [setId]: progress } }
      })
      scheduleProgressWrite(setId)
      if (autoStart) void db.putSet(autoStart)
    },
    [commit, scheduleProgressWrite],
  )

  const setAllProgress = useCallback(
    async (setId: string, mode: 'found' | 'reset') => {
      const parts = ref.current.parts[setId] ?? []
      const now = new Date().toISOString()
      const progress: BuildProgress = {
        setId,
        startedAt: ref.current.progress[setId]?.startedAt ?? now,
        updatedAt: now,
        parts:
          mode === 'found'
            ? Object.fromEntries(parts.map((p) => [p.key, { found: p.quantity, missing: 0 }]))
            : {},
      }
      commit((c) => ({ ...c, progress: { ...c.progress, [setId]: progress } }))
      await db.putProgress(progress)
    },
    [commit],
  )

  const upsertUserPart = useCallback(
    async (part: UserPart) => {
      if (part.quantity <= 0) {
        commit((c) => ({ ...c, userParts: c.userParts.filter((u) => u.key !== part.key) }))
        await db.deleteUserPart(part.key)
        return
      }
      commit((c) => {
        const exists = c.userParts.some((u) => u.key === part.key)
        return {
          ...c,
          userParts: exists ? c.userParts.map((u) => (u.key === part.key ? part : u)) : [...c.userParts, part],
        }
      })
      await db.putUserPart(part)
    },
    [commit],
  )

  const removeUserPart = useCallback(
    async (key: string) => {
      commit((c) => ({ ...c, userParts: c.userParts.filter((u) => u.key !== key) }))
      await db.deleteUserPart(key)
    },
    [commit],
  )

  const replaceCollection = useCallback(
    async (c: Collection, images: StoredImage[] | null) => {
      await db.replaceAll(c, images)
      await reload()
    },
    [reload],
  )

  const mergeCollection = useCallback(
    async (c: Collection, images: StoredImage[]) => {
      await db.mergeAll(c, images)
      await reload()
    },
    [reload],
  )

  const value = useMemo<CollectionContextValue>(
    () => ({
      loading,
      error,
      collection,
      getSet,
      addSet,
      updateSet,
      setSetImage,
      deleteSet,
      loadPartsFromRebrickable,
      setParts,
      updatePartProgress,
      setAllProgress,
      upsertUserPart,
      removeUserPart,
      replaceCollection,
      mergeCollection,
    }),
    [
      loading,
      error,
      collection,
      getSet,
      addSet,
      updateSet,
      setSetImage,
      deleteSet,
      loadPartsFromRebrickable,
      setParts,
      updatePartProgress,
      setAllProgress,
      upsertUserPart,
      removeUserPart,
      replaceCollection,
      mergeCollection,
    ],
  )

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>
}

export function useCollection() {
  const ctx = useContext(CollectionContext)
  if (!ctx) throw new Error('useCollection must be used inside CollectionProvider')
  return ctx
}

export function useSetById(id: string | undefined) {
  const { collection } = useCollection()
  return useMemo(() => collection.sets.find((s) => s.id === id), [collection.sets, id])
}
