import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LibraryBig, PencilLine, Plus, ScanLine, Search, SearchX } from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Button, LinkButton } from '../components/ui/Button'
import { Input, Select } from '../components/ui/Field'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { EmptyState } from '../components/ui/EmptyState'
import { Card } from '../components/ui/Card'
import { SetCard } from '../components/sets/SetCard'
import { SetFormModal } from '../components/sets/SetFormModal'
import { useCollection } from '../store/CollectionContext'
import { summarizeProgress } from '../lib/parts'
import { STATUS_META, STATUS_ORDER } from '../lib/status'
import type { BuildStatus } from '../types'

type SortKey = 'recent' | 'name' | 'pieces_desc' | 'pieces_asc' | 'number' | 'year'
type StatusFilter = 'all' | BuildStatus

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'recent', label: 'Recently added' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'pieces_desc', label: 'Most pieces' },
  { value: 'pieces_asc', label: 'Fewest pieces' },
  { value: 'number', label: 'Set number' },
  { value: 'year', label: 'Newest release' },
]

export function CollectionPage() {
  const { collection } = useCollection()
  const [params, setParams] = useSearchParams()
  const [manualOpen, setManualOpen] = useState(false)

  const query = params.get('q') ?? ''
  const theme = params.get('theme') ?? 'all'
  const status = (params.get('status') as StatusFilter) ?? 'all'
  const sort = (params.get('sort') as SortKey) ?? 'recent'

  const update = (key: string, value: string, def: string) => {
    // Read the live URL (not the render-time params) so quick successive
    // filter changes never overwrite each other.
    const next = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
    if (value === def || !value) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const themes = useMemo(() => [...new Set(collection.sets.map((s) => s.theme))].sort(), [collection.sets])

  const statusCounts = useMemo(() => {
    const c: Record<string, number> = { all: collection.sets.length }
    for (const s of STATUS_ORDER) c[s] = 0
    for (const s of collection.sets) c[s.status]++
    return c
  }, [collection.sets])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = collection.sets.filter((s) => {
      if (theme !== 'all' && s.theme !== theme) return false
      if (status !== 'all' && s.status !== status) return false
      if (!q) return true
      return s.name.toLowerCase().includes(q) || s.setNum.toLowerCase().includes(q) || s.theme.toLowerCase().includes(q)
    })
    const cmp: Record<SortKey, (a: (typeof list)[0], b: (typeof list)[0]) => number> = {
      recent: (a, b) => b.addedAt.localeCompare(a.addedAt),
      name: (a, b) => a.name.localeCompare(b.name),
      pieces_desc: (a, b) => b.numParts - a.numParts,
      pieces_asc: (a, b) => a.numParts - b.numParts,
      number: (a, b) => a.setNum.localeCompare(b.setNum, undefined, { numeric: true }),
      year: (a, b) => (b.year ?? 0) - (a.year ?? 0),
    }
    return [...list].sort(cmp[sort] ?? cmp.recent)
  }, [collection.sets, query, theme, status, sort])

  const actions = (
    <>
      <Button variant="secondary" icon={<PencilLine className="size-4" />} onClick={() => setManualOpen(true)}>
        Add manually
      </Button>
      <LinkButton to="/scanner" icon={<ScanLine className="size-4" />}>
        Scan manual
      </LinkButton>
    </>
  )

  if (collection.sets.length === 0) {
    return (
      <div>
        <PageHeader title="My Collection" subtitle="Every set you own, in one place." />
        <Card>
          <EmptyState
            icon={<LibraryBig />}
            title="No sets yet"
            description="Scan an instruction booklet to identify a set, or add one by hand if you already know its details."
            actions={
              <>
                <LinkButton to="/scanner" variant="brand" icon={<ScanLine className="size-4" />}>
                  Scan a manual
                </LinkButton>
                <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setManualOpen(true)}>
                  Add manually
                </Button>
              </>
            }
          />
        </Card>
        <SetFormModal open={manualOpen} onClose={() => setManualOpen(false)} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="My Collection"
        subtitle={`${collection.sets.length} ${collection.sets.length === 1 ? 'set' : 'sets'} in your vault`}
        actions={actions}
      />

      <div className="mb-5 space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            aria-label="Search sets"
            placeholder="Search by name or set number"
            value={query}
            onChange={(e) => update('q', e.target.value, '')}
            leading={<Search />}
            className="flex-1"
            type="search"
          />
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Select aria-label="Filter by theme" value={theme} onChange={(e) => update('theme', e.target.value, 'all')} className="sm:w-52">
              <option value="all">All themes</option>
              {themes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
            <Select aria-label="Sort sets" value={sort} onChange={(e) => update('sort', e.target.value, 'recent')} className="sm:w-48">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <SegmentedControl<StatusFilter>
          ariaLabel="Filter by build status"
          value={status}
          onChange={(v) => update('status', v, 'all')}
          options={[
            { value: 'all', label: 'All', count: statusCounts.all },
            ...STATUS_ORDER.map((s) => ({ value: s, label: STATUS_META[s].label, count: statusCounts[s] })),
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<SearchX />}
            title="No sets match"
            description="Try a different search, theme or status."
            actions={
              <Button variant="secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                Clear filters
              </Button>
            }
          />
        </Card>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
          {filtered.map((s) => (
            <li key={s.id} className="flex">
              <div className="flex w-full flex-col [&>a]:flex-1">
                <SetCard set={s} progress={summarizeProgress(collection.parts[s.id], collection.progress[s.id])} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <SetFormModal open={manualOpen} onClose={() => setManualOpen(false)} />
    </div>
  )
}
