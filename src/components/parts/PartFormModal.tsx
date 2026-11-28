import { useEffect, useState, type FormEvent } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input, Select } from '../ui/Field'
import { COMMON_COLORS, PART_CATEGORIES } from '../../lib/colors'

export interface PartFormValues {
  partNum: string
  name: string
  colorId: number | null
  colorName: string
  colorRgb?: string
  category: string
  quantity: number
  isSpare: boolean
}

/** Form for adding a part by hand (to a set's required list, or as a loose owned part). */
export function PartFormModal({
  open,
  onClose,
  onSubmit,
  title,
  description,
  submitLabel,
  allowSpare = false,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (v: PartFormValues) => Promise<void> | void
  title: string
  description?: string
  submitLabel: string
  allowSpare?: boolean
}) {
  const [partNum, setPartNum] = useState('')
  const [name, setName] = useState('')
  const [colorId, setColorId] = useState<string>('0')
  const [otherColor, setOtherColor] = useState('')
  const [category, setCategory] = useState('Bricks')
  const [quantity, setQuantity] = useState('1')
  const [isSpare, setIsSpare] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setPartNum('')
      setName('')
      setColorId('0')
      setOtherColor('')
      setCategory('Bricks')
      setQuantity('1')
      setIsSpare(false)
      setErrors({})
    }
  }, [open])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    const pn = partNum.trim()
    if (!pn) errs.partNum = 'Enter the part number (printed on most parts, e.g. 3001).'
    else if (!/^[a-z0-9.\-_]{1,30}$/i.test(pn)) errs.partNum = 'Use letters, digits, dots or dashes only.'
    const q = Number(quantity)
    if (!Number.isInteger(q) || q < 1 || q > 9999) errs.quantity = 'Enter a quantity between 1 and 9999.'
    if (colorId === 'other' && !otherColor.trim()) errs.color = 'Name the colour.'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const color = COMMON_COLORS.find((c) => String(c.id) === colorId)
    setSaving(true)
    try {
      await onSubmit({
        partNum: pn,
        name: name.trim() || `Part ${pn}`,
        colorId: color ? color.id : null,
        colorName: color ? color.name : otherColor.trim(),
        colorRgb: color?.rgb,
        category,
        quantity: q,
        isSpare,
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="part-form" loading={saving}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="part-form" onSubmit={(e) => void submit(e)} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Input label="Part number" value={partNum} onChange={(e) => setPartNum(e.target.value)} placeholder="e.g. 3001" error={errors.partNum} data-autofocus />
        <Input
          label="Quantity"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          inputMode="numeric"
          error={errors.quantity}
        />
        <Input label="Description" hint="Optional" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Brick 2 x 4" className="sm:col-span-2" />
        <Select label="Colour" value={colorId} onChange={(e) => setColorId(e.target.value)} error={colorId !== 'other' ? errors.color : undefined}>
          {COMMON_COLORS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value="other">Other colour…</option>
        </Select>
        <Select label="Part type" value={category} onChange={(e) => setCategory(e.target.value)}>
          {PART_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        {colorId === 'other' && (
          <Input label="Colour name" value={otherColor} onChange={(e) => setOtherColor(e.target.value)} error={errors.color} className="sm:col-span-2" />
        )}
        {allowSpare && (
          <label className="flex items-center gap-2.5 text-[13.5px] text-ink-2 sm:col-span-2">
            <input type="checkbox" checked={isSpare} onChange={(e) => setIsSpare(e.target.checked)} className="size-4 accent-ink" />
            This is a spare part (not counted towards progress)
          </label>
        )}
      </form>
    </Modal>
  )
}
