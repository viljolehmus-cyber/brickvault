import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Hammer, Info, ScanLine } from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { LinkButton } from '../components/ui/Button'
import { ProgressBar } from '../components/ui/Progress'
import { SetImage } from '../components/sets/SetImage'
import { StatusBadge } from '../components/sets/StatusBadge'
import { useCollection } from '../store/CollectionContext'
import { summarizeProgress } from '../lib/parts'
import { displaySetNumber } from '../lib/setNumber'
import { formatNumber, relativeTime } from '../lib/format'
import type { LegoSet } from '../types'

const ORDER: Record<LegoSet['status'], number> = { in_progress: 0, missing_pieces: 1, not_started: 2, completed: 3 }

export function BuildStudioIndex() {
  const { collection } = useCollection()

  const rows = useMemo(
    () =>
      collection.sets
        .map((set) => ({
          set,
          summary: summarizeProgress(collection.parts[set.id], collection.progress[set.id]),
          touched: collection.progress[set.id]?.updatedAt,
        }))
        .sort(
          (a, b) =>
            ORDER[a.set.status] - ORDER[b.set.status] ||
            (b.touched ?? '').localeCompare(a.touched ?? '') ||
            a.set.name.localeCompare(b.set.name),
        ),
    [collection],
  )

  return (
    <div>
      <PageHeader
        title="Build Studio"
        subtitle="Rebuild old sets from your mixed bricks. Pick a set, then tick off each part as you find it."
      />

      <div className="mb-5 flex gap-3 rounded-xl bg-surface p-4 text-[13.5px] text-ink-2 ring-1 ring-line">
        <Info className="mt-0.5 size-4 shrink-0 text-brick-blue" />
        <p>
          Part tracking is manual: sort through your pieces and mark what you find. BrickVault does not recognise LEGO
          pieces from photos yet.
        </p>
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Hammer />}
            title="No sets to rebuild yet"
            description="Add a set to your collection first — scanning its booklet is the quickest way."
            actions={
              <LinkButton to="/scanner" variant="brand" icon={<ScanLine className="size-4" />}>
                Scan a manual
              </LinkButton>
            }
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {rows.map(({ set, summary, touched }) => (
              <li key={set.id}>
                <Link to={`/build/${set.id}`} className="flex items-center gap-3 p-3 transition-colors hover:bg-canvas sm:gap-4 sm:p-4">
                  <SetImage set={set} className="size-16 shrink-0 rounded-xl ring-1 ring-line" imgClassName="p-1.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-[15px] font-semibold text-ink">{set.name}</p>
                      <StatusBadge status={set.status} className="hidden sm:inline-flex" />
                    </div>
                    <p className="mt-0.5 text-[12px] text-muted">
                      <span className="font-mono">{displaySetNumber(set.setNum)}</span> ·{' '}
                      {summary.required
                        ? `${formatNumber(summary.found)} of ${formatNumber(summary.required)} pieces found`
                        : set.partsStatus === 'loading'
                          ? 'Downloading parts…'
                          : 'No parts list yet'}
                      {touched ? ` · ${relativeTime(touched)}` : ''}
                    </p>
                    {summary.required > 0 && (
                      <ProgressBar className="mt-2 max-w-md" value={summary.percent} missing={(summary.missing / summary.required) * 100} />
                    )}
                  </div>
                  {summary.required > 0 && <span className="tabular text-[14px] font-semibold">{summary.percent}%</span>}
                  <ChevronRight className="size-4 shrink-0 text-subtle" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
