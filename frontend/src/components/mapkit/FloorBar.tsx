import { ArrowDownToLine, ArrowUpToLine, Layers } from 'lucide-react'
import { api, unwrap } from '@/api/client'
import { type FloorRef, type Layout, useCreateFloor, useMapFloors } from '@/api/mapkit'
import { floorOutline, hasExitTowards, levelLabel, levelName } from '@/lib/mapkit/floors'
import { cn } from '@/lib/utils'
import { useToasts } from '@/stores/toast'

/**
 * Stockwerke eines Gebäudes: Ebene wählen, im Kartenbau auch neue Ebene darüber/darunter anlegen
 * (Umriss mit Außenwänden und Treppen-Gegenstücken). Einstöckige Karten ohne Anlegen: unsichtbar.
 */
export function FloorBar({
  mapId,
  onSelect,
  onCreated,
  canCreate = false,
  className,
  currentLayout,
}: {
  mapId: number
  onSelect: (floor: FloorRef) => void
  onCreated?: (floor: FloorRef) => void
  canCreate?: boolean
  className?: string
  /** Layout der gerade bearbeiteten Ebene (aktueller als der gespeicherte Stand) */
  currentLayout?: Layout
}) {
  const { data: floors = [] } = useMapFloors(mapId)
  const create = useCreateFloor()
  const toast = useToasts((s) => s.show)
  if (!canCreate && floors.length <= 1) return null

  async function add(direction: 'up' | 'down') {
    const edge = direction === 'up' ? floors[0] : floors[floors.length - 1]
    if (!edge) return
    const base = floors.find((f) => f.level === 0) ?? edge
    const level = edge.level + (direction === 'up' ? 1 : -1)
    try {
      const layout = edge.id === mapId && currentLayout ? currentLayout : unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: edge.id } } }))
      // Pflicht: ohne Übergang auf der Ausgangsebene kein neues Stockwerk
      if (!hasExitTowards(layout, direction)) {
        toast(
          `Erst einen Übergang setzen: auf ${levelLabel(edge.level)} ${direction === 'up' ? 'eine Treppe aufwärts oder Leiter' : 'eine Treppe abwärts, Falltür oder Leiter'} (oder eine Geheimtür) – dann ${direction === 'up' ? 'darüber' : 'darunter'} anlegen.`,
        )
        return
      }
      const m = await create.mutateAsync({ mapId: edge.id, direction, name: `${base.name} – ${levelName(level)}`, data: floorOutline(layout, direction) })
      toast(`${levelName(level)} angelegt – Außenwände und Treppen übernommen`)
      onCreated?.({ id: m.id, name: m.name, level: m.level ?? level })
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Stockwerk anlegen fehlgeschlagen')
    }
  }

  return (
    <div className={cn('flex items-center gap-1', className)} role="group" aria-label="Stockwerke">
      <Layers className="size-4 text-muted" aria-hidden />
      {canCreate && (
        <button className="rounded-md border border-border px-1.5 py-0.5 text-xs hover:bg-panel-2" onClick={() => void add('up')} disabled={create.isPending} title="Neues Stockwerk über dem obersten anlegen">
          <ArrowUpToLine className="inline size-3.5" /> darüber
        </button>
      )}
      {floors.map((f) => (
        <button
          key={f.id}
          aria-pressed={f.id === mapId}
          onClick={() => f.id !== mapId && onSelect(f)}
          title={`${f.name} (${levelName(f.level)})`}
          className={cn('rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums', f.id === mapId ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
        >
          {levelLabel(f.level)}
        </button>
      ))}
      {canCreate && (
        <button className="rounded-md border border-border px-1.5 py-0.5 text-xs hover:bg-panel-2" onClick={() => void add('down')} disabled={create.isPending} title="Neues Stockwerk unter dem untersten anlegen (Keller)">
          <ArrowDownToLine className="inline size-3.5" /> darunter
        </button>
      )}
    </div>
  )
}
