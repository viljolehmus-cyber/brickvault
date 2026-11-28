import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCheck, CircleAlert, Download, Loader2, PartyPopper, Plus, RotateCcw, Search, Shapes } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Button, LinkButton } from '../components/ui/Button'
import { Input, Select } from '../components/ui/Field'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { EmptyState } from '../components/ui/EmptyState'
import { ProgressBar, ProgressRing } from '../components/ui/Progress'
import { useConfirm } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import { SetImage } from '../components/sets/SetImage'
import { StatusBadge } from '../components/sets/StatusBadge'
import { PartRow } from '../components/parts/PartRow'
import { ColorSwatch } from '../components/parts/ColorSwatch'
import { useCollection, useSetById } from '../store/CollectionContext'
import { partProgress, summarizeProgress } from '../lib/parts'
import { describeError } from '../lib/rebrickable'
import { displaySetNumber } from '../lib/setNumber'
import { formatNumber } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { SetPart } from '../types'

type Filter = 'todo' | 'missing' | 'found' | 'all'
type Group = 'none' | 'color' | 'category'
const PAGE = 150

export function BuildStudio() {
  const { id } = useParams()
  const set = useSetById(id)
  const { collection, updatePartProgress, setAllProgress, updateSet, loadPartsFromRebrickable } = useCollection()
  const confirm = useConfirm()
  const toast = useToast()
  const settings = useSettings()

  const [filter, setFilter] = useState<Filter>('todo')
  const [group, setGroup] = useState<Group>('color')
  const [query, setQuery] = useState('')
  const [showSpares, setShowSpares] = useState(false)
  const [limit, setLimit] = useState(PAGE)

  const parts = useMemo(() => (set ? (collection.parts[set.id] ?? []) : []), [collection.parts, set])
  const progress = set ? collection.progress[set.id] : undefined
  const summary = useMemo(() => summarizeProgress(parts, progress), [parts, progress])

  const counts = useMemo(() => {
    const c = { todo: 0, missing: 0, found: 0, all: 0 }
    for (const p of parts) {
      if (p.isSpare && !showSpares) continue
      const pp = partProgress(progress, p.key)
      c.all++
      if (pp.found >= p.quantity) c.found++
      else if (pp.missing > 0) c.missing++
      if (pp.found + pp.missing < p.quantity) c.todo++
    }
    return c
  }, [parts, progress, showSpares])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return parts.filter((p) => {
      if (p.isSpare && !showSpares) return false
      const pp = partProgress(progress, p.key)
      if (filter === 'todo' && pp.found + pp.missing >= p.quantity) return false
      if (filter === 'missing' && pp.missing === 0) return false
      if (filter === 'found' && pp.found < p.quantity) return false
      if (!q) return true
      return p.name.toLowerCase().includes(q) || p.partNum.toLowerCase().includes(q) || p.colorName.toLowerCase().includes(q)
    })
  }, [parts, progress, filter, query, showSpares])

  const groups = useMemo(() => {
    const shown = filtered.slice(0, limit)
    if (group === 'none') return [{ key: 'all', label: '', rgb: undefined as string | undefined, items: shown }]
    const map = new Map<string, { key: string; label: string; rgb?: string; items: SetPart[] }>()
    for (const p of shown) {
      const k = group === 'color' ? p.colorName : p.category
      if (!map.has(k)) map.set(k, { key: k, label: k, rgb: group === 'color' ? p.colorRgb : undefined, items: [] })
      map.get(k)!.items.push(p)
    }
    return [...map.values()].sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label))
  }, [filtered, group, limit])

  if (!set) {
    return (
      <EmptyState
        icon={<Search />}
        title="Set not found"
        description="It may have been removed from your collection."
        actions={<LinkButton to="/build">Back to Build Studio</LinkButton>}
      />
    )
  }

  const markAll = async () => {
    const ok = await confirm({
      title: 'Mark every part as found?',
      description: 'Use this when the set is fully assembled. You can reset progress later.',
      confirmLabel: 'Mark all found',
    })
    if (ok) await setAllProgress(set.id, 'found')
  }

  const reset = async () => {
    const ok = await confirm({
      title: 'Reset rebuild progress?',
      description: 'All found and missing marks for this set will be cleared. This cannot be undone.',
      confirmLabel: 'Reset progress',
      destructive: true,
    })
    if (ok) {
      await setAllProgress(set.id, 'reset')
      toast({ title: 'Progress reset' })
    }
  }

  const download = async () => {
    try {
      await loadPartsFromRebrickable(set.id)
    } catch (err) {
      toast({ title: 'Could not download parts', description: describeError(err), tone: 'error' })
    }
  }

  const allFound = summary.required > 0 && summary.found >= summary.required
  const doneWithMissing = summary.required > 0 && summary.remaining === 0 && summary.missing > 0

  return (
    <div>
      <Link to="/build" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Build Studio
      </Link>

      <Card className="mb-4 p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <Link to={`/sets/${set.id}`} className="shrink-0">
            <SetImage set={set} className="size-16 rounded-xl ring-1 ring-line sm:size-20" imgClassName="p-1.5" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[12px] text-muted">{displaySetNumber(set.setNum)}</p>
            <h1 className="truncate text-[19px] font-semibold tracking-tight sm:text-[22px]">{set.name}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
              <StatusBadge status={set.status} />
              {summary.required > 0 && (
                <span className="tabular">
                  {formatNumber(summary.found)} / {formatNumber(summary.required)} pieces
                  {summary.missing > 0 && <span className="text-amber-800"> · {formatNumber(summary.missing)} missing</span>}
                </span>
              )}
            </div>
          </div>
          {summary.required > 0 && <ProgressRing value={summary.percent} size={68} />}
        </div>
        {summary.required > 0 && (
          <ProgressBar className="mt-4 h-2" value={summary.percent} missing={(summary.missing / summary.required) * 100} label="Rebuild progress" />
        )}
      </Card>

      {allFound && set.status !== 'completed' && (
        <div className="animate-rise mb-4 flex flex-col gap-3 rounded-xl bg-emerald-50 p-4 ring-1 ring-emerald-200 ring-inset sm:flex-row sm:items-center">
          <PartyPopper className="size-5 shrink-0 text-brick-green" />
          <p className="flex-1 text-[14px] text-emerald-950">
            <span className="font-semibold">Every part found!</span> Mark the set as completed?
          </p>
          <Button size="sm" onClick={() => void updateSet(set.id, { status: 'completed' })}>
            Mark completed
          </Button>
        </div>
      )}
      {doneWithMissing && set.status !== 'missing_pieces' && (
        <div className="animate-rise mb-4 flex flex-col gap-3 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200 ring-inset sm:flex-row sm:items-center">
          <CircleAlert className="size-5 shrink-0 text-amber-700" />
          <p className="flex-1 text-[14px] text-amber-950">
            You've checked every part — {formatNumber(summary.missing)} {summary.missing === 1 ? 'piece is' : 'pieces are'} missing.
            Set the status to “Missing pieces”?
          </p>
          <Button size="sm" variant="secondary" onClick={() => void updateSet(set.id, { status: 'missing_pieces' })}>
            Update status
          </Button>
        </div>
      )}

      {parts.length === 0 ? (
        <Card>
          {set.partsStatus === 'loading' ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Downloading parts list…
            </div>
          ) : (
            <EmptyState
              icon={<Shapes />}
              title="This set has no parts list yet"
              description={
                set.partsError ??
                'To rebuild, BrickVault needs the list of parts the set requires. Download it from Rebrickable or add parts manually on the set page.'
              }
              actions={
                <>
                  {settings.rebrickableApiKey && (
                    <Button icon={<Download className="size-4" />} onClick={() => void download()}>
                      Download parts list
                    </Button>
                  )}
                  <LinkButton to={`/sets/${set.id}`} variant="secondary" icon={<Plus className="size-4" />}>
                    Add parts manually
                  </LinkButton>
                </>
              }
            />
          )}
        </Card>
      ) : (
        <Card>
          <div className="sticky top-[calc(56px+env(safe-area-inset-top))] z-10 space-y-2.5 rounded-t-2xl border-b border-line bg-surface/95 p-3 backdrop-blur sm:p-4 lg:top-0">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label="Search parts"
                type="search"
                placeholder="Search by name, number or colour"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setLimit(PAGE)
                }}
                leading={<Search />}
                className="flex-1"
              />
              <Select aria-label="Group parts" value={group} onChange={(e) => setGroup(e.target.value as Group)} className="sm:w-44" compact>
                <option value="color">Group by colour</option>
                <option value="category">Group by part type</option>
                <option value="none">No grouping</option>
              </Select>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl<Filter>
                value={filter}
                onChange={(f) => {
                  setFilter(f)
                  setLimit(PAGE)
                }}
                size="sm"
                ariaLabel="Filter parts"
                options={[
                  { value: 'todo', label: 'To find', count: counts.todo },
                  { value: 'missing', label: 'Missing', count: counts.missing },
                  { value: 'found', label: 'Found', count: counts.found },
                  { value: 'all', label: 'All', count: counts.all },
                ]}
              />
              <label className="flex items-center gap-2 text-[13px] text-ink-2">
                <input type="checkbox" checked={showSpares} onChange={(e) => setShowSpares(e.target.checked)} className="size-4 accent-ink" />
                Show spares
              </label>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={filter === 'todo' ? <CheckCheck /> : <Search />}
              title={
                query
                  ? 'No parts match your search'
                  : filter === 'todo'
                    ? 'Nothing left to find'
                    : filter === 'missing'
                      ? 'No missing parts'
                      : filter === 'found'
                        ? 'No parts found yet'
                        : 'No parts'
              }
              description={
                filter === 'todo' && !query
                  ? 'Every part is either found or marked missing.'
                  : filter === 'found' && !query
                    ? 'Use ✓ or + on a part when you find it.'
                    : undefined
              }
            />
          ) : (
            <div>
              {groups.map((g) => (
                <section key={g.key}>
                  {g.label && (
                    <h3 className="flex items-center gap-2 border-b border-line bg-canvas px-4 py-1.5 text-[12px] font-semibold tracking-wide text-ink-2 uppercase">
                      {group === 'color' && <ColorSwatch rgb={g.rgb} />}
                      {g.label}
                      <span className="font-normal text-muted">{g.items.length}</span>
                    </h3>
                  )}
                  <ul className="divide-y divide-line">
                    {g.items.map((p) => (
                      <li key={p.key}>
                        <PartRow
                          part={p}
                          progress={partProgress(progress, p.key)}
                          onChange={(next) => updatePartProgress(set.id, p.key, next)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {filtered.length > limit && (
                <div className="border-t border-line p-3 text-center">
                  <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
                    Show more ({formatNumber(filtered.length - limit)} remaining)
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-2xl border-t border-line bg-canvas/60 p-3 sm:px-4">
            <p className="text-[12px] text-muted">Progress is saved automatically on this device.</p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={() => void reset()}>
                Reset
              </Button>
              <Button variant="secondary" size="sm" icon={<CheckCheck className="size-3.5" />} onClick={() => void markAll()}>
                Mark all found
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
