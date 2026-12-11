import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { api, unwrap } from '@/api/client'
import { Modal } from '@/components/ui'
import { EXPORT_LABELS, type ExportKind, exportUrl } from '@/lib/adventureExport'

const KINDS: ExportKind[] = ['npc', 'location', 'handout', 'random_table']

/**
 * Abenteuer als Datei exportieren (gleiches Format wie der Import): zeigt, was mitkommt, und lässt
 * Einträge ohne Bezug zum Abenteuer dazuwählen (z. B. ein Handout, auf das kein Text verweist).
 */
export function AdventureExportDialog({ adventureId, open, onClose }: { adventureId: number; open: boolean; onClose: () => void }) {
  const { data: info } = useQuery({
    queryKey: ['adventure-export-info', adventureId],
    enabled: open,
    queryFn: async () => unwrap(await api.GET('/api/adventures/{adventure_id}/export-info', { params: { path: { adventure_id: adventureId } } })),
  })
  const [extra, setExtra] = useState<Partial<Record<ExportKind, number[]>>>({})
  const toggle = (kind: ExportKind, id: number) =>
    setExtra((e) => {
      const cur = e[kind] ?? []
      return { ...e, [kind]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }
    })
  const counts = info ? Object.entries(info.counts).map(([k, n]) => `${n} ${EXPORT_LABELS[k as ExportKind]?.[n === 1 ? 0 : 1] ?? k}`) : []
  const optional = KINDS.flatMap((k) => (info?.picks[k] ?? []).filter((p) => !p.linked).map((p) => ({ kind: k, ...p })))

  return (
    <Modal open={open} onClose={onClose} title="Abenteuer exportieren" className="max-w-xl">
      <div className="space-y-4 p-4 text-sm" data-testid="adventure-export">
        <p className="text-muted">
          Eine JSON-Datei im Abenteuer-Format – zum Sichern, Teilen oder für eine andere Kampagne (dort „Importieren“ in der Abenteuerliste). Bilder kommen nicht mit.
        </p>
        {info && (
          <>
            <div>
              <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">Kommt mit</div>
              <p>{counts.join(' · ') || 'nur das Abenteuer selbst'}</p>
              <p className="mt-1 text-xs text-muted">Szenen und Quests des Abenteuers, ihre Orte (mit Gebäuden und Räumen darin), wer dort anzutreffen ist, Beteiligte, Fraktionen samt Mitgliedern, gebaute Karten und alles, worauf Texte verweisen.</p>
            </div>
            {info.image_maps.length > 0 && (
              <p className="rounded-md border border-border bg-panel-2 p-2 text-xs">Bildkarten bleiben hier: {info.image_maps.join(', ')} – die Szenen sind nach dem Import ohne Karte.</p>
            )}
            {optional.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">Zusätzlich mitnehmen?</div>
                <p className="mb-1 text-xs text-muted">Ohne Bezug zum Abenteuer – z. B. ein Handout, auf das kein Text verweist.</p>
                <div className="max-h-56 space-y-2 overflow-y-auto rounded-md border border-border p-2">
                  {KINDS.map((k) => {
                    const items = optional.filter((o) => o.kind === k)
                    if (!items.length) return null
                    return (
                      <fieldset key={k}>
                        <legend className="text-xs text-muted">{EXPORT_LABELS[k][1]}</legend>
                        {items.map((o) => (
                          <label key={o.id} className="flex items-center gap-2 py-0.5">
                            <input type="checkbox" className="accent-[var(--accent)]" checked={(extra[k] ?? []).includes(o.id)} onChange={() => toggle(k, o.id)} />
                            {o.title}
                          </label>
                        ))}
                      </fieldset>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
        <a
          href={exportUrl(adventureId, extra)}
          download
          onClick={() => setTimeout(onClose, 300)}
          className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90"
        >
          <Download className="size-4" /> Datei herunterladen
        </a>
      </div>
    </Modal>
  )
}
