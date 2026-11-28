import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  FileUp,
  HardDriveDownload,
  KeyRound,
  MonitorSmartphone,
  ScanLine,
  Share,
  ShieldAlert,
  SquarePlus,
  Trash2,
  Wifi,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Card } from '../components/ui/Card'
import { Button } from '../components/ui/Button'
import { Input, Toggle } from '../components/ui/Field'
import { Modal } from '../components/ui/Modal'
import { ProgressBar } from '../components/ui/Progress'
import { useConfirm } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import { useCollection } from '../store/CollectionContext'
import { updateSettings, useSettings } from '../lib/settings'
import { describeError, testApiKey } from '../lib/rebrickable'
import { createBackup, downloadJson, imagesFromBackup, parseBackup, BackupError } from '../lib/backup'
import { isOcrEngineLoaded, prepareOcr } from '../lib/ocr'
import { formatBytes, pluralize } from '../lib/format'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import type { Collection } from '../types'

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode
  title: string
  description?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-5 flex gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-sunken text-ink [&>svg]:size-[18px]">{icon}</span>
        <div>
          <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
          {description && <p className="mt-0.5 text-[13.5px] text-muted">{description}</p>}
        </div>
      </div>
      {children}
    </Card>
  )
}

function RebrickableSection() {
  const settings = useSettings()
  const toast = useToast()
  const confirm = useConfirm()
  const online = useOnlineStatus()
  const [key, setKey] = useState(settings.rebrickableApiKey)
  const [show, setShow] = useState(false)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const saved = settings.rebrickableApiKey
  const dirty = key.trim() !== saved

  const save = async () => {
    const k = key.trim()
    if (!/^[a-z0-9]{16,128}$/i.test(k)) {
      setResult({ ok: false, message: 'That does not look like a Rebrickable API key (a long string of letters and digits).' })
      return
    }
    updateSettings({ rebrickableApiKey: k })
    setResult(null)
    toast({ title: 'API key saved on this device' })
    if (online) void test(k)
  }

  const test = async (k = saved) => {
    setTesting(true)
    setResult(null)
    try {
      await testApiKey(k)
      setResult({ ok: true, message: 'Connected to Rebrickable.' })
    } catch (err) {
      setResult({ ok: false, message: describeError(err) })
    } finally {
      setTesting(false)
    }
  }

  const remove = async () => {
    const ok = await confirm({
      title: 'Remove the API key?',
      description: 'Set lookups and parts downloads will stop working until you add a key again. Your collection is not affected.',
      confirmLabel: 'Remove key',
      destructive: true,
    })
    if (!ok) return
    updateSettings({ rebrickableApiKey: '' })
    setKey('')
    setResult(null)
  }

  return (
    <Section
      icon={<KeyRound />}
      title="Rebrickable"
      description="BrickVault uses the Rebrickable database to look up set names, images and parts lists."
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <Input
          label="Your API key"
          type={show ? 'text' : 'password'}
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            setResult(null)
          }}
          placeholder="Paste your Rebrickable API key"
          autoComplete="off"
          spellCheck={false}
          className="flex-1"
          trailing={
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide key' : 'Show key'}
              className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-sunken hover:text-ink"
            >
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          }
          help={saved && !dirty ? 'Saved on this device.' : undefined}
        />
        <div className="flex gap-2 sm:pt-[26px]">
          <Button onClick={() => void save()} disabled={!dirty || !key.trim()}>
            Save
          </Button>
          {saved && !dirty && (
            <Button variant="secondary" onClick={() => void test()} loading={testing} disabled={!online}>
              Test
            </Button>
          )}
          {saved && (
            <Button variant="ghost" onClick={() => void remove()} aria-label="Remove API key">
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </div>
      {result && (
        <p role="status" className={`mt-3 flex items-center gap-1.5 text-[13px] ${result.ok ? 'text-brick-green' : 'text-brick-red'}`}>
          {result.ok ? <CheckCircle2 className="size-4" /> : <ShieldAlert className="size-4" />}
          {result.message}
        </p>
      )}

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl bg-canvas p-4 text-[13px] text-ink-2 ring-1 ring-line ring-inset">
          <p className="mb-1.5 font-semibold text-ink">How to get a free key</p>
          <ol className="list-decimal space-y-1 pl-4 text-muted">
            <li>
              Create an account on{' '}
              <a href="https://rebrickable.com" target="_blank" rel="noreferrer" className="font-medium text-brick-blue underline-offset-2 hover:underline">
                rebrickable.com
              </a>
              .
            </li>
            <li>Open Profile → Settings → API and generate a key.</li>
            <li>Paste it above and press Save.</li>
          </ol>
        </div>
        <div className="flex gap-3 rounded-xl bg-amber-50 p-4 text-[13px] text-amber-950 ring-1 ring-amber-200 ring-inset">
          <ShieldAlert className="size-4 shrink-0 text-amber-700" />
          <p>
            <span className="font-semibold">Stored only in this browser.</span> The key is kept in this browser's local
            storage and sent only to Rebrickable. Browser storage is not a secure secret vault — anyone with access to this
            device profile could read it. Use a key you're comfortable regenerating.
          </p>
        </div>
      </div>
    </Section>
  )
}

