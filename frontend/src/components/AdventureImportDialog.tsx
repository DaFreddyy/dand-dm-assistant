import { useQueryClient } from '@tanstack/react-query'
import { Download, FileUp, Loader2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '@/api/client'
import type { components } from '@/api/schema'
import { Button, Modal } from '@/components/ui'
import { type AdventureFile, CREATED_LABELS, creatureFinder, importErrorText, prepareAdventureFile } from '@/lib/adventureImport'
import { useRulebooks } from '@/rules/useRulebooks'
import { useToasts } from '@/stores/toast'
import formatDoc from '../../../docs/ABENTEUER-FORMAT.md?raw'
import exampleFile from '../../../docs/beispiel-abenteuer.json?raw'

type Result = components['schemas']['AdventureImportResult']

/** Datei im Browser speichern (Blueprint und Beispiel für eigene oder KI-erstellte Abenteuer) */
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Abenteuer aus einer Datei: wählen → Probelauf (was entsteht, Hinweise) → Importieren.
 * Alles landet in der aktiven Kampagne; ein Fehler legt nichts an.
 */
export function AdventureImportDialog({ open, onClose, campaignId }: { open: boolean; onClose: () => void; campaignId: number }) {
  const input = useRef<HTMLInputElement>(null)
  const books = useRulebooks()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)
  const [fileName, setFileName] = useState<string | null>(null)
  const [file, setFile] = useState<AdventureFile | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [errors, setErrors] = useState<string[]>([])
  const [preview, setPreview] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)

  function reset() {
    setFile(null)
    setNotes([])
    setErrors([])
    setPreview(null)
  }

  async function send(body: AdventureFile, dryRun: boolean): Promise<Result | null> {
    const res = await api.POST('/api/campaigns/{campaign_id}/adventure-import', { params: { path: { campaign_id: campaignId }, query: { dry_run: dryRun } }, body })
    if (res.error !== undefined || !res.data) {
      setErrors([importErrorText((res.error as { detail?: unknown } | undefined)?.detail)])
      return null
    }
    return res.data
  }

  async function onFile(f: File | undefined) {
    if (input.current) input.current.value = ''
    if (!f) return
    reset()
    setFileName(f.name)
    setBusy(true)
    try {
      let raw: unknown
      try {
        raw = JSON.parse(await f.text())
      } catch (e) {
        setErrors([`Kein gültiges JSON: ${(e as Error).message}`])
        return
      }
      const prepared = prepareAdventureFile(raw, creatureFinder(books))
      setNotes(prepared.notes)
      if (!prepared.file) {
        setErrors(prepared.errors)
        return
      }
      setFile(prepared.file)
      setPreview(await send(prepared.file, true))
    } finally {
      setBusy(false)
    }
  }

  async function onImport() {
    if (!file) return
    setBusy(true)
    const result = await send(file, false)
    setBusy(false)
    if (!result?.adventure_id) return
    await qc.invalidateQueries()
    toast(`Abenteuer „${file.adventure.title}“ importiert`)
    onClose()
    reset()
    navigate(`/abenteuer/${result.adventure_id}`)
  }

  const warnings = [...notes, ...(preview?.warnings ?? [])]
  return (
    <Modal open={open} onClose={onClose} title="Abenteuer importieren" className="max-w-2xl">
      <div className="space-y-4 p-4 text-sm">
        <p className="text-muted">
          Eine Datei im Abenteuer-Format (JSON) legt in dieser Kampagne ein ganzes Abenteuer an: Orte und Räume mit Vorlesetexten, NPCs mit Dialogen und Werten, Karten aus Vorlagen,
          Szenen mit Gegnern und Verzweigungen, Quests, Handouts und Zufallstabellen. Vorher siehst du, was entsteht.
        </p>
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept=".json,application/json" className="hidden" aria-label="Abenteuer-Datei wählen" onChange={(e) => void onFile(e.target.files?.[0])} />
          <Button onClick={() => input.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
            Datei wählen…
          </Button>
          <Button variant="ghost" onClick={() => download('ABENTEUER-FORMAT.md', formatDoc, 'text/markdown')} title="Beschreibung des Formats – auch als Vorlage für eine KI">
            <Download className="size-4" /> Format-Blueprint
          </Button>
          <Button variant="ghost" onClick={() => download('beispiel-abenteuer.json', exampleFile, 'application/json')}>
            <Download className="size-4" /> Beispiel-Abenteuer
          </Button>
        </div>
        {fileName && <p className="text-xs text-muted">Datei: {fileName}</p>}
        {errors.length > 0 && (
          <div role="alert" className="rounded-md border border-danger/60 bg-danger/10 p-2 whitespace-pre-line text-danger">
            {errors.join('\n')}
          </div>
        )}
        {preview && file && (
          <div className="space-y-2" data-testid="import-preview">
            <h3 className="font-semibold">„{file.adventure.title}“ – das entsteht:</h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5">
              {Object.entries(preview.created).map(([k, n]) => (
                <li key={k} className="flex justify-between border-b border-border/50">
                  <span>{CREATED_LABELS[k] ?? k}</span>
                  <span className="tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {warnings.length > 0 && (
          <div className="rounded-md border border-amber-600/50 bg-amber-500/10 p-2" data-testid="import-warnings">
            <p className="mb-1 font-semibold">Hinweise ({warnings.length})</p>
            <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5 text-xs">
              {warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
          <Button onClick={() => void onImport()} disabled={!preview || busy}>
            Importieren
          </Button>
        </div>
      </div>
    </Modal>
  )
}
