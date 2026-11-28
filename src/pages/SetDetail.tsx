import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  ClipboardCopy,
  Download,
  ExternalLink,
  Hammer,
  ImagePlus,
  Loader2,
  PencilLine,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Shapes,
  Tag,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Button, IconButton, LinkButton } from '../components/ui/Button'
import { Input, Textarea } from '../components/ui/Field'
import { SegmentedControl } from '../components/ui/SegmentedControl'
import { EmptyState } from '../components/ui/EmptyState'
import { ProgressBar } from '../components/ui/Progress'
import { Modal } from '../components/ui/Modal'
import { useConfirm } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import { SetImage } from '../components/sets/SetImage'
import { StatusPicker } from '../components/sets/StatusPicker'
import { SetFormModal } from '../components/sets/SetFormModal'
import { PartRow } from '../components/parts/PartRow'
import { PartFormModal } from '../components/parts/PartFormModal'
import { useCollection, useSetById } from '../store/CollectionContext'
import { useImageUrl } from '../hooks/useImageUrl'
import { useDebouncedCallback } from '../hooks/useDebouncedCallback'
import { useSettings } from '../lib/settings'
import { missingPartsCsv, partProgress, summarizeProgress } from '../lib/parts'
import { partKey, describeError } from '../lib/rebrickable'
import { displaySetNumber } from '../lib/setNumber'
import { formatDate, formatNumber } from '../lib/format'
import { compressForStorage } from '../lib/imageProcessing'
import { downloadBlob } from '../lib/backup'
import { STATUS_META } from '../lib/status'
import type { SetPart } from '../types'

type Tab = 'overview' | 'parts' | 'missing'
const PAGE = 120

function Fact({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-canvas px-3.5 py-3 ring-1 ring-line ring-inset">
      <div className="flex items-center gap-1.5 text-[12px] text-muted [&>svg]:size-3.5">
        {icon}
        {label}
      </div>
      <div className="tabular mt-1 truncate text-[15px] font-semibold text-ink">{value}</div>
    </div>
  )
}

