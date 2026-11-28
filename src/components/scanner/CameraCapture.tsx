import { useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw, SwitchCamera } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'

/** Live camera capture via getUserMedia (desktop webcams and mobile browsers). */
export function CameraCapture({
  open,
  onClose,
  onCapture,
}: {
  open: boolean
  onClose: () => void
  onCapture: (blob: Blob) => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setReady(false)
    setError(null)
    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        streamRef.current = stream
        const v = videoRef.current
        if (v) {
          v.srcObject = stream
          await v.play().catch(() => {})
          setReady(true)
        }
      } catch (err) {
        const name = (err as DOMException)?.name
        setError(
          name === 'NotAllowedError'
            ? 'Camera access was blocked. Allow camera access in your browser settings, or upload a photo instead.'
            : name === 'NotFoundError' || name === 'OverconstrainedError'
              ? 'No camera was found on this device. Upload a photo instead.'
              : 'The camera could not be started. Upload a photo instead.',
        )
      }
    }
    void start()
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [open, facing, attempt])

  const capture = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas')
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob(
      (b) => {
        if (b) {
          onCapture(b)
          onClose()
        }
      },
      'image/jpeg',
      0.92,
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Photograph the booklet"
      description="Fill the frame with the cover and make sure the set number is sharp and well lit."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={<Camera className="size-4" />} onClick={capture} disabled={!ready}>
            Take photo
          </Button>
        </>
      }
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-ink">
        <video ref={videoRef} playsInline muted className="h-full w-full object-contain" />
        {!ready && !error && (
          <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">Starting camera…</div>
        )}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/85">
            <p>{error}</p>
            <Button variant="secondary" size="sm" icon={<RefreshCw className="size-3.5" />} onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </div>
        )}
        {ready && (
          <>
            <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-white/40" aria-hidden />
            <button
              type="button"
              onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
              className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60"
              aria-label="Switch camera"
            >
              <SwitchCamera className="size-5" />
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
