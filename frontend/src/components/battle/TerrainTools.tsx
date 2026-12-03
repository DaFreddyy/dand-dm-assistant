import { BrickWall, Eraser, Paintbrush, SquareDashed } from 'lucide-react'
import { OBJECT_BY_ID, TERRAIN_BY_ID, effectSummary } from '@/lib/mapkit/catalog'
import { QUICK_OBJECTS, QUICK_TERRAINS, type TerrainDraft } from '@/lib/mapkit/quick'
import { OBJECT_ART } from '@/lib/mapkit/objectArt'
import { cn } from '@/lib/utils'

const MODES: { value: TerrainDraft['mode']; label: string; icon: typeof Eraser }[] = [
  { value: 'object', label: 'Hindernis', icon: SquareDashed },
  { value: 'paint', label: 'Untergrund', icon: Paintbrush },
  { value: 'wall', label: 'Wand', icon: BrickWall },
  { value: 'erase', label: 'Entfernen', icon: Eraser },
]

/** Leiste des Gelände-Werkzeugs (G) auf der Kampfkarte: schnell Hindernisse, Wände, Gelände ändern. */
export function TerrainTools({ draft, onChange }: { draft: TerrainDraft; onChange: (d: TerrainDraft) => void }) {
  const hint =
    draft.mode === 'object'
      ? 'Klicken = setzen'
      : draft.mode === 'paint'
        ? 'Klicken oder ziehen = Felder ändern'
        : draft.mode === 'wall'
          ? 'Von Rasterpunkt zu Rasterpunkt ziehen'
          : 'Klicken: Wand an der Kante, sonst Gegenstand, sonst Untergrund'
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-xs" aria-label="Gelände ändern">
      <div className="flex rounded-md border border-border" role="radiogroup" aria-label="Art">
        {MODES.map((m) => (
          <button
            key={m.value}
            role="radio"
            aria-checked={draft.mode === m.value}
            onClick={() => onChange({ ...draft, mode: m.value })}
            className={cn('flex items-center gap-1 px-2 py-1 first:rounded-l-md last:rounded-r-md', draft.mode === m.value ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}
          >
            <m.icon className="size-3.5" /> {m.label}
          </button>
        ))}
      </div>
      {draft.mode === 'object' && (
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Hindernis">
          {QUICK_OBJECTS.map((id) => {
            const def = OBJECT_BY_ID.get(id)!
            return (
              <button
                key={id}
                role="radio"
                aria-checked={draft.object === id}
                aria-label={def.label}
                title={`${def.label}${effectSummary(def) ? ` – ${effectSummary(def)}` : ''}`}
                onClick={() => onChange({ ...draft, object: id })}
                className={cn('rounded p-0.5', draft.object === id ? 'bg-accent/25 ring-2 ring-accent' : 'hover:bg-panel-2')}
              >
                <svg viewBox={`0 0 ${def.w * 100} ${def.h * 100}`} className="size-7 rounded bg-[rgb(70,66,60)]" aria-hidden>
                  <g dangerouslySetInnerHTML={{ __html: OBJECT_ART[id] ?? '' }} />
                </svg>
              </button>
            )
          })}
        </div>
      )}
      {draft.mode === 'paint' && (
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Untergrund">
          {QUICK_TERRAINS.map((id) => {
            const t = TERRAIN_BY_ID.get(id)!
            return (
              <button
                key={id}
                role="radio"
                aria-checked={draft.terrain === id}
                aria-label={t.label}
                title={`${t.label}${effectSummary(t) ? ` – ${effectSummary(t)}` : ''}`}
                onClick={() => onChange({ ...draft, terrain: id })}
                className={cn('rounded p-0.5', draft.terrain === id ? 'ring-2 ring-accent' : 'hover:opacity-80')}
              >
                <span className="block size-7 rounded border border-black/40" style={{ backgroundImage: `url(${t.texture})`, backgroundSize: '40px', backgroundColor: t.color }} />
              </button>
            )
          })}
        </div>
      )}
      <span className="text-muted">{hint} · Strg+Z macht rückgängig · Esc beendet</span>
    </div>
  )
}
