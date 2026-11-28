import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, ChevronRight, ClipboardList, Minus, PackageCheck, Plus, Search, Shapes, Trash2 } from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button, LinkButton } from '../components/ui/Button'
import { Input, Select } from '../components/ui/Field'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { EmptyState } from '../components/ui/EmptyState'
import { Modal } from '../components/ui/Modal'
import { useConfirm } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import { PartImage } from '../components/parts/PartImage'
import { PartMeta, PartRow } from '../components/parts/PartRow'
import { ColorSwatch } from '../components/parts/ColorSwatch'
import { PartFormModal } from '../components/parts/PartFormModal'
import { SetImage } from '../components/sets/SetImage'
import { useCollection } from '../store/CollectionContext'
import { aggregateParts, ownedKey, userPartFromAggregate, type AggregatedPart } from '../lib/parts'
import { displaySetNumber } from '../lib/setNumber'
import { formatNumber } from '../lib/format'
import { cn } from '../lib/cn'

type View = 'required' | 'owned'
type NeedFilter = 'all' | 'needed' | 'missing'
const PAGE = 100

function Stepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center rounded-[10px] bg-sunken p-0.5" aria-label={label}>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={value <= 0}
        onClick={() => onChange(value - 1)}
        className="flex size-8 items-center justify-center rounded-lg hover:bg-surface disabled:opacity-30"
      >
        <Minus className="size-3.5" />
      </button>
      <span className="tabular min-w-9 text-center text-[13px] font-semibold">{value}</span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => onChange(value + 1)}
        className="flex size-8 items-center justify-center rounded-lg hover:bg-surface"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  )
}

