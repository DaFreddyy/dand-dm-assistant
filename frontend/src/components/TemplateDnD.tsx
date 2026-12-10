import { GripVertical, LayoutTemplate, Plus, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { type StatTemplate, useStatTemplates } from '@/api/statTemplates'
import { SOURCE_LABEL, type TemplateHit, useResolveTemplate, useTemplateSearch } from '@/hooks/useEnemySearch'
import { startTemplateDrag, templateSummary } from '@/lib/templates'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

/** Ziehbare Vorlage (Klick = `onPick`, falls angegeben) */
export function TemplateChip({ template, onPick }: { template: StatTemplate; onPick?: (t: StatTemplate) => void }) {
  const summary = templateSummary(template)
  return (
    <div
      draggable
      onDragStart={(e) => startTemplateDrag(e, template)}
      onClick={onPick ? () => onPick(template) : undefined}
      onKeyDown={onPick ? (e) => e.key === 'Enter' && onPick(template) : undefined}
      role={onPick ? 'button' : undefined}
      tabIndex={onPick ? 0 : undefined}
      title={onPick ? 'Klicken zum Anwenden oder auf einen NPC ziehen' : 'Auf einen NPC ziehen'}
      className={cn(
        'flex cursor-grab items-center gap-2 rounded-md border border-border bg-panel px-2 py-1.5 text-sm hover:border-accent active:cursor-grabbing',
        onPick && 'cursor-pointer',
      )}
    >
      <GripVertical className="size-3.5 shrink-0 text-muted" />
      <div className="min-w-0">
        <div className="truncate font-medium">{template.name}</div>
        {summary && <div className="truncate text-[11px] text-muted tabular-nums">{summary}</div>}
      </div>
    </div>
  )
}

/**
 * Seitenleiste mit allen (zentralen) Vorlagen zum Ziehen auf NPCs. Das Suchfeld findet auch
 * Monster aus Bibliothek und Regelwerk – ein Klick darauf legt die Vorlage an (und wendet sie an).
 */
export function TemplatePalette({ onPick, className }: { onPick?: (t: StatTemplate) => void; className?: string }) {
  const cid = useApp((s) => s.campaignId)
  const { data: templates = [] } = useStatTemplates()
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const shown = templates.filter((t) => !needle || t.name.toLowerCase().includes(needle) || (t.creature_type ?? '').toLowerCase().includes(needle))
  const more = useTemplateSearch(q).filter((h) => h.source !== 'template')
  const { resolve, busy } = useResolveTemplate(cid)
  const toast = useToasts((s) => s.show)

  async function take(hit: TemplateHit) {
    try {
      const t = await resolve(hit)
      onPick?.(t)
      if (!onPick) toast(`Vorlage „${t.name}“ angelegt`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Vorlage konnte nicht angelegt werden')
    }
  }

  return (
    <aside className={cn('space-y-2', className)} aria-label="Vorlagen">
      <div className="flex items-center gap-1.5 text-sm font-semibold">
        <LayoutTemplate className="size-4 text-accent" /> Vorlagen
        <Link to="/vorlagen" className="ml-auto text-xs font-normal text-muted hover:text-accent hover:underline">
          verwalten
        </Link>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-2 left-2 size-3.5 text-muted" />
        <input
          aria-label="Vorlagen, Bibliothek und Regelwerk durchsuchen"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Vorlage, Bibliothek, Regelwerk …"
          className="h-8 w-full rounded-md border border-border bg-panel pr-2 pl-7 text-xs"
        />
      </div>
      {templates.length === 0 && !needle ? (
        <p className="text-xs text-muted">
          Noch keine Vorlagen. Tippe oben einen Namen – gesucht wird auch in deiner Bibliothek und im Regelwerk – oder lege unter{' '}
          <Link to="/vorlagen" className="text-accent hover:underline">
            Vorlagen
          </Link>{' '}
          eine an. Vorlagen gelten in allen Kampagnen.
        </p>
      ) : (
        <p className="text-[11px] text-muted">{onPick ? 'Klicken oder' : 'Auf einen'} NPC ziehen – Werte werden übernommen und bleiben anpassbar.</p>
      )}
      <div className="max-h-[60vh] space-y-1.5 overflow-y-auto pr-1">
        {shown.map((t) => (
          <TemplateChip key={t.id} template={t} onPick={onPick} />
        ))}
        {needle && shown.length === 0 && more.length === 0 && <p className="text-xs text-muted">Nichts gefunden.</p>}
        {more.length > 0 && (
          <>
            <div className="pt-1 text-[11px] font-semibold tracking-wide text-muted uppercase">Aus Bibliothek & Regelwerk</div>
            {more.map((h) => (
              <button
                key={h.key}
                type="button"
                disabled={busy}
                onClick={() => void take(h)}
                title={onPick ? 'Als Vorlage übernehmen und anwenden' : 'Als Vorlage übernehmen'}
                className="flex w-full items-center gap-2 rounded-md border border-dashed border-border bg-panel px-2 py-1.5 text-left text-sm hover:border-accent disabled:opacity-60"
              >
                <Plus className="size-3.5 shrink-0 text-muted" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{h.name}</span>
                  {h.sub && <span className="block truncate text-[11px] text-muted">{h.sub}</span>}
                </span>
                <span className="shrink-0 text-[11px] text-muted">{SOURCE_LABEL[h.source]}</span>
              </button>
            ))}
          </>
        )}
      </div>
    </aside>
  )
}
