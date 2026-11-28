import { useEffect, useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// The event can fire before React mounts, so capture it at module load.
let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    emit()
  })
}

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function isIos() {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

interface InstallState {
  canInstall: boolean
  isInstalled: boolean
}

let snapshot: InstallState = { canInstall: false, isInstalled: false }
function getSnapshot(): InstallState {
  const next = { canInstall: deferred !== null, isInstalled: installed || isStandalone() }
  if (next.canInstall !== snapshot.canInstall || next.isInstalled !== snapshot.isInstalled) snapshot = next
  return snapshot
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useInstallPrompt() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    const mq = window.matchMedia?.('(display-mode: standalone)')
    mq?.addEventListener?.('change', emit)
    return () => mq?.removeEventListener?.('change', emit)
  }, [])

  const promptInstall = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferred) return 'unavailable'
    const evt = deferred
    await evt.prompt()
    const { outcome } = await evt.userChoice
    deferred = null
    emit()
    return outcome
  }

  return { ...state, promptInstall, isIos: isIos() }
}
