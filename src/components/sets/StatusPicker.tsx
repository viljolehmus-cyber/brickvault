import { STATUS_META, STATUS_ORDER } from '../../lib/status'
import { cn } from '../../lib/cn'
import type { BuildStatus } from '../../types'

export function StatusPicker({
  value,
  onChange,
  className,
}: {
  value: BuildStatus
  onChange: (s: BuildStatus) => void
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label="Build status" className={cn('grid grid-cols-2 gap-2 sm:grid-cols-4', className)}>
      {STATUS_ORDER.map((s) => {
        const active = s === value
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(s)}
            className={cn(
              'flex items-center gap-2 rounded-[10px] px-3 py-2.5 text-left text-[13px] font-medium transition-all duration-150',
              active ? 'bg-ink text-white shadow-card' : 'bg-surface text-ink-2 ring-1 ring-line ring-inset hover:ring-line-strong',
            )}
          >
            <span className={cn('size-2 shrink-0 rounded-full', STATUS_META[s].dot, active && 'ring-2 ring-white/30')} />
            {STATUS_META[s].label}
          </button>
        )
      })}
    </div>
  )
}
