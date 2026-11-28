import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { cn } from '../../lib/cn'

type Tone = 'success' | 'error' | 'info'

interface ToastItem {
  id: number
  title: string
  description?: string
  tone: Tone
  action?: { label: string; onClick: () => void }
  duration: number
}

interface ToastApi {
  toast: (t: { title: string; description?: string; tone?: Tone; action?: ToastItem['action']; duration?: number }) => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const idRef = useRef(0)

  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), [])

  const toast = useCallback<ToastApi['toast']>(
    ({ title, description, tone = 'success', action, duration }) => {
      const id = ++idRef.current
      const d = duration ?? (action ? 8000 : tone === 'error' ? 6000 : 3500)
      setItems((xs) => [...xs.slice(-3), { id, title, description, tone, action, duration: d }])
      if (d > 0) setTimeout(() => dismiss(id), d)
    },
    [dismiss],
  )

  const api = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6"
      >
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className="animate-rise pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-ink px-4 py-3 text-white shadow-overlay"
          >
            <span className="mt-0.5 shrink-0">
              {t.tone === 'success' && <CheckCircle2 className="size-[18px] text-emerald-400" />}
              {t.tone === 'error' && <AlertTriangle className="size-[18px] text-brick-yellow" />}
              {t.tone === 'info' && <Info className="size-[18px] text-sky-300" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[13px] text-white/70">{t.description}</p>}
            </div>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.onClick()
                  dismiss(t.id)
                }}
                className={cn('shrink-0 rounded-md px-2 py-1 text-[13px] font-semibold text-brick-yellow hover:bg-white/10')}
              >
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismiss(t.id)}
              className="-mr-1 shrink-0 rounded-md p-0.5 text-white/50 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx.toast
}
