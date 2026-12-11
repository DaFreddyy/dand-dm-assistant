import { useQueryClient } from '@tanstack/react-query'
import { MapPin, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { api, unwrap } from '@/api/client'
import type { NPC } from '@/api/entities'
import { type Location, locationPath } from '@/api/world'
import { Button } from '@/components/ui'
import { type LocationNpc, presenceLabel, WHEN_SUGGESTIONS } from '@/lib/locationNpcs'
import { useToasts } from '@/stores/toast'

const inputCls = 'h-8 rounded border border-border bg-panel px-2 text-sm'

/**
 * NSC-Seite: an welchen Orten man ihn antrifft – direkt hier zuordnen oder entfernen
 * (schreibt in „Hier anzutreffen“ des Orts; Texte für die Spieler und Dialoge dort).
 */
export function NpcPresenceEditor({ npc, locations }: { npc: NPC; locations: Location[] }) {
  const qc = useQueryClient()
  const toast = useToasts((s) => s.show)
  const [adding, setAdding] = useState(false)
  const [locationId, setLocationId] = useState<number | ''>('')
  const [role, setRole] = useState(npc.title ?? '')
  const [when, setWhen] = useState('')
  const metAt = locations.flatMap((l) => (l.npcs ?? []).map((e, index) => ({ location: l, entry: e, index })).filter((x) => x.entry.npc_id === npc.id))
  const options = locations
    .map((l) => ({ id: l.id, label: locationPath(locations, l.id).map((p) => p.name).join(' › ') }))
    .sort((a, b) => a.label.localeCompare(b.label, 'de'))

  async function save(location: Location, npcs: LocationNpc[]) {
    unwrap(await api.PATCH('/api/locations/{location_id}', { params: { path: { location_id: location.id } }, body: { npcs } }))
    await qc.invalidateQueries({ queryKey: ['locations'] })
    void qc.invalidateQueries({ queryKey: ['location', location.id] })
    void qc.invalidateQueries({ queryKey: ['search'] })
  }

  async function add() {
    const location = locations.find((l) => l.id === locationId)
    if (!location) return
    const entry: LocationNpc = { npc_id: npc.id, role: role.trim() || null, count: 1, when: when.trim() || null, player_description: null, dialogue: null }
    await save(location, [...(location.npcs ?? []), entry])
    toast(`${npc.name} ist jetzt in „${location.name}“ anzutreffen`)
    setAdding(false)
    setLocationId('')
    setWhen('')
  }

  return (
    <div className="mt-3 space-y-2 text-sm" data-testid="met-at">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-1 text-muted">
          <MapPin className="size-3.5" /> Wo zu finden:
        </span>
        {metAt.length === 0 && <span className="text-xs text-muted">noch an keinem Ort</span>}
        {metAt.map(({ location, entry, index }) => (
          <span key={`${location.id}-${index}`} className="inline-flex items-center rounded border border-border">
            <Link to={`/orte/${location.id}`} className="px-1.5 hover:text-accent" title="Zum Ort – dort Beschreibung für die Spieler und Dialoge">
              {location.name}
              {presenceLabel(entry) && <span className="text-muted"> · {presenceLabel(entry)}</span>}
            </Link>
            <button
              aria-label={`Von ${location.name} entfernen`}
              className="px-1 text-muted hover:text-danger"
              onClick={() => void save(location, (location.npcs ?? []).filter((_, i) => i !== index))}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {!adding && (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)} disabled={!locations.length} title={locations.length ? 'Einem Ort zuordnen' : 'Noch keine Orte angelegt'}>
            <Plus className="size-3.5" /> Ort
          </Button>
        )}
      </div>
      {adding && (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ort zuordnen">
          <select aria-label="Ort" className={`${inputCls} min-w-56`} value={locationId} onChange={(e) => setLocationId(e.target.value ? Number(e.target.value) : '')}>
            <option value="">– Ort wählen –</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <input aria-label="Rolle" placeholder="Rolle (z. B. Torwache)" className={`${inputCls} w-40`} value={role} onChange={(e) => setRole(e.target.value)} />
          <input aria-label="Wann" placeholder="wann (tagsüber …)" list="npc-when-suggestions" className={`${inputCls} w-36`} value={when} onChange={(e) => setWhen(e.target.value)} />
          <datalist id="npc-when-suggestions">
            {WHEN_SUGGESTIONS.map((w) => (
              <option key={w} value={w} />
            ))}
          </datalist>
          <Button size="sm" variant="primary" onClick={() => void add()} disabled={locationId === ''}>
            Zuordnen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
            Abbrechen
          </Button>
        </div>
      )}
    </div>
  )
}
