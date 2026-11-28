import { cn } from '../../lib/cn'

/** BrickVault mark: a 2×2 brick seen from above. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--color-brick-red)" />
      {[
        [11, 11],
        [21, 11],
        [11, 21],
        [21, 21],
      ].map(([cx, cy]) => (
        <g key={`${cx}-${cy}`}>
          <circle cx={cx} cy={cy + 0.8} r="4.2" fill="#000" opacity="0.18" />
          <circle cx={cx} cy={cy} r="4.2" fill="#fff" />
          <circle cx={cx} cy={cy} r="2.6" fill="none" stroke="var(--color-brick-red)" strokeOpacity="0.18" strokeWidth="1" />
        </g>
      ))}
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink">
        Brick<span className="text-brick-red">Vault</span>
      </span>
    </span>
  )
}
