import { Link } from 'react-router-dom'
import { Puzzle } from 'lucide-react'
import { SetImage } from './SetImage'
import { StatusBadge } from './StatusBadge'
import { ProgressBar } from '../ui/Progress'
import { displaySetNumber } from '../../lib/setNumber'
import { formatNumber } from '../../lib/format'
import type { LegoSet } from '../../types'
import type { ProgressSummary } from '../../lib/parts'

export function SetCard({ set, progress }: { set: LegoSet; progress?: ProgressSummary }) {
  const showProgress = progress && progress.required > 0 && (progress.found > 0 || progress.missing > 0)
  return (
    <Link
      to={`/sets/${set.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl bg-surface shadow-card ring-1 ring-line transition-all duration-200 hover:-translate-y-0.5 hover:shadow-raised hover:ring-line-strong"
    >
      <div className="relative">
        <SetImage set={set} className="aspect-[4/3] w-full border-b border-line" imgClassName="p-4 transition-transform duration-300 group-hover:scale-[1.03]" />
        <StatusBadge status={set.status} className="absolute top-2.5 left-2.5 bg-white/90 backdrop-blur" />
      </div>
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="mb-1 flex items-center gap-2 text-[12px] text-muted">
          <span className="tabular rounded bg-sunken px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-2">
            {displaySetNumber(set.setNum)}
          </span>
          <span className="truncate">{set.theme}</span>
        </div>
        <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold tracking-tight text-ink">{set.name}</h3>
        <div className="mt-auto pt-3">
          {showProgress ? (
            <div className="flex items-center gap-2">
              <ProgressBar value={progress.percent} missing={(progress.missing / progress.required) * 100} />
              <span className="tabular text-[12px] font-medium text-ink-2">{progress.percent}%</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[13px] text-muted">
              <Puzzle className="size-3.5" aria-hidden />
              <span className="tabular">{formatNumber(set.numParts)} pieces</span>
              {set.year && <span className="text-subtle">· {set.year}</span>}
            </div>
          )}
        </div>
      </div>
    </Link>
  )
}
