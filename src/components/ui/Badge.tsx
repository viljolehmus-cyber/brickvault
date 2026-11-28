import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-medium ring-1 ring-inset',
        className ?? 'bg-sunken text-ink-2 ring-line',
      )}
    >
      {children}
    </span>
  )
}
