import { CircleCheck, Download, ExternalLink, FolderOpen, HardDriveDownload, Info, Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  folderPicker,
  openReleasePage,
  useBackupNow,
  useAppSettings,
  useAppVersion,
  useCheckUpdate,
  useInstallUpdate,
  useSetAppSettings,
  useUpdateProgress,
  waitForNewVersion,
  type UpdateProgress,
} from '@/api/system'
import { Button, Input, Modal } from '@/components/ui'
import { formatBytes, formatReleaseDate } from '@/lib/updates'
import { cn } from '@/lib/utils'
import { useAbout } from '@/stores/about'

/** Eintrag unten in der Seitenleiste. */
export function AboutButton() {
  const setOpen = useAbout((s) => s.setOpen)
  return (
    <button
      onClick={() => setOpen(true)}
      className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg"
    >
      <Info className="size-4" />
      Über & Updates
    </button>
  )
}

export function UpdateDialog() {
  const { open, setOpen } = useAbout()
  return (
    <Modal open={open} onClose={() => setOpen(false)} title="Über & Updates">
      <UpdatePanel />
    </Modal>
  )
}

function UpdatePanel() {
  const { data: version } = useAppVersion()
  const check = useCheckUpdate()
  const install = useInstallUpdate()
  const { data: settings } = useAppSettings()
  const setSettings = useSetAppSettings()
  const [pageError, setPageError] = useState<string | null>(null)
  const progress = useUpdateProgress(install.isSuccess)
  const info = check.data
  const phase = install.isSuccess ? (progress.data?.phase ?? install.data.phase) : null
  const busy = phase === 'downloading' || phase === 'verifying' || phase === 'restarting'

  async function openPage() {
    setPageError(null)
    try {
      await openReleasePage()
    } catch (e) {
      setPageError((e as Error).message)
    }
  }

  return (
    <div className="space-y-4 p-4 text-sm">
      <div>
        <div className="font-semibold">DM-Assistent (5E-kompatibel)</div>
        <div className="text-muted">Version {version ?? '…'}</div>
      </div>

      <div className="space-y-3 rounded-md border border-border bg-panel-2 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => check.mutate()} disabled={check.isPending || busy}>
            {check.isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Nach Updates suchen
          </Button>
          {check.isPending && <span className="text-muted">Frage GitHub…</span>}
        </div>

        {check.isError && <p className="text-danger">{check.error.message}</p>}

        {info?.error && (
          <p className="flex items-start gap-2 text-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            {info.error}
          </p>
        )}

        {info && !info.error && !info.newer && (
          <p className="flex items-center gap-2 text-success">
            <CircleCheck className="size-4" />
            Du hast die neueste Version ({info.current}).
          </p>
        )}

        {info?.newer && (
          <div className="space-y-3">
            <p className="font-medium">
              Version {info.latest} ist verfügbar
              {info.published_at && <span className="font-normal text-muted"> · {formatReleaseDate(info.published_at)}</span>}
            </p>
            {info.notes && (
              <div
                aria-label="Release-Notizen"
                className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded border border-border bg-panel p-2 text-xs text-muted"
              >
                {info.notes}
              </div>
            )}
            {info.can_install ? (
              <div className="space-y-2">
                <Button variant="primary" onClick={() => install.mutate()} disabled={install.isPending || busy}>
                  <Download className="size-4" />
                  Jetzt aktualisieren
                </Button>
                <p className="text-xs text-muted">
                  Vorher wird automatisch ein Backup angelegt. Deine Daten bleiben erhalten, die App startet danach neu.
                </p>
              </div>
            ) : (
              info.install_hint && <p className="text-xs text-muted">{info.install_hint}</p>
            )}
          </div>
        )}

        {install.isError && <p className="text-danger">{install.error.message}</p>}
        {install.isSuccess && progress.data && <InstallStatus progress={progress.data} oldVersion={version ?? ''} />}

        {info && (info.error || (info.newer && !info.can_install) || phase === 'error') && (
          <Button size="sm" variant="ghost" onClick={openPage}>
            <ExternalLink className="size-4" />
            Im Browser herunterladen
          </Button>
        )}
        {pageError && <p className="text-danger">{pageError}</p>}
      </div>

      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-0.5 accent-[var(--accent)]"
          checked={settings?.check_updates_on_start ?? false}
          disabled={!settings || setSettings.isPending}
          onChange={(e) => setSettings.mutate({ check_updates_on_start: e.target.checked })}
        />
        <span>
          Beim Start nach Updates suchen
          <span className="block text-xs text-muted">
            Fragt nur GitHub nach der neuesten Version. Sonst arbeitet die App komplett offline.
          </span>
        </span>
      </label>
      <BackupSettings />
    </div>
  )
}

function InstallStatus({ progress, oldVersion }: { progress: UpdateProgress; oldVersion: string }) {
  const reloading = useRef(false)
  useEffect(() => {
    if (progress.phase !== 'restarting' || reloading.current) return
    reloading.current = true
    void waitForNewVersion(oldVersion).then((ok) => {
      if (ok) window.location.reload()
    })
  }, [progress.phase, oldVersion])

  if (progress.phase === 'error') return <p className="text-danger">{progress.message}</p>
  if (progress.phase === 'restarting')
    return (
      <p className="flex items-center gap-2 text-success">
        <Loader2 className="size-4 animate-spin" />
        Update geladen – die App startet neu…
      </p>
    )
  const pct = progress.total ? Math.round((progress.received / progress.total) * 100) : null
  return (
    <div className="space-y-1">
      <div
        role="progressbar"
        aria-label="Download"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct ?? undefined}
        className="h-2 overflow-hidden rounded bg-panel"
      >
        <div className="h-full bg-accent transition-[width]" style={{ width: `${pct ?? 5}%` }} />
      </div>
      <p className="text-xs text-muted">
        {progress.phase === 'verifying'
          ? 'Prüfsumme wird geprüft…'
          : `Lade herunter… ${formatBytes(progress.received)}${progress.total ? ` von ${formatBytes(progress.total)}` : ''}`}
      </p>
    </div>
  )
}

