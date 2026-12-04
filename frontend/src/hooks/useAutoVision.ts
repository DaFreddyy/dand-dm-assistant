import { useEffect, useMemo, useRef } from 'react'
import type { Combat } from '@/api/combat'
import type { Layout } from '@/api/mapkit'
import { type GameMap, useMapEditing } from '@/api/world'
import { squares } from '@/lib/battle'
import { cellRevealed, visibleCells } from '@/lib/mapkit/vision'

/**
 * Sichtlinien (Kartenbau Phase D): Ist „Sicht der SC“ an, deckt die App auf gebauten Karten mit
 * Nebel alles auf, was die platzierten SC sehen – nach jeder Bewegung und wenn Türen auf- oder
 * zugehen. Aufgedecktes bleibt aufgedeckt (erkundet); der Server filtert die Spieleransicht.
 */
export function useAutoVision(map: GameMap | undefined, layout: Layout | undefined, combat: Combat) {
  const editing = useMapEditing(map?.id ?? 0)
  const active = !!map && !!layout && map.fog_enabled && map.vision_auto
  // nur bei Änderungen von SC-Positionen, Layout (z. B. Tür geöffnet) oder Aufgedecktem neu rechnen
  const viewers = useMemo(
    () =>
      combat.combatants
        .filter((c) => c.kind === 'pc' && c.col !== null && c.row !== null)
        .map((c) => ({ col: c.col!, row: c.row!, size: squares(c.size) })),
    [combat.combatants],
  )
  const viewerKey = viewers.map((v) => `${v.col},${v.row},${v.size}`).join(';')
  const revealCount = map?.reveals?.length ?? 0
  const pending = useRef(false)
  const mutate = editing.revealCells.mutate
  useEffect(() => {
    if (!active || !viewers.length || pending.current) return
    const timer = window.setTimeout(() => {
      const seen = visibleCells(layout!, viewers)
      const cells: [number, number][] = []
      for (const i of seen) {
        const c = i % layout!.cols
        const r = Math.floor(i / layout!.cols)
        if (!cellRevealed(map!.reveals ?? [], layout!.cols, layout!.rows, c, r)) cells.push([c, r])
      }
      if (!cells.length) return
      pending.current = true
      mutate({ cols: layout!.cols, rows: layout!.rows, cells }, { onSettled: () => (pending.current = false) })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [active, layout, viewerKey, revealCount]) // eslint-disable-line react-hooks/exhaustive-deps
}
