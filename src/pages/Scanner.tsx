import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Crop,
  ExternalLink,
  Hammer,
  ImageUp,
  KeyRound,
  Lightbulb,
  PencilLine,
  RotateCcw,
  RotateCw,
  ScanLine,
  Search,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button, IconButton, LinkButton } from '../components/ui/Button'
import { Input, Toggle } from '../components/ui/Field'
import { ProgressBar } from '../components/ui/Progress'
import { useToast } from '../components/ui/Toast'
import { ImageStage } from '../components/scanner/ImageStage'
import { CameraCapture } from '../components/scanner/CameraCapture'
import { SetFormModal, type SetFormInitial } from '../components/sets/SetFormModal'
import { useCollection } from '../store/CollectionContext'
import { updateSettings, useSettings } from '../lib/settings'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { cn } from '../lib/cn'
import { formatNumber } from '../lib/format'
import { displaySetNumber, validateSetNumber } from '../lib/setNumber'
import { recognizeSetNumbers, type OcrProgress, type OcrResult } from '../lib/ocr'
import {
  canvasToBlob,
  compressForStorage,
  loadImage,
  preprocess,
  renderSource,
  type CropRect,
  type Rotation,
} from '../lib/imageProcessing'
import { describeError, findSetsByNumber, RebrickableError, type RemoteSet } from '../lib/rebrickable'
import type { LegoSet } from '../types'

interface Photo {
  blob: Blob
  source: ImageBitmap | HTMLImageElement
}

type OcrState =
  | { status: 'idle' }
  | { status: 'running'; progress: OcrProgress }
  | { status: 'done'; result: OcrResult }
  | { status: 'error'; message: string }

type LookupState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'done'; query: string; results: RemoteSet[] }
  | { status: 'error'; query: string; kind: RebrickableError['kind'] | 'unknown'; message: string }

function isTouchDevice() {
  return window.matchMedia?.('(pointer: coarse)').matches ?? false
}

function Step({ n, label, state }: { n: number; label: string; state: 'done' | 'current' | 'todo' }) {
  return (
    <li className="flex items-center gap-2">
      <span
        className={cn(
          'flex size-6 items-center justify-center rounded-full text-[12px] font-semibold transition-colors',
          state === 'done' && 'bg-brick-green text-white',
          state === 'current' && 'bg-ink text-white',
          state === 'todo' && 'bg-sunken text-subtle',
        )}
      >
        {state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : n}
      </span>
      <span className={cn('text-[13px] font-medium', state === 'todo' ? 'text-subtle' : 'text-ink')}>{label}</span>
    </li>
  )
}

