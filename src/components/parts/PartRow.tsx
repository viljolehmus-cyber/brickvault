import type { ReactNode } from 'react'
import { Check, CircleAlert, Minus, Plus } from 'lucide-react'
import { PartImage } from './PartImage'
import { ColorSwatch } from './ColorSwatch'
import { cn } from '../../lib/cn'
import type { PartProgress, SetPart } from '../../types'

export function nextProgress(
  action: 'inc' | 'dec' | 'all' | 'missing',
  qty: number,
  p: PartProgress,
): PartProgress {
  switch (action) {
    case 'inc': {
      const found = Math.min(qty, p.found + 1)
      return { found, missing: Math.min(p.missing, qty - found) }
    }
    case 'dec':
      return { found: Math.max(0, p.found - 1), missing: p.missing }
    case 'all':
      return p.found >= qty ? { found: 0, missing: 0 } : { found: qty, missing: 0 }
    case 'missing':
      return p.missing > 0 ? { found: p.found, missing: 0 } : { found: p.found, missing: Math.max(0, qty - p.found) }
  }
}

export function PartMeta({ part }: { part: Pick<SetPart, 'partNum' | 'colorName' | 'colorRgb' | 'isTrans' | 'category'> }) {
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12px] text-muted">
      <span className="tabular font-mono text-ink-2">{part.partNum}</span>
      <span className="inline-flex items-center gap-1">
        <ColorSwatch rgb={part.colorRgb} trans={part.isTrans} className="size-3" />
        {part.colorName}
      </span>
      <span className="hidden text-subtle sm:inline">{part.category}</span>
    </div>
  )
}

/** One required part with found / missing tracking controls. */
export function PartRow({
  part,
  progress,
  onChange,
  trailing,
}: {
  part: SetPart
  progress: PartProgress
  onChange?: (next: PartProgress) => void
  trailing?: ReactNode
}) {
  const qty = part.quantity
  const complete = progress.found >= qty
  const hasMissing = progress.missing > 0
  const act = (a: Parameters<typeof nextProgress>[0]) => onChange?.(nextProgress(a, qty, progress))

  return (
    <div
      className={cn(
        'flex items-center gap-3 px-3 py-2.5 transition-colors sm:px-4',
        complete && 'bg-emerald-50/50',
        hasMissing && !complete && 'bg-amber-50/60',
      )}
    >
      <PartImage src={part.imageUrl} alt={part.name} className={cn(complete && 'opacity-60')} />
      <div className="min-w-0 flex-1">
        <p className={cn('line-clamp-2 text-[13.5px] leading-snug font-medium text-ink', complete && 'text-muted')}>
          {part.name}
          {part.isSpare && <span className="ml-1.5 rounded bg-sunken px-1 py-px text-[11px] font-medium text-muted">Spare</span>}
        </p>
        <PartMeta part={part} />
        {hasMissing && (
          <p className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-amber-800">
            <CircleAlert className="size-3" /> {progress.missing} missing
          </p>
        )}
      </div>
      {onChange ? (
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="flex items-center rounded-[10px] bg-sunken p-0.5">
            <button
              type="button"
              aria-label={`One fewer ${part.name} found`}
              onClick={() => act('dec')}
              disabled={progress.found === 0}
              className="flex size-8 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface disabled:opacity-30"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="tabular min-w-[3.25rem] text-center text-[13px] font-semibold text-ink" aria-label="Found of required">
              {progress.found}
              <span className="font-normal text-muted">/{qty}</span>
            </span>
            <button
              type="button"
              aria-label={`One more ${part.name} found`}
              onClick={() => act('inc')}
              disabled={complete}
              className="flex size-8 items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-surface disabled:opacity-30"
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          <button
            type="button"
            aria-label={complete ? `Unmark ${part.name} as found` : `Mark all ${part.name} found`}
            aria-pressed={complete}
            onClick={() => act('all')}
            title={complete ? 'Unmark as found' : 'All found'}
            className={cn(
              'flex size-9 items-center justify-center rounded-[10px] ring-1 transition-all ring-inset',
              complete ? 'bg-brick-green text-white ring-brick-green' : 'bg-surface text-ink-2 ring-line-strong hover:ring-brick-green hover:text-brick-green',
            )}
          >
            <Check className="size-4" strokeWidth={2.5} />
          </button>
          <button
            type="button"
            aria-label={hasMissing ? `Clear missing for ${part.name}` : `Mark ${part.name} missing`}
            aria-pressed={hasMissing}
            onClick={() => act('missing')}
            disabled={!hasMissing && complete}
            title={hasMissing ? 'Clear missing' : 'Mark remaining as missing'}
            className={cn(
              'flex size-9 items-center justify-center rounded-[10px] ring-1 transition-all ring-inset disabled:opacity-30',
              hasMissing ? 'bg-brick-yellow text-ink ring-brick-yellow' : 'bg-surface text-ink-2 ring-line-strong hover:ring-amber-400 hover:text-amber-700',
            )}
          >
            <CircleAlert className="size-4" />
          </button>
        </div>
      ) : (
        <div className="shrink-0 text-right">
          <p className="tabular text-[14px] font-semibold text-ink">×{qty}</p>
          {(progress.found > 0 || progress.missing > 0) && (
            <p className="tabular text-[11px] text-muted">
              {progress.found} found{progress.missing ? ` · ${progress.missing} missing` : ''}
            </p>
          )}
        </div>
      )}
      {trailing}
    </div>
  )
}
