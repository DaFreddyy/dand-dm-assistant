import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileUp, Loader2, Laptop } from 'lucide-react'
import { useRef, useState } from 'react'
import { api, unwrap } from '@/api/client'
import type { components } from '@/api/schema'
import { Button } from '@/components/ui'
import { formatBytes } from '@/lib/updates'

type Check = components['schemas']['RestoreCheckOut']

const DOWNLOAD_CLASS =
  'inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-panel-2 px-4 text-sm font-medium hover:bg-border/60'

/** Hochladen mit Fortschritt (Sicherungen mit Musik sind schnell mehrere hundert MB) */
function uploadWithProgress(file: File, onProgress: (p: number) => void): Promise<Check> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/system/restore/check')
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    xhr.onload = () => {
      let body: { detail?: unknown } = {}
      try {
        body = JSON.parse(xhr.responseText)
      } catch {
        /* leer */
      }
      if (xhr.status === 200) resolve(body as Check)
      else reject(new Error(typeof body.detail === 'string' ? body.detail : `Hochladen fehlgeschlagen (${xhr.status})`))
    }
    xhr.onerror = () => reject(new Error('Hochladen fehlgeschlagen – läuft die App noch?'))
    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}

const FILE_LABELS: Record<string, [string, string]> = { media: ['Bild', 'Bilder'], music: ['Musikdatei', 'Musikdateien'], monsters: ['Monster-Datei', 'Monster-Dateien'], assets: ['eigene Grafik', 'eigene Grafiken'] }
const files = (n: number, bytes: number) => (n ? `${n} ${n === 1 ? 'Datei' : 'Dateien'} · ${formatBytes(bytes)}` : 'leer')

/**
 * Komplett-Export und Wiederherstellen: alles von diesem Gerät auf ein anderes (z. B. Laptop) –
 * Kampagnen, Bilder, Einstellungen, wahlweise Musik, Monster-Bibliothek und eigene Grafiken.
 */
export function FullBackupPanel() {
  const { data: info } = useQuery({
    queryKey: ['export-info'],
    queryFn: async () => unwrap(await api.GET('/api/system/export-info')),
  })
  const [music, setMusic] = useState(true)
  const [monsters, setMonsters] = useState(true)
  const [assets, setAssets] = useState(true)
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [check, setCheck] = useState<Check | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [applying, setApplying] = useState(false)
  const qc = useQueryClient()

  const total = info ? info.database_bytes + info.media.bytes + (music ? info.music.bytes : 0) + (monsters ? info.monsters.bytes : 0) + (assets ? info.assets.bytes : 0) : 0
  const href = `/api/export?music=${music}&monsters=${monsters}&assets=${assets}`

  async function onFile(file: File | undefined) {
    if (input.current) input.current.value = ''
    if (!file) return
    setCheck(null)
    setError(null)
    setProgress(0)
    try {
      setCheck(await uploadWithProgress(file, setProgress))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setProgress(null)
    }
  }

  async function onApply() {
    if (!check) return
    setApplying(true)
    const res = await api.POST('/api/system/restore/{token}', { params: { path: { token: check.token } } })
    if (res.error !== undefined) {
      setApplying(false)
      const detail = (res.error as { detail?: unknown }).detail
      setError(typeof detail === 'string' ? detail : 'Einspielen fehlgeschlagen.')
      return
    }
    qc.clear()
    // alles neu laden: andere Kampagnen, andere IDs
    window.location.assign('/')
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-panel p-4" aria-label="Komplett-Export">
      <div>
        <h2 className="flex items-center gap-2 font-medium">
          <Laptop className="size-4" /> Komplett-Export und Umzug auf ein anderes Gerät
        </h2>
        <p className="text-xs text-muted">
          Eine ZIP-Datei mit allem: alle Kampagnen, Bilder und Einstellungen, wahlweise Musik und Monster-Bibliothek. Auf dem anderen Gerät (z. B. dem Laptop) hier unter „Sicherung
          einspielen“ wählen. Zusätzlich legt die App bei jedem Start automatisch ein Backup an.
        </p>
      </div>

      <div className="space-y-2">
        {info && (
          <ul className="grid gap-x-6 gap-y-0.5 text-sm sm:grid-cols-2" data-testid="export-info">
            <li>
              {info.campaigns} {info.campaigns === 1 ? 'Kampagne' : 'Kampagnen'} · Datenbank {formatBytes(info.database_bytes)}
            </li>
            <li>{info.media.files ? `${info.media.files} ${info.media.files === 1 ? 'Bild' : 'Bilder'} · ${formatBytes(info.media.bytes)}` : 'keine Bilder'}</li>
            <li>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={music} onChange={(e) => setMusic(e.target.checked)} />
                Musik: {files(info.music.files, info.music.bytes)}
              </label>
            </li>
            <li>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={monsters} onChange={(e) => setMonsters(e.target.checked)} />
                Monster-Bibliothek: {files(info.monsters.files, info.monsters.bytes)}
              </label>
            </li>
            <li>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={assets} onChange={(e) => setAssets(e.target.checked)} />
                Eigene Grafiken: {files(info.assets.files, info.assets.bytes)}
              </label>
            </li>
          </ul>
        )}
        <a href={href} download className={DOWNLOAD_CLASS}>
          <Download className="size-4" /> Komplett-Export herunterladen{info ? ` (ca. ${formatBytes(total)})` : ''}
        </a>
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <input ref={input} type="file" accept=".zip,application/zip" className="hidden" aria-label="Sicherung wählen" onChange={(e) => void onFile(e.target.files?.[0])} />
        <Button variant="secondary" onClick={() => input.current?.click()} disabled={progress !== null || applying}>
          {progress !== null ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
          Sicherung einspielen…
        </Button>
        {progress !== null && <p className="text-xs text-muted">Wird hochgeladen und geprüft … {Math.round(progress * 100)} %</p>}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        {check && (
          <div className="space-y-2 rounded-md border border-amber-600/50 bg-amber-500/10 p-3 text-sm" data-testid="restore-check">
            <p className="font-medium">
              Sicherung{check.created ? ` vom ${new Date(check.created).toLocaleString('de-DE')}` : ''}
              {check.app_version ? ` (Version ${check.app_version})` : ''}: {check.campaigns} {check.campaigns === 1 ? 'Kampagne' : 'Kampagnen'}
              {Object.entries(check.files)
                .filter(([, n]) => n > 0)
                .map(([k, n]) => `, ${n} ${FILE_LABELS[k]?.[n === 1 ? 0 : 1] ?? k}`)
                .join('')}
            </p>
            <p>
              <strong>Ersetzt alle Kampagnen auf diesem Gerät.</strong> Bilder, Musik und Monster-Dateien werden ergänzt, nichts wird gelöscht. Vorher legt die App automatisch ein
              Backup des jetzigen Stands an (Ordner „backups“).
              {check.older_schema && ' Die Sicherung stammt aus einer älteren Version und wird beim Einspielen aktualisiert.'}
            </p>
            <div className="flex gap-2">
              <Button onClick={() => void onApply()} disabled={applying}>
                {applying && <Loader2 className="size-4 animate-spin" />}
                Jetzt einspielen
              </Button>
              <Button variant="ghost" onClick={() => setCheck(null)} disabled={applying}>
                Abbrechen
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
