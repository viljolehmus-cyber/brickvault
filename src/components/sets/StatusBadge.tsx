import { STATUS_META } from '../../lib/status'
import { cn } from '../../lib/cn'
import type { BuildStatus } from '../../types'

export function StatusBadge({ status, className }: { status: BuildStatus; className?: string }) {
  const m = STATUS_META[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap ring-1 ring-inset',
        m.badge,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', m.dot)} aria-hidden />
      {m.label}
    </span>
  )
}

export function StatusDot({ status }: { status: BuildStatus }) {
  return <span className={cn('inline-block size-2 rounded-full', STATUS_META[status].dot)} aria-hidden />
}