function ScannerSection() {
  const settings = useSettings()
  const online = useOnlineStatus()
  const toast = useToast()
  const [prep, setPrep] = useState<{ progress: number; message: string } | null>(null)
  const [ready, setReady] = useState(isOcrEngineLoaded())

  const prepare = async () => {
    setPrep({ progress: 0, message: 'Starting…' })
    try {
      await prepareOcr((p) => setPrep({ progress: p.progress, message: p.message }))
      setReady(true)
      toast({ title: 'OCR engine ready', description: 'Booklet scanning now works offline on this device.' })
    } catch {
      toast({ title: 'Download failed', description: 'Check your connection and try again.', tone: 'error' })
    } finally {
      setPrep(null)
    }
  }

  return (
    <Section icon={<ScanLine />} title="Manual Scanner" description="Text recognition runs on your device with Tesseract.js.">
      <div className="space-y-5">
        <Toggle
          checked={settings.ocrAutoRun}
          onChange={(v) => updateSettings({ ocrAutoRun: v })}
          label="Read the number automatically"
          description="Start text recognition as soon as a photo is added."
        />
        <Toggle
          checked={settings.ocrThorough}
          onChange={(v) => updateSettings({ ocrThorough: v })}
          label="Thorough scanning"
          description="Four OCR passes instead of two. Better for dark, angled or low-contrast photos, but slower."
        />
        <Toggle
          checked={settings.saveBookletPhotos}
          onChange={(v) => updateSettings({ saveBookletPhotos: v })}
          label="Keep booklet photos"
          description="Save the scanned booklet photo with the set (stored on this device)."
        />
        <div className="flex flex-col gap-3 rounded-xl bg-canvas p-4 ring-1 ring-line ring-inset sm:flex-row sm:items-center">
          <HardDriveDownload className="size-5 shrink-0 text-ink-2" />
          <div className="flex-1">
            <p className="text-[14px] font-medium text-ink">Offline scanning</p>
            <p className="text-[12.5px] text-muted">
              The OCR engine and English language data (~7 MB) download on first use, then stay cached. Download them now
              so scanning works without internet.
            </p>
            {prep && (
              <div className="mt-2">
                <ProgressBar value={prep.progress * 100} tone="ink" />
                <p className="mt-1 text-[12px] text-muted">{prep.message}</p>
              </div>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={() => void prepare()} loading={prep !== null} disabled={!online || ready}>
            {ready ? 'Ready' : 'Download now'}
          </Button>
        </div>
      </div>
    </Section>
  )
}

function InstallSection() {
  const { canInstall, isInstalled, promptInstall, isIos } = useInstallPrompt()
  return (
    <Section icon={<MonitorSmartphone />} title="Install BrickVault" description="Add BrickVault to your home screen or desktop and use it like a native app.">
      {isInstalled ? (
        <p className="flex items-center gap-2 text-[14px] text-brick-green">
          <CheckCircle2 className="size-4" /> BrickVault is installed and running as an app.
        </p>
      ) : canInstall ? (
        <Button icon={<Download className="size-4" />} onClick={() => void promptInstall()}>
          Install app
        </Button>
      ) : isIos ? (
        <ol className="space-y-2 text-[13.5px] text-ink-2">
          <li className="flex items-center gap-2">
            1. Open BrickVault in Safari and tap <Share className="size-4" /> Share.
          </li>
          <li className="flex items-center gap-2">
            2. Choose <SquarePlus className="size-4" /> Add to Home Screen.
          </li>
          <li>3. Tap Add. BrickVault opens full-screen from your home screen.</li>
        </ol>
      ) : (
        <p className="text-[13.5px] text-muted">
          Use your browser's install option — in Chrome or Edge, click the install icon in the address bar or choose
          “Install BrickVault” from the menu. On Android, choose “Add to Home screen”. Some browsers (like Firefox on
          desktop) don't support installing web apps.
        </p>
      )}
      <p className="mt-4 flex items-start gap-2 text-[12.5px] text-muted">
        <Wifi className="mt-0.5 size-3.5 shrink-0" />
        Your collection, photos, Build Studio and Parts Inventory work offline. Rebrickable lookups and parts downloads
        always need internet.
      </p>
    </Section>
  )
}

function DataSection() {
  const { collection, replaceCollection, mergeCollection } = useCollection()
  const toast = useToast()
  const confirm = useConfirm()
  const fileRef = useRef<HTMLInputElement>(null)
  const [includePhotos, setIncludePhotos] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [pending, setPending] = useState<{ collection: Collection; images: Record<string, string>; fileName: string } | null>(null)
  const [importing, setImporting] = useState(false)
  const [usage, setUsage] = useState<{ used: number; quota: number; persisted: boolean } | null>(null)

  useEffect(() => {
    void (async () => {
      if (!navigator.storage?.estimate) return
      const est = await navigator.storage.estimate()
      const persisted = (await navigator.storage.persisted?.()) ?? false
      setUsage({ used: est.usage ?? 0, quota: est.quota ?? 0, persisted })
    })()
  }, [collection])

  const doExport = async () => {
    setExporting(true)
    try {
      const backup = await createBackup(collection, includePhotos)
      downloadJson(backup, `brickvault-backup-${new Date().toISOString().slice(0, 10)}.json`)
      toast({ title: 'Backup exported', description: pluralize(collection.sets.length, 'set') })
    } catch (err) {
      console.error(err)
      toast({ title: 'Export failed', tone: 'error' })
    } finally {
      setExporting(false)
    }
  }

  const onFile = async (file: File) => {
    try {
      const text = await file.text()
      let json: unknown
      try {
        json = JSON.parse(text)
      } catch {
        throw new BackupError('This file is not valid JSON.')
      }
      const parsed = parseBackup(json)
      setPending({ ...parsed, fileName: file.name })
    } catch (err) {
      toast({
        title: 'Could not read backup',
        description: err instanceof BackupError ? err.message : 'The file could not be opened.',
        tone: 'error',
      })
    }
  }

  const doImport = async (mode: 'merge' | 'replace') => {
    if (!pending) return
    if (mode === 'replace') {
      const ok = await confirm({
        title: 'Replace your whole collection?',
        description: `Everything currently in BrickVault on this device (${pluralize(collection.sets.length, 'set')}) will be deleted and replaced by the backup.`,
        confirmLabel: 'Replace collection',
        destructive: true,
      })
      if (!ok) return
    }
    setImporting(true)
    try {
      const images = await imagesFromBackup(pending.images)
      if (mode === 'replace') await replaceCollection(pending.collection, images)
      else await mergeCollection(pending.collection, images)
      toast({ title: 'Backup restored', description: pluralize(pending.collection.sets.length, 'set') + ' imported' })
      setPending(null)
    } catch (err) {
      console.error(err)
      toast({ title: 'Import failed', description: 'Browser storage may be full.', tone: 'error' })
    } finally {
      setImporting(false)
    }
  }

  const clearAll = async () => {
    const ok = await confirm({
      title: 'Delete all collection data?',
      description:
        'All sets, parts lists, rebuild progress, owned parts and photos are permanently deleted from this device. Settings and your API key are kept. Export a backup first if you want to keep anything.',
      confirmLabel: 'Delete everything',
      destructive: true,
    })
    if (!ok) return
    await replaceCollection({ sets: [], parts: {}, progress: {}, userParts: [] }, [])
    toast({ title: 'All collection data deleted' })
  }

  return (
    <Section
      icon={<Database />}
      title="Backup & data"
      description="Everything is stored locally in this browser (IndexedDB). Back it up regularly or move it to another device."
    >
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl bg-canvas p-4 ring-1 ring-line ring-inset">
          <p className="text-[14px] font-semibold">Export backup</p>
          <p className="mt-0.5 text-[12.5px] text-muted">Download your collection as a JSON file.</p>
          <label className="mt-3 flex items-center gap-2 text-[13px] text-ink-2">
            <input type="checkbox" checked={includePhotos} onChange={(e) => setIncludePhotos(e.target.checked)} className="size-4 accent-ink" />
            Include photos (larger file)
          </label>
          <Button className="mt-3" icon={<Download className="size-4" />} onClick={() => void doExport()} loading={exporting} disabled={collection.sets.length === 0 && collection.userParts.length === 0}>
            Export JSON
          </Button>
        </div>
        <div className="rounded-xl bg-canvas p-4 ring-1 ring-line ring-inset">
          <p className="text-[14px] font-semibold">Restore backup</p>
          <p className="mt-0.5 text-[12.5px] text-muted">Import a BrickVault JSON backup. You'll choose to merge or replace.</p>
          <Button className="mt-3" variant="secondary" icon={<FileUp className="size-4" />} onClick={() => fileRef.current?.click()}>
            Choose file…
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void onFile(f)
            }}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-[13px] text-muted">
          {pluralize(collection.sets.length, 'set')} · {pluralize(collection.userParts.length, 'loose part entry', 'loose part entries')}
          {usage && (
            <>
              {' '}
              · {formatBytes(usage.used)} used{usage.quota ? ` of ${formatBytes(usage.quota)}` : ''}
              {usage.persisted ? ' · persistent storage' : ''}
            </>
          )}
        </div>
        <Button variant="danger" size="sm" icon={<Trash2 className="size-3.5" />} onClick={() => void clearAll()}>
          Delete all data
        </Button>
      </div>

      <Modal
        open={pending !== null}
        onClose={() => !importing && setPending(null)}
        title="Restore backup"
        description={pending ? `${pending.fileName} contains ${pluralize(pending.collection.sets.length, 'set')}${Object.keys(pending.images).length ? ` and ${pluralize(Object.keys(pending.images).length, 'photo')}` : ''}.` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)} disabled={importing}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={() => void doImport('replace')} disabled={importing}>
              Replace everything
            </Button>
            <Button onClick={() => void doImport('merge')} loading={importing}>
              Merge
            </Button>
          </>
        }
      >
        <ul className="space-y-2 text-[13.5px] text-ink-2">
          <li>
            <strong className="text-ink">Merge</strong> adds the backup to your current collection. Sets that exist in both
            are updated from the backup.
          </li>
          <li>
            <strong className="text-ink">Replace everything</strong> deletes your current collection on this device first.
          </li>
        </ul>
      </Modal>
    </Section>
  )
}

export function SettingsPage() {
  return (
    <div>
      <PageHeader title="Settings" subtitle="Connections, scanning, installation and your data." />
      <div className="space-y-4">
        <RebrickableSection />
        <ScannerSection />
        <InstallSection />
        <DataSection />
        <p className="pt-2 text-center text-[12px] text-subtle">
          BrickVault {__APP_VERSION__} · Set data from Rebrickable · LEGO® is a trademark of the LEGO Group, which does not
          sponsor, authorise or endorse this app.
        </p>
      </div>
    </div>
  )
}