/** Zusätzlicher Backup-Ordner (OneDrive, USB-Stick …) und „Jetzt sichern“. */
function BackupSettings() {
  const { data: settings } = useAppSettings()
  const setSettings = useSetAppSettings()
  const backup = useBackupNow()
  const [path, setPath] = useState<string | null>(null)
  const pick = folderPicker()
  const value = path ?? settings?.backup_folder ?? ''

  function save(next: string) {
    setSettings.mutate({ backup_folder: next }, { onSuccess: () => setPath(null) })
  }

  return (
    <section aria-label="Backup" className="space-y-2 border-t border-border pt-4">
      <h3 className="font-semibold">Backup</h3>
      <p className="text-xs text-muted">
        Die App sichert die Datenbank beim Start, bei „Sitzung abschließen“ und vor Updates. Mit einem eigenen Ordner landet zusätzlich eine Kopie
        dort (z. B. OneDrive oder USB-Stick), jeweils die letzten Sicherungen. Bilder sind nicht enthalten – dafür gibt es den Kampagnen-Export.
      </p>
      <div className="flex gap-2">
        <Input
          aria-label="Backup-Ordner"
          value={value}
          placeholder="z. B. C:\Users\…\OneDrive\DM-Backups"
          onChange={(e) => setPath(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save(value)
          }}
          className="min-w-0 flex-1"
        />
        {pick && (
          <Button
            size="sm"
            title="Ordner auswählen"
            onClick={async () => {
              const folder = await pick()
              if (folder) save(folder)
            }}
          >
            <FolderOpen className="size-4" /> Wählen
          </Button>
        )}
        {path !== null && path !== (settings?.backup_folder ?? '') && (
          <Button size="sm" variant="primary" onClick={() => save(value)} disabled={setSettings.isPending}>
            Speichern
          </Button>
        )}
      </div>
      {setSettings.isError && <p className="text-xs text-danger">{setSettings.error.message}</p>}
      {settings?.backup_folder && settings.backup_folder_reachable === false && (
        <p className="text-xs text-amber-700 dark:text-amber-400">Der Ordner ist gerade nicht erreichbar (Stick abgezogen?). Gesichert wird trotzdem lokal.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => backup.mutate()} disabled={backup.isPending}>
          {backup.isPending ? <Loader2 className="size-4 animate-spin" /> : <HardDriveDownload className="size-4" />}
          Jetzt sichern
        </Button>
        {settings?.backup_folder && (
          <Button size="sm" variant="ghost" onClick={() => save('')}>
            Ordner entfernen
          </Button>
        )}
      </div>
      {backup.data && (
        <p className={cn('text-xs', backup.data.external_error ? 'text-amber-700 dark:text-amber-400' : 'text-success')}>
          {backup.data.external ? `Gesichert: ${backup.data.external}` : `Lokal gesichert: ${backup.data.file ?? '–'}`}
          {backup.data.external_error && ` · ${backup.data.external_error}`}
        </p>
      )}
    </section>
  )
}
