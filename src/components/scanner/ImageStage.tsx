import { useRef, useState, type PointerEvent } from 'react'
import { cn } from '../../lib/cn'
import type { CropRect } from '../../lib/imageProcessing'

/**
 * Shows the (rotated) photo. In select mode the user drags a rectangle around
 * the set number so OCR focuses on that area.
 */
export function ImageStage({
  src,
  crop,
  onCropChange,
  selecting,
  scanning,
}: {
  src: string
  crop: CropRect | null
  onCropChange: (c: CropRect | null) => void
  selecting: boolean
  scanning?: boolean
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const [draft, setDraft] = useState<CropRect | null>(null)

  const point = (e: PointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    }
  }

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!selecting) return
    e.preventDefault()
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    start.current = point(e)
    setDraft({ ...start.current, w: 0, h: 0 })
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!selecting || !start.current) return
    const p = point(e)
    const s = start.current
    setDraft({ x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) })
  }
  const onUp = () => {
    if (!selecting || !start.current) return
    start.current = null
    if (draft && draft.w > 0.03 && draft.h > 0.02) onCropChange(draft)
    setDraft(null)
  }

  const shown = draft ?? crop

  return (
    <div className="flex items-center justify-center rounded-xl bg-[repeating-conic-gradient(var(--color-sunken)_0_25%,var(--color-canvas)_0_50%)] bg-[length:16px_16px] p-2">
      <div
        ref={boxRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className={cn('relative inline-block max-w-full overflow-hidden rounded-lg select-none', selecting && 'cursor-crosshair touch-none')}
      >
        <img src={src} alt="Instruction booklet" draggable={false} className="block max-h-[56vh] w-auto max-w-full" />
        {shown && (
          <div
            className="pointer-events-none absolute rounded-[4px] border-2 border-brick-yellow shadow-[0_0_0_9999px_rgb(24_25_28/0.5)]"
            style={{ left: `${shown.x * 100}%`, top: `${shown.y * 100}%`, width: `${shown.w * 100}%`, height: `${shown.h * 100}%` }}
          />
        )}
        {scanning && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
            <div className="absolute inset-x-0 h-16 animate-[scan_1.6s_ease-in-out_infinite_alternate] bg-gradient-to-b from-transparent via-brick-yellow/35 to-transparent" />
          </div>
        )}
        {selecting && !shown && (
          <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
            <span className="rounded-full bg-ink/80 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur">
              Drag around the set number
            </span>
          </div>
        )}
      </div>
      <style>{`@keyframes scan { from { top: -10%; } to { top: 90%; } }`}</style>
    </div>
  )
}