function PartDetail({ part, onClose }: { part: AggregatedPart | null; onClose: () => void }) {
  const { collection, updatePartProgress, upsertUserPart, removeUserPart } = useCollection()
  const confirm = useConfirm()
  // Re-derive live values so edits inside the sheet are reflected immediately.
  const live = useMemo(
    () => (part ? aggregateParts(collection).find((a) => a.key === part.key) ?? { ...part, loose: 0, usages: [] } : null),
    [collection, part],
  )
  if (!live) return null
  const owned = live.foundInSets + live.loose

  return (
    <Modal open={part !== null} onClose={onClose} size="lg" title={live.name} description={undefined}>
      <div className="flex items-center gap-4">
        <PartImage src={live.imageUrl} alt={live.name} className="size-20 rounded-xl" />
        <div className="min-w-0">
          <PartMeta part={live} />
          <p className="mt-1 text-[12px] text-muted">{live.category}</p>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Required by sets', live.required, 'text-ink'],
          ['Found for rebuilds', live.foundInSets, 'text-brick-green'],
          ['Marked missing', live.missing, 'text-amber-700'],
          ['Loose, confirmed', live.loose, 'text-brick-blue'],
        ].map(([label, value, color]) => (
          <div key={label as string} className="rounded-xl bg-canvas px-3 py-2.5 ring-1 ring-line ring-inset">
            <p className={cn('tabular text-[20px] font-semibold', color as string)}>{formatNumber(value as number)}</p>
            <p className="text-[12px] text-muted">{label}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-xl bg-blue-50/60 p-4 ring-1 ring-blue-100 ring-inset">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-[14px] font-semibold text-ink">Loose pieces you own</p>
            <p className="text-[12.5px] text-muted">Pieces you've physically confirmed but haven't assigned to a set rebuild.</p>
          </div>
          <Stepper
            label="loose pieces"
            value={live.loose}
            onChange={(v) => void upsertUserPart(userPartFromAggregate(live, Math.max(0, v)))}
          />
        </div>
        <p className="mt-2 text-[12px] text-ink-2">
          You have confirmed <strong>{formatNumber(owned)}</strong> of this part in total.
        </p>
      </div>

      <h3 className="mt-6 mb-2 text-[14px] font-semibold">
        {live.usages.length ? `Used in ${live.usages.length} ${live.usages.length === 1 ? 'set' : 'sets'}` : 'Not used by any set in your collection'}
      </h3>
      {live.usages.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
          {live.usages.map((u) => (
            <li key={`${u.set.id}-${u.part.key}`}>
              <Link
                to={`/build/${u.set.id}`}
                onClick={onClose}
                className="flex items-center gap-2.5 bg-canvas/70 px-3 pt-2.5 pb-1 text-[13px] hover:text-brick-blue"
              >
                <SetImage set={u.set} className="size-7 rounded-md ring-1 ring-line" imgClassName="p-0.5" />
                <span className="truncate font-medium">{u.set.name}</span>
                <span className="font-mono text-[11px] text-muted">{displaySetNumber(u.set.setNum)}</span>
                <ChevronRight className="ml-auto size-3.5 text-subtle" />
              </Link>
              <div className="bg-canvas/70">
                <PartRow part={u.part} progress={u.progress} onChange={(next) => updatePartProgress(u.set.id, u.part.key, next)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {live.usages.length === 0 && live.loose > 0 && (
        <Button
          variant="danger"
          size="sm"
          className="mt-1"
          icon={<Trash2 className="size-3.5" />}
          onClick={async () => {
            const ok = await confirm({
              title: 'Remove this part from your inventory?',
              description: `${formatNumber(live.loose)} loose ${live.name} will be removed.`,
              confirmLabel: 'Remove',
              destructive: true,
            })
            if (ok) {
              await removeUserPart(live.key)
              onClose()
            }
          }}
        >
          Remove from inventory
        </Button>
      )}
    </Modal>
  )
}

export function PartsInventory() {
  const { collection, upsertUserPart } = useCollection()
  const toast = useToast()
  const [view, setView] = useState<View>('required')
  const [query, setQuery] = useState('')
  const [color, setColor] = useState('all')
  const [category, setCategory] = useState('all')
  const [need, setNeed] = useState<NeedFilter>('all')
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<AggregatedPart | null>(null)
  const [addOpen, setAddOpen] = useState(false)

  const all = useMemo(() => aggregateParts(collection), [collection])
  const requiredList = useMemo(() => all.filter((a) => a.usages.length > 0), [all])
  const ownedList = useMemo(() => all.filter((a) => a.foundInSets + a.loose > 0), [all])
  const base = view === 'required' ? requiredList : ownedList

  const colors = useMemo(() => {
    const m = new Map<string, string | undefined>()
    for (const a of base) m.set(a.colorName, a.colorRgb)
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [base])
  const categories = useMemo(() => [...new Set(base.map((a) => a.category))].sort(), [base])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return base
      .filter((a) => {
        if (color !== 'all' && a.colorName !== color) return false
        if (category !== 'all' && a.category !== category) return false
        if (view === 'required' && need === 'needed' && a.foundInSets + a.missing >= a.required) return false
        if (view === 'required' && need === 'missing' && a.missing === 0) return false
        if (!q) return true
        return a.name.toLowerCase().includes(q) || a.partNum.toLowerCase().includes(q)
      })
      .sort((a, b) =>
        view === 'required' ? b.required - a.required : b.foundInSets + b.loose - (a.foundInSets + a.loose),
      )
  }, [base, query, color, category, need, view])

  const totals = useMemo(
    () => ({
      required: requiredList.reduce((n, a) => n + a.required, 0),
      owned: ownedList.reduce((n, a) => n + a.foundInSets + a.loose, 0),
    }),
    [requiredList, ownedList],
  )

  const setsWithParts = collection.sets.filter((s) => (collection.parts[s.id]?.length ?? 0) > 0).length

  return (
    <div>
      <PageHeader
        title="Parts Inventory"
        subtitle="Every part your sets need, and every part you've confirmed you actually have."
        actions={
          <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAddOpen(true)}>
            Add owned part
          </Button>
        }
      />

      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            setView('required')
            setLimit(PAGE)
          }}
          className={cn(
            'flex gap-3 rounded-2xl p-4 text-left ring-1 transition-all',
            view === 'required' ? 'bg-surface shadow-raised ring-ink' : 'bg-surface/60 ring-line hover:ring-line-strong',
          )}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sunken">
            <ClipboardList className="size-5 text-ink" />
          </span>
          <span>
            <span className="block text-[14px] font-semibold text-ink">Required by your sets</span>
            <span className="block text-[12.5px] text-muted">
              {formatNumber(totals.required)} pieces · {formatNumber(requiredList.length)} unique parts from the official inventories
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setView('owned')
            setLimit(PAGE)
          }}
          className={cn(
            'flex gap-3 rounded-2xl p-4 text-left ring-1 transition-all',
            view === 'owned' ? 'bg-surface shadow-raised ring-ink' : 'bg-surface/60 ring-line hover:ring-line-strong',
          )}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
            <BadgeCheck className="size-5 text-brick-green" />
          </span>
          <span>
            <span className="block text-[14px] font-semibold text-ink">Confirmed owned</span>
            <span className="block text-[12.5px] text-muted">
              {formatNumber(totals.owned)} pieces you've physically found or added
            </span>
          </span>
        </button>
      </div>

      {base.length === 0 ? (
        <Card>
          {view === 'required' ? (
            <EmptyState
              icon={<Shapes />}
              title="No parts lists yet"
              description={
                collection.sets.length === 0
                  ? 'Add sets to your collection, then download or enter their parts lists.'
                  : 'Open a set and download its parts list from Rebrickable, or add parts manually.'
              }
              actions={<LinkButton to={collection.sets.length ? '/collection' : '/scanner'}>{collection.sets.length ? 'Go to collection' : 'Scan a manual'}</LinkButton>}
            />
          ) : (
            <EmptyState
              icon={<PackageCheck />}
              title="Nothing confirmed yet"
              description="Parts appear here once you mark them as found in Build Studio, or add loose parts you own. BrickVault never assumes you own a part just because a set lists it."
              actions={
                <>
                  <LinkButton to="/build">Open Build Studio</LinkButton>
                  <Button variant="secondary" onClick={() => setAddOpen(true)}>
                    Add owned part
                  </Button>
                </>
              }
            />
          )}
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="space-y-2.5 border-b border-line p-3 sm:p-4">
            <div className="flex flex-col gap-2 md:flex-row">
              <Input
                aria-label="Search parts"
                type="search"
                placeholder="Search by part name or number"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setLimit(PAGE)
                }}
                leading={<Search />}
                className="flex-1"
              />
              <div className="grid grid-cols-2 gap-2 md:flex">
                <Select aria-label="Filter by colour" value={color} onChange={(e) => setColor(e.target.value)} className="md:w-48" compact>
                  <option value="all">All colours</option>
                  {colors.map(([c]) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
                <Select aria-label="Filter by part type" value={category} onChange={(e) => setCategory(e.target.value)} className="md:w-52" compact>
                  <option value="all">All part types</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {view === 'required' && (
              <SegmentedControl<NeedFilter>
                size="sm"
                value={need}
                onChange={setNeed}
                ariaLabel="Filter by need"
                options={[
                  { value: 'all', label: 'All parts' },
                  { value: 'needed', label: 'Still to find' },
                  { value: 'missing', label: 'Missing' },
                ]}
              />
            )}
          </div>
          <p className="border-b border-line bg-canvas/60 px-4 py-2 text-[12px] text-muted">
            {view === 'required'
              ? `Across ${setsWithParts} ${setsWithParts === 1 ? 'set' : 'sets'} with parts lists. These counts are what the sets require, not what you own.`
              : 'Only parts you have marked as found while rebuilding, or added as loose pieces.'}{' '}
            Showing {formatNumber(Math.min(limit, filtered.length))} of {formatNumber(filtered.length)}.
          </p>
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted">No parts match these filters.</p>
          ) : (
            <ul className="divide-y divide-line">
              {filtered.slice(0, limit).map((a) => {
                const owned = a.foundInSets + a.loose
                return (
                  <li key={a.key}>
                    <button
                      type="button"
                      onClick={() => setSelected(a)}
                      className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-canvas sm:px-4"
                    >
                      <PartImage src={a.imageUrl} alt={a.name} />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-[13.5px] font-medium text-ink">{a.name}</p>
                        <PartMeta part={a} />
                      </div>
                      <div className="shrink-0 text-right">
                        {view === 'required' ? (
                          <>
                            <p className="tabular text-[14px] font-semibold">×{formatNumber(a.required)}</p>
                            <p className="tabular text-[11px] text-muted">
                              {a.usages.length} {a.usages.length === 1 ? 'set' : 'sets'}
                              {a.foundInSets > 0 && <span className="text-brick-green"> · {a.foundInSets} found</span>}
                              {a.missing > 0 && <span className="text-amber-700"> · {a.missing} missing</span>}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="tabular text-[14px] font-semibold text-brick-green">{formatNumber(owned)} owned</p>
                            <p className="tabular text-[11px] text-muted">
                              {a.foundInSets > 0 && `${a.foundInSets} in rebuilds`}
                              {a.foundInSets > 0 && a.loose > 0 && ' · '}
                              {a.loose > 0 && `${a.loose} loose`}
                            </p>
                          </>
                        )}
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-subtle" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {filtered.length > limit && (
            <div className="border-t border-line p-3 text-center">
              <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
                Show more ({formatNumber(filtered.length - limit)} remaining)
              </Button>
            </div>
          )}
        </Card>
      )}

      {colors.length > 0 && color !== 'all' && (
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
          <ColorSwatch rgb={colors.find(([c]) => c === color)?.[1]} /> Filtering by {color}
        </p>
      )}

      <PartDetail part={selected} onClose={() => setSelected(null)} />
      <PartFormModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add a part you own"
        description="Record loose pieces you've physically confirmed you have, e.g. from a bulk tub."
        submitLabel="Add to inventory"
        onSubmit={async (v) => {
          const key = ownedKey(v.partNum, v.colorId)
          const existing = collection.userParts.find((u) => u.key === key)
          const fromSets = all.find((a) => a.key === key)
          await upsertUserPart({
            key,
            partNum: v.partNum,
            name: existing?.name ?? fromSets?.name ?? v.name,
            colorId: v.colorId,
            colorName: v.colorName,
            colorRgb: v.colorRgb,
            imageUrl: existing?.imageUrl ?? fromSets?.imageUrl,
            category: fromSets?.category ?? v.category,
            quantity: (existing?.quantity ?? 0) + v.quantity,
            updatedAt: new Date().toISOString(),
          })
          setView('owned')
          toast({ title: 'Added to your inventory', description: `${v.quantity}× ${v.partNum} (${v.colorName})` })
        }}
      />
    </div>
  )
}
