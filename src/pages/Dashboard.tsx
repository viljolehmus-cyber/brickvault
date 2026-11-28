import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, FileUp, Hammer, LibraryBig, PencilLine, Puzzle, ScanLine } from 'lucide-react'
import { Card, CardHeader } from '../components/ui/Card'
import { LinkButton, Button } from '../components/ui/Button'
import { ProgressBar } from '../components/ui/Progress'
import { SetImage } from '../components/sets/SetImage'
import { StatusDot } from '../components/sets/StatusBadge'
import { SetFormModal } from '../components/sets/SetFormModal'
import { useCollection } from '../store/CollectionContext'
import { summarizeProgress } from '../lib/parts'
import { formatNumber, relativeTime } from '../lib/format'
import { displaySetNumber } from '../lib/setNumber'
import { STATUS_META, STATUS_ORDER } from '../lib/status'
import { cn } from '../lib/cn'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

function Stat({
  label,
  value,
  icon,
  accent,
  to,
}: {
  label: string
  value: string
  icon: React.ReactNode
  accent: string
  to: string
}) {
  return (
    <Link
      to={to}
      className="group rounded-2xl bg-surface p-4 shadow-card ring-1 ring-line transition-all hover:shadow-raised hover:ring-line-strong sm:p-5"
    >
      <div className="flex items-center justify-between">
        <span className={cn('flex size-9 items-center justify-center rounded-[10px] [&>svg]:size-[18px]', accent)}>{icon}</span>
        <ArrowRight className="size-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
      </div>
      <p className="tabular mt-4 text-[26px] leading-none font-semibold tracking-tight text-ink sm:text-[30px]">{value}</p>
      <p className="mt-1.5 text-[13px] text-muted">{label}</p>
    </Link>
  )
}

