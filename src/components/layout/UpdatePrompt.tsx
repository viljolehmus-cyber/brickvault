import { useEffect } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useToast } from '../ui/Toast'

/** Registers the service worker and tells the user about offline readiness / updates. */
export function UpdatePrompt() {
  const toast = useToast()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Check for a new version every hour while the app is open.
      if (registration) setInterval(() => void registration.update().catch(() => {}), 60 * 60 * 1000)
    },
  })

  useEffect(() => {
    if (offlineReady) {
      toast({ title: 'Ready to work offline', description: 'BrickVault is cached on this device.', tone: 'info' })
      setOfflineReady(false)
    }
  }, [offlineReady, setOfflineReady, toast])

  useEffect(() => {
    if (needRefresh) {
      toast({
        title: 'A new version is available',
        tone: 'info',
        duration: 0,
        action: { label: 'Reload', onClick: () => void updateServiceWorker(true) },
      })
      setNeedRefresh(false)
    }
  }, [needRefresh, setNeedRefresh, toast, updateServiceWorker])

  return null
}
