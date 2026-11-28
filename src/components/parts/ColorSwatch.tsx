import { cn } from '../../lib/cn'

export function ColorSwatch({ rgb, trans, className, title }: { rgb?: string; trans?: boolean; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn('inline-block size-3.5 shrink-0 rounded-[4px] ring-1 ring-black/15 ring-inset', trans && 'opacity-70', className)}
      style={{
        background: rgb
          ? trans
            ? `linear-gradient(135deg, #${rgb} 50%, color-mix(in srgb, #${rgb} 55%, white) 50%)`
            : `#${rgb}`
          : 'repeating-linear-gradient(45deg,#ddd 0 3px,#fff 3px 6px)',
      }}
      aria-hidden
    />
  )
}
