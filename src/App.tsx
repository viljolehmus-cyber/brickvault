import { HashRouter, Route, Routes } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { CollectionProvider, useCollection } from './store/CollectionContext'
import { ToastProvider } from './components/ui/Toast'
import { ConfirmProvider } from './components/ui/ConfirmDialog'
import { AppLayout } from './components/layout/AppLayout'
import { PageLoader } from './components/ui/Spinner'
import { EmptyState } from './components/ui/EmptyState'
import { Button } from './components/ui/Button'
import { Dashboard } from './pages/Dashboard'
import { CollectionPage } from './pages/Collection'
import { SetDetail } from './pages/SetDetail'
import { Scanner } from './pages/Scanner'
import { BuildStudioIndex } from './pages/BuildStudioIndex'
import { BuildStudio } from './pages/BuildStudio'
import { PartsInventory } from './pages/PartsInventory'
import { SettingsPage } from './pages/Settings'
import { NotFound } from './pages/NotFound'

function Gate({ children }: { children: React.ReactNode }) {
  const { loading, error } = useCollection()
  if (loading) return <PageLoader />
  if (error)
    return (
      <EmptyState
        icon={<AlertTriangle />}
        title="Storage unavailable"
        description={error}
        actions={<Button onClick={() => window.location.reload()}>Try again</Button>}
      />
    )
  return <>{children}</>
}

/**
 * HashRouter keeps every route working on GitHub Pages (which has no SPA
 * rewrites) regardless of the repository sub-path.
 */
export function App() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <CollectionProvider>
          <HashRouter>
            <Routes>
              <Route element={<AppLayout />}>
                <Route index element={<Gate><Dashboard /></Gate>} />
                <Route path="collection" element={<Gate><CollectionPage /></Gate>} />
                <Route path="sets/:id" element={<Gate><SetDetail /></Gate>} />
                <Route path="scanner" element={<Gate><Scanner /></Gate>} />
                <Route path="build" element={<Gate><BuildStudioIndex /></Gate>} />
                <Route path="build/:id" element={<Gate><BuildStudio /></Gate>} />
                <Route path="parts" element={<Gate><PartsInventory /></Gate>} />
                <Route path="settings" element={<Gate><SettingsPage /></Gate>} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </HashRouter>
        </CollectionProvider>
      </ConfirmProvider>
    </ToastProvider>
  )
}
