import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Download,
  Hammer,
  LayoutGrid,
  LibraryBig,
  ScanLine,
  Settings as SettingsIcon,
  Shapes,
  WifiOff,
} from 'lucide-react'
import { Logo, LogoMark } from './Logo'
import { cn } from '../../lib/cn'
import { useOnlineStatus } from '../../hooks/useOnlineStatus'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { useCollection } from '../../store/CollectionContext'
import { UpdatePrompt } from './UpdatePrompt'

const NAV = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutGrid, end: true },
  { to: '/collection', label: 'My Collection', short: 'Collection', icon: LibraryBig },
  { to: '/scanner', label: 'Manual Scanner', short: 'Scan', icon: ScanLine },
  { to: '/build', label: 'Build Studio', short: 'Build', icon: Hammer },
  { to: '/parts', label: 'Parts Inventory', short: 'Parts', icon: Shapes },
  { to: '/settings', label: 'Settings', short: 'Settings', icon: SettingsIcon },
] as const

function isActive(pathname: string, to: string, end?: boolean) {
  if (end) return pathname === to
  if (to === '/collection') return pathname.startsWith('/collection') || pathname.startsWith('/sets')
  return pathname.startsWith(to)
}

function Sidebar() {
  const { collection } = useCollection()
  const { canInstall, isInstalled, promptInstall } = useInstallPrompt()
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-surface/70 backdrop-blur-xl lg:flex">
      <div className="flex h-16 items-center px-5">
        <NavLink to="/" aria-label="BrickVault home">
          <Logo />
        </NavLink>
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-2" aria-label="Main">
        {NAV.map(({ to, label, icon: Icon, ...rest }) => (
          <NavLink
            key={to}
            to={to}
            end={'end' in rest}
            className={({ isActive: a }) =>
              cn(
                'group flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium transition-colors',
                a ? 'bg-ink text-white' : 'text-ink-2 hover:bg-sunken hover:text-ink',
              )
            }
          >
            {({ isActive: a }) => (
              <>
                <Icon className={cn('size-[18px]', a ? 'text-white' : 'text-muted group-hover:text-ink')} />
                <span className="flex-1">{label}</span>
                {to === '/collection' && collection.sets.length > 0 && (
                  <span className={cn('tabular text-[12px]', a ? 'text-white/70' : 'text-subtle')}>
                    {collection.sets.length}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-3 p-4">
        {canInstall && !isInstalled && (
          <button
            type="button"
            onClick={() => void promptInstall()}
            className="flex w-full items-center gap-3 rounded-xl bg-sunken p-3 text-left transition-colors hover:bg-line"
          >
            <span className="flex size-9 items-center justify-center rounded-lg bg-surface ring-1 ring-line">
              <Download className="size-4 text-ink" />
            </span>
            <span>
              <span className="block text-[13px] font-semibold text-ink">Install BrickVault</span>
              <span className="block text-[12px] text-muted">Use it like a native app</span>
            </span>
          </button>
        )}
        <p className="px-1 text-[11px] leading-relaxed text-subtle">
          LEGO® is a trademark of the LEGO Group, which does not sponsor or endorse this app.
        </p>
      </div>
    </aside>
  )
}

function MobileTopBar() {
  const { pathname } = useLocation()
  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-line/70 bg-canvas/85 backdrop-blur-xl lg:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <NavLink to="/" aria-label="BrickVault home" className="flex items-center gap-2">
          <LogoMark className="size-7" />
          <span className="text-[16px] font-semibold tracking-[-0.02em]">
            Brick<span className="text-brick-red">Vault</span>
          </span>
        </NavLink>
        <NavLink
          to="/settings"
          aria-label="Settings"
          className={cn(
            'flex size-10 items-center justify-center rounded-full transition-colors',
            pathname.startsWith('/settings') ? 'bg-ink text-white' : 'text-ink-2 hover:bg-sunken',
          )}
        >
          <SettingsIcon className="size-5" />
        </NavLink>
      </div>
    </header>
  )
}

function MobileTabBar() {
  const { pathname } = useLocation()
  const items = NAV.filter((n) => n.to !== '/settings')
  return (
    <nav
      aria-label="Main"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/90 backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-5">
        {items.map(({ to, short, icon: Icon, ...rest }) => {
          const active = isActive(pathname, to, 'end' in rest)
          if (to === '/scanner') {
            return (
              <NavLink key={to} to={to} className="flex flex-col items-center justify-center" aria-label="Manual Scanner">
                <span
                  className={cn(
                    'flex size-11 items-center justify-center rounded-2xl shadow-raised transition-transform active:scale-95',
                    active ? 'bg-ink text-white' : 'bg-brick-red text-white',
                  )}
                >
                  <Icon className="size-[22px]" />
                </span>
              </NavLink>
            )
          }
          return (
            <NavLink
              key={to}
              to={to}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors',
                active ? 'text-ink' : 'text-subtle',
              )}
            >
              <Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
              {short}
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}

function OfflineBanner() {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <div role="status" className="border-b border-amber-200 bg-amber-50 text-amber-900">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 text-[13px] sm:px-6 lg:px-10">
        <WifiOff className="size-4 shrink-0" />
        <span>
          You're offline. Your collection works as normal; Rebrickable lookups and the first-time OCR download need
          internet.
        </span>
      </div>
    </div>
  )
}

export function AppLayout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [pathname])

  return (
    <div className="min-h-dvh">
      <Sidebar />
      <div className="lg:pl-64">
        <MobileTopBar />
        <OfflineBanner />
        <main className="mx-auto max-w-6xl px-4 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] sm:px-6 sm:pt-8 lg:px-10 lg:pt-10 lg:pb-16">
          <Outlet />
        </main>
      </div>
      <MobileTabBar />
      <UpdatePrompt />
    </div>
  )
}
