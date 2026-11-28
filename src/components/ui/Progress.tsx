import { cn } from '../../lib/cn'

export function ProgressBar({
  value,
  className,
  tone = 'green',
  missing = 0,
  label,
}: {
  /** 0–100 */
  value: number
  /** 0–100 shown in amber after the found portion */
  missing?: number
  className?: string
  tone?: 'green' | 'blue' | 'ink'
  label?: string
}) {
  const v = Math.max(0, Math.min(100, value))
  const m = Math.max(0, Math.min(100 - v, missing))
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v)}
      aria-label={label ?? 'Progress'}
      className={cn('flex h-1.5 w-full overflow-hidden rounded-full bg-sunken', className)}
    >
      <div
        className={cn(
          'h-full transition-[width] duration-500 ease-out',
          tone === 'green' && 'bg-brick-green',
          tone === 'blue' && 'bg-brick-blue',
          tone === 'ink' && 'bg-ink',
        )}
        style={{ width: `${v}%` }}
      />
      {m > 0 && <div className="h-full bg-brick-yellow transition-[width] duration-500" style={{ width: `${m}%` }} />}
    </div>
  )
}

export function ProgressRing({ value, size = 64, stroke = 6 }: { value: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-sunken)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={v >= 100 ? 'var(--color-brick-green)' : 'var(--color-ink)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (v / 100) * c}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className="tabular absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-ink">
        {Math.round(v)}%
      </span>
    </div>
  )
}