export function Dashboard() {
  const { collection } = useCollection()
  const { sets } = collection
  const [manualOpen, setManualOpen] = useState(false)

  const stats = useMemo(() => {
    const byStatus = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0])) as Record<string, number>
    let pieces = 0
    for (const s of sets) {
      byStatus[s.status]++
      pieces += s.numParts || 0
    }
    return { byStatus, pieces }
  }, [sets])

  const recent = useMemo(() => [...sets].sort((a, b) => b.addedAt.localeCompare(a.addedAt)).slice(0, 6), [sets])

  const rebuilding = useMemo(
    () =>
      sets
        .filter((s) => s.status === 'in_progress')
        .map((s) => ({
          set: s,
          summary: summarizeProgress(collection.parts[s.id], collection.progress[s.id]),
          updated: collection.progress[s.id]?.updatedAt ?? s.updatedAt,
        }))
        .sort((a, b) => b.updated.localeCompare(a.updated))
        .slice(0, 4),
    [sets, collection.parts, collection.progress],
  )

  if (sets.length === 0) {
    return (
      <div>
        <h1 className="mb-6 text-[28px] font-semibold tracking-[-0.02em] sm:text-[32px]">{greeting()}</h1>
        <Card className="overflow-hidden">
          <div className="grid items-center gap-8 p-6 sm:p-10 md:grid-cols-[1.2fr_1fr]">
            <div>
              <span className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[12px] font-semibold text-brick-red">
                <ScanLine className="size-3.5" /> Start with a booklet
              </span>
              <h2 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink sm:text-[30px]">
                Your vault is empty — let's find your first set.
              </h2>
              <p className="mt-3 max-w-md text-[15px] text-muted">
                Photograph an instruction booklet and BrickVault reads the set number for you. Confirm the match, and the
                set is saved to your collection, ready to rebuild.
              </p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <LinkButton to="/scanner" variant="brand" size="lg" icon={<ScanLine className="size-[18px]" />}>
                  Scan a manual
                </LinkButton>
                <Button variant="secondary" size="lg" icon={<PencilLine className="size-[18px]" />} onClick={() => setManualOpen(true)}>
                  Add manually
                </Button>
              </div>
              <Link to="/settings" className="mt-4 inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
                <FileUp className="size-3.5" /> Restore a backup instead
              </Link>
            </div>
            <ol className="space-y-3">
              {[
                ['Scan', 'Snap the booklet cover — the number is read on your device.'],
                ['Confirm', 'Check the match from Rebrickable, or enter details yourself.'],
                ['Rebuild', 'Tick off parts as you find them in your mixed bricks.'],
              ].map(([t, d], i) => (
                <li key={t} className="flex gap-3 rounded-xl bg-canvas p-4 ring-1 ring-line ring-inset">
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-lg text-[13px] font-bold text-white',
                      ['bg-brick-red', 'bg-brick-blue', 'bg-brick-green'][i],
                    )}
                  >
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[14px] font-semibold text-ink">{t}</p>
                    <p className="text-[13px] text-muted">{d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </Card>
        <SetFormModal open={manualOpen} onClose={() => setManualOpen(false)} />
      </div>
    )
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[13px] font-medium text-muted">{greeting()}</p>
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em] sm:text-[32px]">Your vault</h1>
        </div>
        <LinkButton to="/scanner" variant="brand" icon={<ScanLine className="size-4" />}>
          Scan a new manual
        </LinkButton>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Sets in collection" value={formatNumber(sets.length)} icon={<LibraryBig />} accent="bg-red-50 text-brick-red" to="/collection" />
        <Stat
          label="Sets completed"
          value={formatNumber(stats.byStatus.completed)}
          icon={<CheckCircle2 />}
          accent="bg-emerald-50 text-brick-green"
          to="/collection?status=completed"
        />
        <Stat
          label="Being rebuilt"
          value={formatNumber(stats.byStatus.in_progress)}
          icon={<Hammer />}
          accent="bg-blue-50 text-brick-blue"
          to="/build"
        />
        <Stat label="Estimated pieces" value={formatNumber(stats.pieces)} icon={<Puzzle />} accent="bg-amber-50 text-amber-700" to="/parts" />
      </div>

      {/* Status distribution */}
      <Card className="mt-4 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[14px] font-semibold">Collection status</h2>
          <span className="text-[12px] text-muted">{formatNumber(sets.length)} sets</span>
        </div>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-sunken">
          {STATUS_ORDER.map((s) =>
            stats.byStatus[s] ? (
              <div
                key={s}
                className={cn('h-full', STATUS_META[s].dot)}
                style={{ width: `${(stats.byStatus[s] / sets.length) * 100}%` }}
                title={`${STATUS_META[s].label}: ${stats.byStatus[s]}`}
              />
            ) : null,
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
          {STATUS_ORDER.map((s) => (
            <Link key={s} to={`/collection?status=${s}`} className="flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
              <StatusDot status={s} />
              {STATUS_META[s].label}
              <span className="tabular text-muted">{stats.byStatus[s]}</span>
            </Link>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardHeader
            title="Continue rebuilding"
            description="Sets you're currently putting back together"
            action={
              <Link to="/build" className="text-[13px] font-medium text-muted hover:text-ink">
                Build Studio
              </Link>
            }
          />
          {rebuilding.length === 0 ? (
            <div className="px-5 pb-5">
              <div className="rounded-xl bg-canvas p-5 text-center ring-1 ring-line ring-inset">
                <Hammer className="mx-auto mb-2 size-5 text-subtle" />
                <p className="text-[14px] font-medium text-ink">Nothing in progress</p>
                <p className="mt-0.5 text-[13px] text-muted">Pick a set in Build Studio and start ticking off parts.</p>
                <LinkButton to="/build" variant="secondary" size="sm" className="mt-3">
                  Open Build Studio
                </LinkButton>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-line px-2 pb-2">
              {rebuilding.map(({ set, summary, updated }) => (
                <li key={set.id}>
                  <Link to={`/build/${set.id}`} className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-canvas">
                    <SetImage set={set} className="size-14 shrink-0 rounded-lg ring-1 ring-line" imgClassName="p-1" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-ink">{set.name}</p>
                      <p className="text-[12px] text-muted">
                        {summary.required ? `${formatNumber(summary.found)} of ${formatNumber(summary.required)} pieces found` : 'No parts list yet'} ·{' '}
                        {relativeTime(updated)}
                      </p>
                      <ProgressBar className="mt-2" value={summary.percent} missing={summary.required ? (summary.missing / summary.required) * 100 : 0} />
                    </div>
                    <span className="tabular w-10 text-right text-[13px] font-semibold text-ink">{summary.percent}%</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recently added"
            action={
              <Link to="/collection?sort=recent" className="text-[13px] font-medium text-muted hover:text-ink">
                View all
              </Link>
            }
          />
          <ul className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3">
            {recent.map((s) => (
              <li key={s.id}>
                <Link to={`/sets/${s.id}`} className="group block">
                  <SetImage set={s} className="aspect-square rounded-xl ring-1 ring-line" imgClassName="p-2 transition-transform group-hover:scale-105" />
                  <p className="mt-2 truncate text-[13px] font-medium text-ink">{s.name}</p>
                  <p className="tabular font-mono text-[11px] text-muted">{displaySetNumber(s.setNum)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  )
}
