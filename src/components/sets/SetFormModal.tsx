import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input, Label, Textarea } from '../ui/Field'
import { StatusPicker } from './StatusPicker'
import { useCollection } from '../../store/CollectionContext'
import { useToast } from '../ui/Toast'
import { useImageUrl } from '../../hooks/useImageUrl'
import { cleanSetNumber, validateSetNumber, withDefaultVariant } from '../../lib/setNumber'
import { compressForStorage } from '../../lib/imageProcessing'
import type { BuildStatus, LegoSet } from '../../types'

export interface SetFormInitial {
  setNum?: string
  name?: string
  theme?: string
  year?: number
  numParts?: number
  status?: BuildStatus
  notes?: string
  bookletBlob?: Blob | null
}

type PhotoState = { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; blob: Blob; url: string }

function PhotoField({
  label,
  existingId,
  state,
  onChange,
}: {
  label: string
  existingId?: string
  state: PhotoState
  onChange: (s: PhotoState) => void
}) {
  const existingUrl = useImageUrl(state.kind === 'keep' ? existingId : null)
  const inputRef = useRef<HTMLInputElement>(null)
  const preview = state.kind === 'new' ? state.url : existingUrl
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-sunken ring-1 ring-line">
          {preview ? (
            <img src={preview} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="size-5 text-subtle" aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
            {preview ? 'Replace' : 'Add photo'}
          </Button>
          {preview && (
            <Button variant="ghost" size="sm" icon={<Trash2 className="size-3.5" />} onClick={() => onChange({ kind: 'remove' })}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) onChange({ kind: 'new', blob: f, url: URL.createObjectURL(f) })
          }}
        />
      </div>
    </div>
  )
}

export function SetFormModal({
  open,
  onClose,
  set,
  initial,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  /** Edit mode when provided. */
  set?: LegoSet
  initial?: SetFormInitial
  onSaved?: (set: LegoSet) => void
}) {
  const { collection, addSet, updateSet, setSetImage } = useCollection()
  const toast = useToast()
  const editing = Boolean(set)

  const [setNum, setSetNum] = useState('')
  const [name, setName] = useState('')
  const [theme, setTheme] = useState('')
  const [year, setYear] = useState('')
  const [numParts, setNumParts] = useState('')
  const [status, setStatus] = useState<BuildStatus>('not_started')
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState<PhotoState>({ kind: 'keep' })
  const [booklet, setBooklet] = useState<PhotoState>({ kind: 'keep' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setSetNum(set?.setNum ?? initial?.setNum ?? '')
    setName(set?.name ?? initial?.name ?? '')
    setTheme(set?.theme ?? initial?.theme ?? '')
    setYear(String(set?.year ?? initial?.year ?? ''))
    setNumParts(String(set?.numParts ?? initial?.numParts ?? ''))
    setStatus(set?.status ?? initial?.status ?? 'not_started')
    setNotes(set?.notes ?? initial?.notes ?? '')
    setPhoto({ kind: 'keep' })
    setBooklet(
      initial?.bookletBlob
        ? { kind: 'new', blob: initial.bookletBlob, url: URL.createObjectURL(initial.bookletBlob) }
        : { kind: 'keep' },
    )
    setErrors({})
  }, [open, set, initial])

  const themes = useMemo(
    () => [...new Set(collection.sets.map((s) => s.theme).filter((t) => t && t !== 'Unknown theme'))].sort(),
    [collection.sets],
  )

  const validate = () => {
    const e: Record<string, string> = {}
    const v = validateSetNumber(setNum)
    if (!v.ok) e.setNum = v.message!
    if (!name.trim()) e.name = 'Give the set a name.'
    if (year) {
      const y = Number(year)
      if (!Number.isInteger(y) || y < 1949 || y > new Date().getFullYear() + 2) e.year = 'Enter a year between 1949 and today.'
    }
    if (numParts) {
      const n = Number(numParts)
      if (!Number.isInteger(n) || n < 0 || n > 100000) e.numParts = 'Enter a whole number of pieces.'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (ev: FormEvent) => {
    ev.preventDefault()
    if (!validate()) return
    setSaving(true)
    try {
      const cleanNum = cleanSetNumber(setNum)
      const normalized = /^\d+$/.test(cleanNum) ? withDefaultVariant(cleanNum) : cleanNum
      const fields = {
        setNum: normalized,
        name: name.trim(),
        theme: theme.trim() || 'Unknown theme',
        year: year ? Number(year) : undefined,
        numParts: numParts ? Number(numParts) : 0,
        status,
        notes,
      }
      const photoBlob = photo.kind === 'new' ? await compressForStorage(photo.blob) : null
      const bookletBlob = booklet.kind === 'new' ? await compressForStorage(booklet.blob) : null
      let saved: LegoSet
      if (set) {
        await updateSet(set.id, fields)
        if (photo.kind === 'remove' || photoBlob) await setSetImage(set.id, 'image', photoBlob)
        if (booklet.kind === 'remove' || bookletBlob) await setSetImage(set.id, 'booklet', bookletBlob)
        saved = { ...set, ...fields }
        toast({ title: 'Set updated' })
      } else {
        saved = await addSet({ ...fields, source: 'manual' }, { image: photoBlob, booklet: bookletBlob })
        toast({ title: 'Added to your collection', description: fields.name })
      }
      onSaved?.(saved)
      onClose()
    } catch (err) {
      console.error(err)
      toast({ title: 'Could not save the set', description: 'Your browser storage may be full or unavailable.', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Edit set details' : 'Add a set manually'}
      description={
        editing ? undefined : 'Use this when Rebrickable is not configured or does not know the set. You can add parts afterwards.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="set-form" loading={saving}>
            {editing ? 'Save changes' : 'Add to collection'}
          </Button>
        </>
      }
    >
      <form id="set-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Input
          label="Set number"
          value={setNum}
          onChange={(e) => setSetNum(e.target.value)}
          placeholder="e.g. 10294"
          inputMode="text"
          autoComplete="off"
          error={errors.setNum}
          className="sm:col-span-1"
          data-autofocus={!editing && !initial?.setNum ? true : undefined}
        />
        <Input
          label="Release year"
          hint="Optional"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          inputMode="numeric"
          placeholder="e.g. 2021"
          error={errors.year}
        />
        <Input
          label="Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Titanic"
          error={errors.name}
          className="sm:col-span-2"
          data-autofocus={initial?.setNum && !editing ? true : undefined}
        />
        <div>
          <Input
            label="Theme"
            hint="Optional"
            value={theme}
            onChange={(e) => setTheme(e.target.value)}
            placeholder="e.g. Icons"
            list="theme-options"
          />
          <datalist id="theme-options">
            {themes.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <Input
          label="Piece count"
          hint="Optional"
          value={numParts}
          onChange={(e) => setNumParts(e.target.value)}
          inputMode="numeric"
          placeholder="e.g. 9090"
          error={errors.numParts}
        />
        <div className="sm:col-span-2">
          <Label>Build status</Label>
          <StatusPicker value={status} onChange={setStatus} />
        </div>
        <PhotoField label="Set photo" existingId={set?.imageId} state={photo} onChange={setPhoto} />
        <PhotoField label="Instruction booklet photo" existingId={set?.bookletImageId} state={booklet} onChange={setBooklet} />
        <Textarea
          label="Notes"
          hint="Optional"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Where the pieces are stored, condition, missing stickers…"
          className="sm:col-span-2"
        />
      </form>
    </Modal>
  )
}
