import { useQueryClient } from '@tanstack/react-query'
import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { api, unwrap } from '@/api/client'
import { type FloorRef, type Layout, saveLayout, useMapLayout } from '@/api/mapkit'
import { OBJECT_BY_ID } from '@/lib/mapkit/catalog'
import { addObject } from '@/lib/mapkit/edit'
import { type FloorLink, floorLink, levelLabel } from '@/lib/mapkit/floors'
import { useToasts } from '@/stores/toast'

const nameOf = (type: string) => OBJECT_BY_ID.get(type)?.label ?? type

/**
 * Pflicht bei mehreren Stockwerken: Jede Ebene braucht zur Nachbarebene einen Übergang (Treppe,
 * Leiter, Falltür mit Gegenstück an derselben Stelle, oder Geheimtür). Zeigt Fehlendes und setzt
 * Gegenstücke per Klick – hier im Editor oder direkt auf der Nachbarebene.
 */
export function FloorLinks({
  layout,
  level,
  floors,
  onPlaceHere,
}: {
  layout: Layout
  level: number
  floors: FloorRef[]
  onPlaceHere: (type: string, col: number, row: number) => void
}) {
  const above = floors.find((f) => f.level === level + 1) ?? null
  const below = floors.find((f) => f.level === level - 1) ?? null
  const { data: up } = useMapLayout(above?.id, !!above)
  const { data: down } = useMapLayout(below?.id, !!below)
  const qc = useQueryClient()
  const toast = useToasts((s) => s.show)
  const [busy, setBusy] = useState(false)
  if (!above && !below) return null

  async function placeThere(floor: FloorRef, type: string, col: number, row: number) {
    setBusy(true)
    try {
      const current = unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: floor.id } } }))
      const next = addObject(current, type, { col, row }).layout
      await saveLayout(floor.id, { ...next, revision: current.revision })
      await qc.invalidateQueries({ queryKey: ['map-layout', floor.id] })
      toast(`${nameOf(type)} auf ${levelLabel(floor.level)} gesetzt`)
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Setzen fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  const rows: { key: string; text: string; fix?: { label: string; run: () => void } }[] = []
  const check = (floor: FloorRef | null, neighbor: Layout | undefined, dir: 'up' | 'down') => {
    if (!floor || !neighbor) return
    const own: FloorLink = floorLink(layout, neighbor, dir)
    const back: FloorLink = floorLink(neighbor, layout, dir === 'up' ? 'down' : 'up')
    const target = levelLabel(floor.level)
    if (!own.ok && !back.ok && !own.missing.length && !back.missing.length)
      rows.push({
        key: `none-${dir}`,
        text: `Kein Übergang nach ${target} – Pflicht bei mehreren Stockwerken: setze eine ${dir === 'up' ? 'Treppe aufwärts oder Leiter' : 'Treppe abwärts, Falltür oder Leiter'} (oder eine Geheimtür).`,
      })
    for (const m of own.missing)
      rows.push({
        key: `own-${dir}-${m.col}-${m.row}`,
        text: `${nameOf(m.type)} bei ${m.col + 1}/${m.row + 1} führt nach ${target}, dort fehlt das Gegenstück.`,
        fix: { label: `${nameOf(m.twin)} auf ${target} setzen`, run: () => void placeThere(floor, m.twin, m.col, m.row) },
      })
    for (const m of back.missing)
      rows.push({
        key: `back-${dir}-${m.col}-${m.row}`,
        text: `Auf ${target} führt ${nameOf(m.type)} bei ${m.col + 1}/${m.row + 1} hierher, hier fehlt das Gegenstück.`,
        fix: { label: `${nameOf(m.twin)} hier setzen`, run: () => onPlaceHere(m.twin, m.col, m.row) },
      })
  }
  check(above, up, 'up')
  check(below, down, 'down')
  if (!rows.length) return null
  return (
    <div className="border-b border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs" role="alert" aria-label="Übergänge zwischen Stockwerken">
      {rows.map((r) => (
        <div key={r.key} className="flex flex-wrap items-center gap-2">
          <AlertTriangle className="size-3.5 text-red-600 dark:text-red-400" aria-hidden />
          <span>{r.text}</span>
          {r.fix && (
            <button className="rounded border border-border px-1.5 py-0.5 hover:bg-panel-2" disabled={busy} onClick={r.fix.run}>
              {r.fix.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
