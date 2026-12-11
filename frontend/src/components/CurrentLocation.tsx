import { ChevronRight, CornerLeftUp, MapPin, MonitorUp } from 'lucide-react'
import { Link } from 'react-router'
import type { NPC } from '@/api/entities'
import { type Location, locationPath, useMaps, usePresent, useUpdateLocation } from '@/api/world'
import { PresenceList } from '@/components/LocationNpcs'
import { PresentButton } from '@/components/PresentButton'
import { RichTextView } from '@/components/RichText'
import { Button } from '@/components/ui'
import { SKILLS } from '@/lib/dnd'
import { presenceAround, type TimeOfDay, TIMES, withVisitors } from '@/lib/locationNpcs'
import { cn } from '@/lib/utils'
import { useToasts } from '@/stores/toast'

const pathLabel = (all: Location[], id: number) =>
  locationPath(all, id)
    .map((l) => l.name)
    .join(' › ')

/**
 * Sitzungsmodus: wo die Gruppe gerade ist – auch ohne geplante Szene (spontan in den Laden).
 * Vorlesetext zeigen, Details, Geheimnisse abhaken, wer hier anzutreffen ist, Räume und Karten.
 */
export function CurrentLocation({
  campaignId,
  locations,
  npcs,
  locationId,
  onSelect,
  time = 'all',
  onTime,
}: {
  campaignId: number
  locations: Location[]
  npcs: NPC[]
  locationId: number | null
  onSelect: (id: number | null) => void
  time?: TimeOfDay | 'all'
  onTime?: (t: TimeOfDay | 'all') => void
}) {
  const location = locations.find((l) => l.id === locationId) ?? null
  const options = [...locations].map((l) => ({ id: l.id, label: pathLabel(locations, l.id) })).sort((a, b) => a.label.localeCompare(b.label, 'de'))

  return (
    <section className="space-y-3 rounded-lg border border-border bg-panel p-4" aria-label="Aktueller Ort">
      <div className="flex items-center gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <MapPin className="size-4" /> Aktueller Ort
        </h2>
        <select
          aria-label="Aktueller Ort"
          value={locationId ?? ''}
          onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-panel px-2 text-sm"
        >
          <option value="">– Ort wählen –</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {onTime && (
        <div role="radiogroup" aria-label="Tageszeit" className="flex flex-wrap items-center gap-1 text-xs" title="Filtert „Hier anzutreffen“ nach dem Feld „wann“ (Szene und Ort)">
          <span className="text-muted">Tageszeit:</span>
          {[{ key: 'all' as const, label: 'Alle' }, ...TIMES].map((t) => (
            <button
              key={t.key}
              role="radio"
              aria-checked={time === t.key}
              onClick={() => onTime(t.key)}
              className={cn('rounded-full border px-2 py-0.5', time === t.key ? 'border-accent bg-accent/15 text-fg' : 'border-border text-muted hover:text-fg')}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {location ? (
        <LocationDetails key={location.id} campaignId={campaignId} location={location} locations={locations} npcs={npcs} onSelect={onSelect} time={time} />
      ) : (
        <p className="text-sm text-muted">
          {locations.length ? 'Wähle, wo die Gruppe gerade ist – auch ohne Szene. Eine gewählte Szene setzt ihren Ort automatisch.' : 'Noch keine Orte – lege sie unter „Orte“ an.'}
        </p>
      )}
    </section>
  )
}

function LocationDetails({
  campaignId,
  location,
  locations,
  npcs,
  onSelect,
  time,
}: {
  campaignId: number
  location: Location
  locations: Location[]
  npcs: NPC[]
  onSelect: (id: number | null) => void
  time: TimeOfDay | 'all'
}) {
  const path = locationPath(locations, location.id).slice(0, -1)
  const children = locations.filter((l) => l.parent_id === location.id).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'de'))
  const { data: maps = [] } = useMaps(campaignId, location.id)
  const update = useUpdateLocation(location.id)
  const present = usePresent()
  const toast = useToasts((s) => s.show)
  const secrets = location.secrets ?? []
  const skill = (key: string | null | undefined) => SKILLS.find((s) => s.key === key)?.label ?? key ?? ''

  return (
    <div className="space-y-3 text-sm">
      {path.length > 0 && (
        <nav aria-label="Übergeordnete Orte" className="flex flex-wrap items-center gap-1 text-xs text-muted">
          {path.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1">
              <button className="hover:text-accent hover:underline" onClick={() => onSelect(p.id)}>
                {p.name}
              </button>
              <ChevronRight className="size-3" />
            </span>
          ))}
          <span className="text-fg">{location.name}</span>
          <Button size="sm" variant="ghost" className="ml-auto h-6" onClick={() => onSelect(path[path.length - 1].id)} title="Eine Ebene nach oben (z. B. zurück auf die Straße)">
            <CornerLeftUp className="size-3.5" /> nach oben
          </Button>
        </nav>
      )}
      <div className="flex flex-wrap gap-2">
        <Link to={`/orte/${location.id}`} className="inline-flex h-8 items-center px-2 text-accent hover:underline">
          Ort öffnen
        </Link>
        {location.read_aloud?.trim() && (
          <PresentButton body={{ mode: 'read_aloud', location_id: location.id }} label="Vorlesetext zeigen" toastText={`Vorlesetext „${location.name}“ wird gezeigt`} />
        )}
        {maps.map((m) => (
          <span key={m.id} className="inline-flex items-center gap-1">
            <Link to={`/karten/${m.id}`} className="inline-flex h-8 items-center px-2 text-accent hover:underline">
              Karte „{m.name}“
            </Link>
            <Button size="sm" variant="ghost" onClick={() => present.mutate({ mode: 'map', map_id: m.id }, { onSuccess: () => toast('Karte wird gezeigt') })} aria-label={`Karte ${m.name} zeigen`}>
              <MonitorUp className="size-4" />
            </Button>
          </span>
        ))}
      </div>
      {location.read_aloud && (
        <div className="rounded-md border border-accent/40 bg-accent/5 p-2">
          <div className="text-[11px] font-semibold text-muted uppercase">Vorlesetext</div>
          <RichTextView value={location.read_aloud} />
        </div>
      )}
      {location.visible_details && (
        <div>
          <div className="text-[11px] font-semibold text-muted uppercase">Auf den zweiten Blick</div>
          <RichTextView value={location.visible_details} />
        </div>
      )}
      {secrets.length > 0 && (
        <ul className="space-y-1" aria-label="Geheimnisse">
          {secrets.map((s, i) => (
            <li key={i} className={cn('flex items-start gap-2 rounded-md border border-danger/30 bg-danger/5 p-1.5', s.discovered && 'opacity-60')}>
              <input
                type="checkbox"
                className="mt-1"
                aria-label={`Entdeckt: ${s.description}`}
                checked={s.discovered ?? false}
                onChange={(e) => update.mutate({ secrets: secrets.map((x, j) => (j === i ? { ...x, discovered: e.target.checked } : x)) })}
              />
              <span className={cn('flex-1', s.discovered && 'line-through')}>{s.description}</span>
              {(s.skill_key || s.dc) && (
                <span className="shrink-0 text-xs text-muted">
                  {skill(s.skill_key)} {s.dc ? `SG ${s.dc}` : ''}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {location.dm_notes && (
        <details>
          <summary className="cursor-pointer text-xs text-muted">DM-Notizen</summary>
          <RichTextView value={location.dm_notes} />
        </details>
      )}
      <PresenceList presence={withVisitors(presenceAround(locations, location.id), npcs, location)} npcs={npcs} showLocation hereId={location.id} time={time} />
      {children.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Räume und Orte darin">
          <span className="text-xs text-muted">Hinein:</span>
          {children.map((c) => (
            <Button key={c.id} size="sm" variant="secondary" onClick={() => onSelect(c.id)}>
              {c.name}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