export function Scanner() {
  const settings = useSettings()
  const online = useOnlineStatus()
  const toast = useToast()
  const navigate = useNavigate()
  const { collection, addSet, loadPartsFromRebrickable } = useCollection()

  const fileInput = useRef<HTMLInputElement>(null)
  const captureInput = useRef<HTMLInputElement>(null)
  const numberInput = useRef<HTMLInputElement>(null)

  const [photo, setPhoto] = useState<Photo | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [rotation, setRotation] = useState<Rotation>(0)
  const [crop, setCrop] = useState<CropRect | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [showEnhanced, setShowEnhanced] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  const [ocr, setOcr] = useState<OcrState>({ status: 'idle' })
  const [scanDirty, setScanDirty] = useState(false)
  const [number, setNumber] = useState('')
  const [numberError, setNumberError] = useState<string | null>(null)
  const [lookup, setLookup] = useState<LookupState>({ status: 'idle' })
  const [selected, setSelected] = useState<string | null>(null)
  const [saveBooklet, setSaveBooklet] = useState(settings.saveBookletPhotos)
  const [fetchParts, setFetchParts] = useState(true)
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState<LegoSet | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualInitial, setManualInitial] = useState<SetFormInitial | undefined>()

  const ocrRun = useRef(0)
  const lookupAbort = useRef<AbortController | null>(null)

  // Preview of the rotated photo (optionally showing the OCR-enhanced version).
  useEffect(() => {
    if (!photo) {
      setPreviewUrl(null)
      return
    }
    let url: string | null = null
    let cancelled = false
    const canvas = renderSource(photo.source, { rotation, minLong: 1, maxLong: 1400 })
    const shown = showEnhanced ? preprocess(canvas, 'binary') : canvas
    void canvasToBlob(shown, 'image/jpeg', 0.85).then((b) => {
      if (cancelled) return
      url = URL.createObjectURL(b)
      setPreviewUrl(url)
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [photo, rotation, showEnhanced])

  const runOcr = useCallback(
    async (p: Photo, rot: Rotation, area: CropRect | null, thorough: boolean) => {
      const run = ++ocrRun.current
      setScanDirty(false)
      setOcr({ status: 'running', progress: { stage: 'loading', progress: 0, message: 'Preparing image…' } })
      try {
        const base = renderSource(p.source, { rotation: rot, crop: area, minLong: area ? 1400 : 1200, maxLong: 2000 })
        const result = await recognizeSetNumbers(base, {
          thorough,
          onProgress: (progress) => run === ocrRun.current && setOcr({ status: 'running', progress }),
        })
        if (run !== ocrRun.current) return
        setOcr({ status: 'done', result })
        if (result.candidates[0]) {
          setNumber(result.candidates[0].value)
          setNumberError(null)
        }
      } catch (err) {
        if (run !== ocrRun.current) return
        console.error(err)
        setOcr({
          status: 'error',
          message: navigator.onLine
            ? 'Text recognition failed to start. Reload the page and try again, or enter the number manually.'
            : 'The OCR engine has not been downloaded yet and you are offline. Connect once to download it, or enter the number manually.',
        })
      }
    },
    [],
  )

  const resetFlow = () => {
    ocrRun.current++
    lookupAbort.current?.abort()
    setOcr({ status: 'idle' })
    setLookup({ status: 'idle' })
    setSelected(null)
    setAdded(null)
    setNumber('')
    setNumberError(null)
  }

  const acceptFile = async (file: Blob) => {
    setPhotoError(null)
    if (file.type && !file.type.startsWith('image/')) {
      setPhotoError('That file is not an image. Choose a JPG, PNG, WebP or HEIC photo.')
      return
    }
    try {
      const source = await loadImage(file)
      const p = { blob: file, source }
      resetFlow()
      setPhoto(p)
      setRotation(0)
      setCrop(null)
      setSelecting(false)
      setShowEnhanced(false)
      if (settings.ocrAutoRun) void runOcr(p, 0, null, settings.ocrThorough)
    } catch {
      setPhotoError('This image could not be opened. Try a different photo or format.')
    }
  }

  const takePhoto = () => {
    if (isTouchDevice() || !navigator.mediaDevices?.getUserMedia) captureInput.current?.click()
    else setCameraOpen(true)
  }

  const clearPhoto = () => {
    resetFlow()
    setPhoto(null)
    setCrop(null)
    setSelecting(false)
  }

  const rotate = (dir: 1 | -1) => {
    setRotation((r) => (((r + dir * 90 + 360) % 360) as Rotation))
    setCrop(null)
    setScanDirty(true)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const f = e.dataTransfer.files?.[0]
    if (f) void acceptFile(f)
  }

  const findSet = async (e?: FormEvent, override?: string) => {
    e?.preventDefault()
    const v = validateSetNumber(override ?? number)
    if (!v.ok) {
      setNumberError(v.message!)
      numberInput.current?.focus()
      return
    }
    setNumberError(null)
    setNumber(v.value)
    setAdded(null)
    setSelected(null)
    lookupAbort.current?.abort()
    const ctrl = new AbortController()
    lookupAbort.current = ctrl
    setLookup({ status: 'loading', query: v.value })
    try {
      const results = await findSetsByNumber(settings.rebrickableApiKey, v.value, ctrl.signal)
      if (ctrl.signal.aborted) return
      setLookup({ status: 'done', query: v.value, results })
      setSelected(results[0]?.setNum ?? null)
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setLookup({
        status: 'error',
        query: v.value,
        kind: err instanceof RebrickableError ? err.kind : 'unknown',
        message: describeError(err),
      })
    }
  }

  const bookletForStorage = async () => (photo ? compressForStorage(photo.blob, 1600, rotation) : null)

  const addSelected = async () => {
    if (lookup.status !== 'done' || !selected) return
    const remote = lookup.results.find((r) => r.setNum === selected)
    if (!remote) return
    setAdding(true)
    try {
      const booklet = saveBooklet ? await bookletForStorage() : null
      const set = await addSet(
        {
          setNum: remote.setNum,
          name: remote.name,
          theme: remote.theme,
          themeId: remote.themeId,
          year: remote.year,
          numParts: remote.numParts,
          imageUrl: remote.imageUrl,
          rebrickableUrl: remote.url,
          status: 'not_started',
          notes: '',
          source: 'rebrickable',
        },
        { booklet },
      )
      setAdded(set)
      toast({ title: 'Added to your collection', description: remote.name })
      if (fetchParts) {
        loadPartsFromRebrickable(set.id).catch((err) =>
          toast({ title: 'Parts list could not be downloaded', description: describeError(err), tone: 'error' }),
        )
      }
    } catch (err) {
      console.error(err)
      toast({ title: 'Could not save the set', description: 'Browser storage may be full or blocked.', tone: 'error' })
    } finally {
      setAdding(false)
    }
  }

  const openManual = async () => {
    const booklet = saveBooklet ? await bookletForStorage().catch(() => null) : null
    const n = lookup.status !== 'idle' ? lookup.query : number
    setManualInitial({ setNum: validateSetNumber(n).ok ? n : '', bookletBlob: booklet })
    setManualOpen(true)
  }

  const scanAnother = () => {
    clearPhoto()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const owned = useMemo(() => {
    const map = new Map<string, LegoSet[]>()
    for (const s of collection.sets) map.set(s.setNum, [...(map.get(s.setNum) ?? []), s])
    return map
  }, [collection.sets])

  const step = added ? 3 : lookup.status === 'done' ? 3 : photo || number ? 2 : 1
  const candidates = ocr.status === 'done' ? ocr.result.candidates : []
  const hasKey = settings.rebrickableApiKey.trim().length > 0

  return (
    <div>
      <PageHeader
        eyebrow="Manual Scanner"
        title="Identify a set from its booklet"
        subtitle="Photograph the instruction booklet cover. BrickVault reads the set number on this device, then you confirm the match before anything is saved."
      />

      <ol className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Steps">
        <Step n={1} label="Photo" state={step > 1 ? 'done' : 'current'} />
        <span className="hidden h-px w-8 bg-line-strong sm:block" aria-hidden />
        <Step n={2} label="Detect number" state={step > 2 ? 'done' : step === 2 ? 'current' : 'todo'} />
        <span className="hidden h-px w-8 bg-line-strong sm:block" aria-hidden />
        <Step n={3} label="Confirm & add" state={added ? 'done' : step === 3 ? 'current' : 'todo'} />
      </ol>

      {!hasKey && (
        <div className="mb-5 flex flex-col gap-3 rounded-xl bg-blue-50 p-4 ring-1 ring-blue-200 ring-inset sm:flex-row sm:items-center">
          <KeyRound className="size-5 shrink-0 text-brick-blue" />
          <p className="flex-1 text-[13.5px] text-blue-950">
            <span className="font-semibold">Rebrickable isn't connected yet.</span> Reading the set number works without it,
            but looking up the set's name, image and parts needs your free Rebrickable API key. You can always add sets
            manually.
          </p>
          <LinkButton to="/settings" variant="secondary" size="sm">
            Set up Rebrickable
          </LinkButton>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* ---------------- Left: photo ---------------- */}
        <Card className="overflow-hidden lg:sticky lg:top-6 lg:self-start">
          {!photo ? (
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={cn(
                'm-3 flex min-h-[340px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors',
                dragOver ? 'border-brick-blue bg-blue-50/60' : 'border-line-strong bg-canvas/60',
              )}
            >
              <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brick-red text-white shadow-raised">
                <ScanLine className="size-7" />
              </div>
              <h2 className="text-lg font-semibold tracking-tight">Add a booklet photo</h2>
              <p className="mt-1 max-w-xs text-sm text-muted">
                Take a photo with your camera or upload one. You can also drop an image here.
              </p>
              <div className="mt-6 flex w-full max-w-xs flex-col gap-2 sm:max-w-none sm:flex-row sm:justify-center">
                <Button size="lg" icon={<Camera className="size-[18px]" />} onClick={takePhoto}>
                  Take photo
                </Button>
                <Button size="lg" variant="secondary" icon={<ImageUp className="size-[18px]" />} onClick={() => fileInput.current?.click()}>
                  Upload image
                </Button>
              </div>
              {photoError && (
                <p role="alert" className="mt-4 text-sm text-brick-red">
                  {photoError}
                </p>
              )}
            </div>
          ) : (
            <div className="p-3">
              {previewUrl ? (
                <ImageStage
                  src={previewUrl}
                  crop={crop}
                  selecting={selecting}
                  scanning={ocr.status === 'running'}
                  onCropChange={(c) => {
                    setCrop(c)
                    setSelecting(false)
                    setScanDirty(true)
                  }}
                />
              ) : (
                <div className="aspect-[4/3] animate-pulse rounded-xl bg-sunken" />
              )}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <IconButton label="Rotate left" variant="soft" onClick={() => rotate(-1)}>
                  <RotateCcw className="size-[18px]" />
                </IconButton>
                <IconButton label="Rotate right" variant="soft" onClick={() => rotate(1)}>
                  <RotateCw className="size-[18px]" />
                </IconButton>
                <Button
                  variant={selecting ? 'primary' : 'soft'}
                  icon={<Crop className="size-4" />}
                  onClick={() => (crop && !selecting ? (setCrop(null), setScanDirty(true)) : setSelecting((s) => !s))}
                >
                  {crop && !selecting ? 'Clear area' : selecting ? 'Cancel select' : 'Select area'}
                </Button>
                <Button
                  variant={showEnhanced ? 'primary' : 'soft'}
                  icon={<Sparkles className="size-4" />}
                  onClick={() => setShowEnhanced((v) => !v)}
                  aria-pressed={showEnhanced}
                >
                  Enhanced
                </Button>
                <div className="ml-auto flex gap-1.5">
                  <IconButton label="Choose another photo" variant="soft" onClick={() => fileInput.current?.click()}>
                    <ImageUp className="size-[18px]" />
                  </IconButton>
                  <IconButton label="Remove photo" variant="soft" onClick={clearPhoto}>
                    <X className="size-[18px]" />
                  </IconButton>
                </div>
              </div>
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void acceptFile(f)
            }}
          />
          <input
            ref={captureInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void acceptFile(f)
            }}
          />
        </Card>

        {/* ---------------- Right: detection + lookup ---------------- */}
        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold tracking-tight">Set number</h2>
              {photo && ocr.status !== 'running' && (
                <Button
                  size="sm"
                  variant={scanDirty || ocr.status === 'idle' ? 'primary' : 'secondary'}
                  icon={<ScanLine className="size-3.5" />}
                  onClick={() => void runOcr(photo, rotation, crop, settings.ocrThorough)}
                >
                  {ocr.status === 'idle' ? 'Read number' : 'Scan again'}
                </Button>
              )}
            </div>

            {ocr.status === 'running' && (
              <div className="mb-4 rounded-xl bg-canvas p-4 ring-1 ring-line ring-inset" aria-live="polite">
                <div className="mb-2 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-ink">{ocr.progress.message}</span>
                  <span className="tabular text-muted">{Math.round(ocr.progress.progress * 100)}%</span>
                </div>
                <ProgressBar value={ocr.progress.progress * 100} tone="ink" label="Text recognition progress" />
                {ocr.progress.stage === 'loading' && !online && (
                  <p className="mt-2 text-[12px] text-amber-800">You're offline — this only works if the OCR engine was downloaded before.</p>
                )}
              </div>
            )}

            {ocr.status === 'error' && (
              <div role="alert" className="mb-4 flex gap-3 rounded-xl bg-red-50 p-4 text-[13.5px] text-red-900 ring-1 ring-red-200 ring-inset">
                <AlertTriangle className="size-[18px] shrink-0" />
                <p>{ocr.message}</p>
              </div>
            )}

            {ocr.status === 'done' && (
              <div className="mb-4">
                {candidates.length > 0 ? (
                  <>
                    <p className="mb-2 text-[13px] text-muted">
                      Detected numbers — tap the right one, or correct it below.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {candidates.map((c, i) => {
                        const active = number === c.value
                        return (
                          <button
                            key={c.value}
                            type="button"
                            onClick={() => {
                              setNumber(c.value)
                              setNumberError(null)
                            }}
                            title={c.reason || undefined}
                            className={cn(
                              'group flex items-center gap-2 rounded-[10px] px-3 py-2 text-left ring-1 transition-all ring-inset',
                              active ? 'bg-ink text-white ring-ink' : 'bg-surface ring-line-strong hover:ring-ink/40',
                            )}
                          >
                            <span className="tabular font-mono text-[15px] font-semibold tracking-wide">{c.value}</span>
                            <span
                              className={cn(
                                'rounded px-1 py-px text-[11px] font-medium',
                                active ? 'bg-white/15 text-white/80' : i === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-sunken text-muted',
                              )}
                            >
                              {i === 0 ? 'Best match' : `${c.score}%`}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </>
                ) : (
                  <div className="flex gap-3 rounded-xl bg-amber-50 p-4 text-[13.5px] text-amber-950 ring-1 ring-amber-200 ring-inset">
                    <Lightbulb className="size-[18px] shrink-0 text-amber-700" />
                    <div>
                      <p className="font-medium">No set number found in this photo.</p>
                      <p className="mt-1 text-amber-900/80">
                        Try <strong>Select area</strong> around the number, rotate the photo upright, turn on thorough
                        scanning, or type the number below.
                      </p>
                    </div>
                  </div>
                )}
                <p className="mt-2 text-[12px] text-subtle">
                  Read in {(ocr.result.durationMs / 1000).toFixed(1)}s · {ocr.result.passes} passes
                  {settings.ocrThorough ? ' (thorough)' : ''}
                </p>
              </div>
            )}

            <form onSubmit={(e) => void findSet(e)} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
              <Input
                ref={numberInput}
                aria-label="Set number"
                value={number}
                onChange={(e) => {
                  setNumber(e.target.value)
                  setNumberError(null)
                }}
                placeholder="e.g. 75192"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                error={numberError}
                className="flex-1"
                leading={<PencilLine />}
              />
              <Button type="submit" size="lg" className="h-11" icon={<Search className="size-4" />} loading={lookup.status === 'loading'}>
                Find set
              </Button>
            </form>

            {photo && (
              <div className="mt-4 border-t border-line pt-4">
                <Toggle
                  checked={settings.ocrThorough}
                  onChange={(v) => {
                    updateSettings({ ocrThorough: v })
                    setScanDirty(true)
                  }}
                  label="Thorough scan"
                  description="Runs extra passes for dark, angled or low-contrast photos. Slower."
                />
              </div>
            )}
          </Card>

          {/* Lookup results */}
          {lookup.status === 'loading' && (
            <Card className="p-5">
              <div className="flex gap-4">
                <div className="size-24 animate-pulse rounded-xl bg-sunken" />
                <div className="flex-1 space-y-2 pt-1">
                  <div className="h-3 w-24 animate-pulse rounded bg-sunken" />
                  <div className="h-4 w-48 animate-pulse rounded bg-sunken" />
                  <div className="h-3 w-32 animate-pulse rounded bg-sunken" />
                </div>
              </div>
              <p className="mt-4 text-[13px] text-muted">Looking up {lookup.query} on Rebrickable…</p>
            </Card>
          )}

          {lookup.status === 'error' && (
            <Card className="p-5" role="alert">
              {lookup.kind === 'no_key' ? (
                <>
                  <div className="mb-3 flex items-center gap-2">
                    <KeyRound className="size-[18px] text-brick-blue" />
                    <h3 className="text-[15px] font-semibold">Connect Rebrickable to look up sets</h3>
                  </div>
                  <p className="text-[13.5px] text-muted">
                    Add your free Rebrickable API key in Settings to fetch the set's name, image and parts list — or enter
                    the details for <strong className="font-mono text-ink">{lookup.query}</strong> yourself.
                  </p>
                </>
              ) : (
                <>
                  <div className="mb-3 flex items-center gap-2">
                    {lookup.kind === 'offline' || lookup.kind === 'network' ? (
                      <WifiOff className="size-[18px] text-amber-700" />
                    ) : (
                      <AlertTriangle className="size-[18px] text-amber-700" />
                    )}
                    <h3 className="text-[15px] font-semibold">
                      {lookup.kind === 'not_found' ? `No set found for ${lookup.query}` : 'Lookup failed'}
                    </h3>
                  </div>
                  <p className="text-[13.5px] text-muted">
                    {lookup.kind === 'not_found'
                      ? 'Check the number against the booklet — OCR can confuse similar digits. You can also add the set manually.'
                      : lookup.message}
                  </p>
                </>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {lookup.kind === 'no_key' || lookup.kind === 'unauthorized' ? (
                  <LinkButton to="/settings" size="sm" icon={<KeyRound className="size-3.5" />}>
                    Open Settings
                  </LinkButton>
                ) : lookup.kind !== 'not_found' ? (
                  <Button size="sm" onClick={() => void findSet(undefined, lookup.query)}>
                    Try again
                  </Button>
                ) : null}
                <Button size="sm" variant="secondary" icon={<PencilLine className="size-3.5" />} onClick={() => void openManual()}>
                  Enter details manually
                </Button>
              </div>
            </Card>
          )}

          {lookup.status === 'done' && !added && (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <h3 className="text-[15px] font-semibold tracking-tight">
                  {lookup.results.length > 1 ? `${lookup.results.length} matching sets` : 'Is this your set?'}
                </h3>
                {lookup.results.length > 1 && (
                  <p className="text-[13px] text-muted">This number has several versions. Pick the one on your booklet.</p>
                )}
              </div>
              <div role="radiogroup" aria-label="Matching sets" className="divide-y divide-line">
                {lookup.results.map((r) => {
                  const active = selected === r.setNum
                  const copies = owned.get(r.setNum)?.length ?? 0
                  return (
                    <button
                      key={r.setNum}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSelected(r.setNum)}
                      className={cn('flex w-full gap-4 p-4 text-left transition-colors', active ? 'bg-canvas' : 'hover:bg-canvas/60')}
                    >
                      <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-line sm:size-28">
                        {r.imageUrl ? (
                          <img src={r.imageUrl} alt={r.name} className="h-full w-full object-contain p-1.5" />
                        ) : (
                          <ScanLine className="size-6 text-line-strong" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="tabular rounded bg-sunken px-1.5 py-0.5 font-mono text-[12px] font-semibold text-ink-2">
                            {r.setNum}
                          </span>
                          {lookup.results.length > 1 && (
                            <span
                              className={cn(
                                'flex size-5 shrink-0 items-center justify-center rounded-full ring-1 ring-inset',
                                active ? 'bg-ink text-white ring-ink' : 'ring-line-strong',
                              )}
                            >
                              {active && <Check className="size-3" strokeWidth={3} />}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[16px] leading-snug font-semibold tracking-tight text-ink">{r.name}</p>
                        <p className="mt-1 text-[13px] text-muted">
                          {r.theme}
                          {r.year ? ` · ${r.year}` : ''} · {formatNumber(r.numParts)} pieces
                        </p>
                        {copies > 0 && (
                          <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[12px] font-medium text-amber-900">
                            Already in your collection{copies > 1 ? ` (${copies}×)` : ''}
                          </p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
              <div className="space-y-3 border-t border-line bg-canvas/50 p-4">
                {photo && (
                  <label className="flex items-center gap-2.5 text-[13.5px] text-ink-2">
                    <input
                      type="checkbox"
                      checked={saveBooklet}
                      onChange={(e) => setSaveBooklet(e.target.checked)}
                      className="size-4 rounded accent-ink"
                    />
                    Save the booklet photo with this set
                  </label>
                )}
                <label className="flex items-center gap-2.5 text-[13.5px] text-ink-2">
                  <input
                    type="checkbox"
                    checked={fetchParts}
                    onChange={(e) => setFetchParts(e.target.checked)}
                    className="size-4 rounded accent-ink"
                  />
                  Download the parts list for rebuilding
                </label>
                <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
                  <Button variant="secondary" onClick={() => void openManual()}>
                    Not my set
                  </Button>
                  <Button
                    variant="brand"
                    size="lg"
                    className="sm:flex-1"
                    icon={<Check className="size-[18px]" />}
                    onClick={() => void addSelected()}
                    loading={adding}
                    disabled={!selected}
                  >
                    {selected && owned.has(selected) ? 'Add another copy' : 'Add to Collection'}
                  </Button>
                </div>
                {selected && (
                  <a
                    href={lookup.results.find((r) => r.setNum === selected)?.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink"
                  >
                    View on Rebrickable <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </Card>
          )}

          {added && (
            <Card className="animate-rise p-6 text-center">
              <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-50 text-brick-green">
                <CheckCircle2 className="size-6" />
              </div>
              <h3 className="text-lg font-semibold tracking-tight">Added to your collection</h3>
              <p className="mt-1 text-sm text-muted">
                {added.name} · {displaySetNumber(added.setNum)}
              </p>
              <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <Button variant="secondary" icon={<ScanLine className="size-4" />} onClick={scanAnother}>
                  Scan another
                </Button>
                <LinkButton to={`/build/${added.id}`} variant="secondary" icon={<Hammer className="size-4" />}>
                  Start rebuilding
                </LinkButton>
                <Button onClick={() => navigate(`/sets/${added.id}`)}>View set</Button>
              </div>
            </Card>
          )}

          {lookup.status === 'idle' && !photo && (
            <Card className="p-5">
              <h3 className="mb-3 flex items-center gap-2 text-[14px] font-semibold">
                <Lightbulb className="size-4 text-brick-yellow" /> Tips for a good scan
              </h3>
              <ul className="space-y-2 text-[13.5px] text-muted">
                <li>• The set number is usually printed large in a corner of the booklet cover.</li>
                <li>• Use even light and avoid glare on glossy covers.</li>
                <li>• If the photo is busy, use <span className="font-medium text-ink">Select area</span> around the number.</li>
                <li>• Prefer typing? Enter the number above and press Find set.</li>
              </ul>
              <p className="mt-4 border-t border-line pt-3 text-[12px] text-subtle">
                Text recognition runs entirely on your device. The OCR engine (~7 MB) downloads the first time and then
                works offline. Looking up set details on Rebrickable always needs internet.
              </p>
            </Card>
          )}
        </div>
      </div>

      <p className="mt-6 text-center text-[12px] text-subtle">
        Not sure what to scan? <Link to="/collection" className="underline underline-offset-2 hover:text-ink">Browse your collection</Link>{' '}
        or <button type="button" onClick={() => void openManual()} className="underline underline-offset-2 hover:text-ink">add a set manually</button>.
      </p>

      <CameraCapture open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(b) => void acceptFile(b)} />
      <SetFormModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        initial={manualInitial}
        onSaved={(s) => setAdded(s)}
      />
    </div>
  )
}