export function SetDetail() {
  const { id } = useParams()
  const set = useSetById(id)
  const navigate = useNavigate()
  const confirm = useConfirm()
  const toast = useToast()
  const settings = useSettings()
  const { collection, updateSet, deleteSet, setSetImage, loadPartsFromRebrickable, setParts } = useCollection()

  const [tab, setTab] = useState<Tab>('overview')
  const [editOpen, setEditOpen] = useState(false)
  const [partFormOpen, setPartFormOpen] = useState(false)
  const [bookletOpen, setBookletOpen] = useState(false)
  const [notes, setNotes] = useState(set?.notes ?? '')
  const [notesState, setNotesState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [partQuery, setPartQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const bookletInput = useRef<HTMLInputElement>(null)
  const bookletUrl = useImageUrl(set?.bookletImageId)

  useEffect(() => {
    setNotes(set?.notes ?? '')
    // Only resync when navigating to a different set.
  }, [set?.id])

  const saveNotes = useDebouncedCallback((value: string) => {
    if (!set) return
    void updateSet(set.id, { notes: value }).then(() => setNotesState('saved'))
  }, 600)

  const parts = useMemo(() => (set ? (collection.parts[set.id] ?? []) : []), [collection.parts, set])
  const progress = set ? collection.progress[set.id] : undefined
  const summary = useMemo(() => summarizeProgress(parts, progress), [parts, progress])
  const missing = useMemo(() => parts.filter((p) => partProgress(progress, p.key).missing > 0), [parts, progress])

  const visibleParts = useMemo(() => {
    const q = partQuery.trim().toLowerCase()
    const list = tab === 'missing' ? missing : parts
    if (!q) return list
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.partNum.toLowerCase().includes(q) || p.colorName.toLowerCase().includes(q),
    )
  }, [parts, missing, tab, partQuery])

  if (!set) {
    return (
      <EmptyState
        icon={<Search />}
        title="Set not found"
        description="It may have been removed from your collection."
        actions={<LinkButton to="/collection">Back to collection</LinkButton>}
      />
    )
  }

  const remove = async () => {
    const ok = await confirm({
      title: `Remove “${set.name}”?`,
      description:
        'This deletes the set, its parts list, rebuild progress, notes and photos from this device. Export a backup first if you might want it back.',
      confirmLabel: 'Remove set',
      destructive: true,
    })
    if (!ok) return
    await deleteSet(set.id)
    toast({ title: 'Set removed', description: set.name })
    navigate('/collection', { replace: true })
  }

  const fetchParts = async () => {
    if (parts.length && progress && Object.keys(progress.parts).length) {
      const ok = await confirm({
        title: 'Refresh the parts list?',
        description: 'The parts list is downloaded again from Rebrickable. Progress for parts that still match is kept.',
        confirmLabel: 'Refresh',
      })
      if (!ok) return
    }
    try {
      await loadPartsFromRebrickable(set.id)
      toast({ title: 'Parts list ready' })
    } catch (err) {
      toast({ title: 'Could not download parts', description: describeError(err), tone: 'error' })
    }
  }

  const removePart = async (p: SetPart) => {
    const ok = await confirm({
      title: 'Remove this part from the list?',
      description: `${p.name} (${p.partNum}, ${p.colorName}) will be removed from this set's required parts.`,
      confirmLabel: 'Remove part',
      destructive: true,
    })
    if (ok) await setParts(set.id, parts.filter((x) => x.key !== p.key))
  }

  const copyMissing = async () => {
    const text = missing
      .map((p) => `${partProgress(progress, p.key).missing}× ${p.partNum} ${p.name} (${p.colorName})`)
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      toast({ title: 'Missing parts copied' })
    } catch {
      toast({ title: 'Clipboard not available', tone: 'error' })
    }
  }

  const replaceBooklet = async (file: File) => {
    try {
      await setSetImage(set.id, 'booklet', await compressForStorage(file))
      toast({ title: 'Booklet photo saved' })
    } catch {
      toast({ title: 'Could not save the photo', tone: 'error' })
    }
  }

  const removeBooklet = async () => {
    const ok = await confirm({ title: 'Remove the booklet photo?', confirmLabel: 'Remove', destructive: true })
    if (ok) await setSetImage(set.id, 'booklet', null)
  }

  const canFetch = set.source === 'rebrickable' || Boolean(settings.rebrickableApiKey)

  return (
    <div>
      <Link to="/collection" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> My Collection
      </Link>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <Card className="overflow-hidden">
          <SetImage set={set} className="aspect-[4/3] w-full" imgClassName="p-6" />
        </Card>

        <div className="flex flex-col">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <span className="tabular rounded-md bg-surface px-2 py-0.5 font-mono text-[12px] font-semibold text-ink ring-1 ring-line">
              {displaySetNumber(set.setNum)}
            </span>
            <span>{set.theme}</span>
            {set.source === 'manual' && <span className="rounded-md bg-sunken px-1.5 py-0.5 text-[11px] font-medium">Added manually</span>}
          </div>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] text-ink sm:text-[32px]">{set.name}</h1>

          <div className="mt-5 grid grid-cols-3 gap-2">
            <Fact icon={<Puzzle />} label="Pieces" value={set.numParts ? formatNumber(set.numParts) : '—'} />
            <Fact icon={<CalendarDays />} label="Released" value={set.year ?? '—'} />
            <Fact icon={<Tag />} label="Added" value={formatDate(set.addedAt)} />
          </div>

          <div className="mt-5">
            <p className="mb-2 text-[13px] font-medium text-ink-2">Build status</p>
            <StatusPicker value={set.status} onChange={(s) => void updateSet(set.id, { status: s })} />
          </div>

          {summary.required > 0 && (
            <Link to={`/build/${set.id}`} className="mt-4 block rounded-xl bg-surface p-4 ring-1 ring-line transition-shadow hover:shadow-raised">
              <div className="mb-2 flex items-center justify-between text-[13px]">
                <span className="font-medium text-ink">Rebuild progress</span>
                <span className="tabular text-muted">
                  {formatNumber(summary.found)} / {formatNumber(summary.required)} found
                  {summary.missing > 0 && ` · ${formatNumber(summary.missing)} missing`}
                </span>
              </div>
              <ProgressBar value={summary.percent} missing={(summary.missing / summary.required) * 100} />
            </Link>
          )}

          <div className="mt-5 flex flex-wrap gap-2">
            <LinkButton to={`/build/${set.id}`} icon={<Hammer className="size-4" />}>
              Open in Build Studio
            </LinkButton>
            <Button variant="secondary" icon={<PencilLine className="size-4" />} onClick={() => setEditOpen(true)}>
              Edit
            </Button>
            {set.rebrickableUrl && (
              <a
                href={set.rebrickableUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm font-medium text-ink-2 hover:bg-sunken"
              >
                Rebrickable <ExternalLink className="size-3.5" />
              </a>
            )}
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => void remove()} className="sm:ml-auto">
              Remove
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-8 mb-4">
        <SegmentedControl<Tab>
          value={tab}
          onChange={(t) => {
            setTab(t)
            setLimit(PAGE)
          }}
          ariaLabel="Set sections"
          options={[
            { value: 'overview', label: 'Notes & booklet' },
            { value: 'parts', label: 'Parts inventory', count: parts.length },
            { value: 'missing', label: 'Missing parts', count: missing.length },
          ]}
        />
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Personal notes</h2>
              <span className="text-[12px] text-muted" aria-live="polite">
                {notesState === 'saving' ? 'Saving…' : notesState === 'saved' ? 'Saved' : ''}
              </span>
            </div>
            <Textarea
              aria-label="Personal notes"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value)
                setNotesState('saving')
                saveNotes(e.target.value)
              }}
              placeholder="Storage box, condition, stickers applied, what's left to find…"
              className="[&_textarea]:min-h-40"
            />
          </Card>
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Instruction booklet</h2>
              {bookletUrl && (
                <div className="flex gap-1">
                  <IconButton label="Replace booklet photo" size="sm" onClick={() => bookletInput.current?.click()}>
                    <RefreshCw className="size-4" />
                  </IconButton>
                  <IconButton label="Remove booklet photo" size="sm" onClick={() => void removeBooklet()}>
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
              )}
            </div>
            {bookletUrl ? (
              <button type="button" onClick={() => setBookletOpen(true)} className="block w-full overflow-hidden rounded-xl bg-sunken ring-1 ring-line">
                <img src={bookletUrl} alt="Instruction booklet" className="max-h-72 w-full object-contain" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => bookletInput.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong py-10 text-[13px] text-muted transition-colors hover:border-ink/30 hover:text-ink"
              >
                <ImagePlus className="size-6" />
                Add a photo of the booklet
              </button>
            )}
            <input
              ref={bookletInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void replaceBooklet(f)
              }}
            />
          </Card>
        </div>
      )}

      {tab !== 'overview' && (
        <Card className="overflow-hidden">
          {set.partsStatus === 'loading' ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
              <Loader2 className="size-4 animate-spin" /> Downloading parts list from Rebrickable…
            </div>
          ) : parts.length === 0 ? (
            <EmptyState
              icon={set.partsStatus === 'error' ? <TriangleAlert /> : <Shapes />}
              title={set.partsStatus === 'error' ? 'Parts list could not be downloaded' : 'No parts list yet'}
              description={
                set.partsStatus === 'error'
                  ? set.partsError
                  : canFetch
                    ? "Download the official parts list from Rebrickable, or add parts by hand. These are the parts the set requires — you'll confirm which ones you have while rebuilding."
                    : 'Add the parts this set requires by hand, or connect Rebrickable in Settings to download the official list.'
              }
              actions={
                <>
                  {canFetch && (
                    <Button icon={<Download className="size-4" />} onClick={() => void fetchParts()}>
                      {set.partsStatus === 'error' ? 'Try again' : 'Download parts list'}
                    </Button>
                  )}
                  {!settings.rebrickableApiKey && (
                    <LinkButton to="/settings" variant="secondary">
                      Connect Rebrickable
                    </LinkButton>
                  )}
                  <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setPartFormOpen(true)}>
                    Add part manually
                  </Button>
                </>
              }
            />
          ) : tab === 'missing' && missing.length === 0 ? (
            <EmptyState
              icon={<Check />}
              title="No missing parts recorded"
              description="When you can't find a piece in Build Studio, mark it as missing and it shows up here."
              actions={<LinkButton to={`/build/${set.id}`}>Open Build Studio</LinkButton>}
            />
          ) : (
            <>
              <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center sm:p-4">
                <Input
                  aria-label="Search parts"
                  type="search"
                  placeholder="Search parts, numbers or colours"
                  value={partQuery}
                  onChange={(e) => setPartQuery(e.target.value)}
                  leading={<Search />}
                  className="flex-1"
                />
                <div className="flex flex-wrap gap-2">
                  {tab === 'missing' ? (
                    <>
                      <Button variant="secondary" size="sm" icon={<ClipboardCopy className="size-3.5" />} onClick={() => void copyMissing()}>
                        Copy list
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Download className="size-3.5" />}
                        onClick={() =>
                          downloadBlob(
                            new Blob([missingPartsCsv(parts, progress)], { type: 'text/csv' }),
                            `brickvault-missing-${set.setNum}.csv`,
                          )
                        }
                      >
                        CSV
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="secondary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setPartFormOpen(true)}>
                        Add part
                      </Button>
                      {canFetch && set.source === 'rebrickable' && (
                        <Button variant="ghost" size="sm" icon={<RefreshCw className="size-3.5" />} onClick={() => void fetchParts()}>
                          Refresh
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
              <p className="border-b border-line bg-canvas/60 px-4 py-2 text-[12px] text-muted">
                {tab === 'missing'
                  ? `${formatNumber(summary.missing)} pieces across ${missing.length} lots are marked missing.`
                  : `${formatNumber(summary.required)} required pieces in ${parts.filter((p) => !p.isSpare).length} lots. Required parts are what the set needs — not what you own. Track what you've found in Build Studio.`}
              </p>
              <ul className="divide-y divide-line">
                {visibleParts.slice(0, limit).map((p) => (
                  <li key={p.key}>
                    <PartRow
                      part={p}
                      progress={partProgress(progress, p.key)}
                      trailing={
                        tab === 'parts' && set.source === 'manual' ? (
                          <IconButton label={`Remove ${p.name}`} size="sm" onClick={() => void removePart(p)}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        ) : undefined
                      }
                    />
                  </li>
                ))}
              </ul>
              {visibleParts.length === 0 && <p className="py-10 text-center text-sm text-muted">No parts match “{partQuery}”.</p>}
              {visibleParts.length > limit && (
                <div className="border-t border-line p-3 text-center">
                  <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE)}>
                    Show more ({formatNumber(visibleParts.length - limit)} remaining)
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>
      )}

      <p className="mt-6 flex items-center gap-1.5 text-[12px] text-subtle">
        <BookOpen className="size-3.5" /> Status: {STATUS_META[set.status].label} · Last updated {formatDate(set.updatedAt)}
      </p>

      <SetFormModal open={editOpen} onClose={() => setEditOpen(false)} set={set} />
      <PartFormModal
        open={partFormOpen}
        onClose={() => setPartFormOpen(false)}
        title="Add a required part"
        description={`Add a part that ${set.name} needs.`}
        submitLabel="Add part"
        allowSpare
        onSubmit={async (v) => {
          const key = partKey(v.partNum, v.colorId ?? null, v.isSpare)
          const existing = parts.find((p) => p.key === key && p.colorName === v.colorName)
          const next = existing
            ? parts.map((p) => (p === existing ? { ...p, quantity: p.quantity + v.quantity } : p))
            : [
                ...parts,
                {
                  key: v.colorId === null ? `${key}|${v.colorName.toLowerCase()}` : key,
                  partNum: v.partNum,
                  name: v.name,
                  colorId: v.colorId,
                  colorName: v.colorName,
                  colorRgb: v.colorRgb,
                  quantity: v.quantity,
                  isSpare: v.isSpare,
                  category: v.category,
                },
              ]
          await setParts(set.id, next)
          setTab('parts')
          toast({ title: existing ? 'Quantity updated' : 'Part added' })
        }}
      />
      <Modal open={bookletOpen} onClose={() => setBookletOpen(false)} title="Instruction booklet" size="xl">
        {bookletUrl && <img src={bookletUrl} alt="Instruction booklet" className="mx-auto max-h-[75vh] rounded-lg object-contain" />}
      </Modal>
    </div>
  )
}
