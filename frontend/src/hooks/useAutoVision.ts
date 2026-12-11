import { useEffect, useMemo, useRef } from 'react'
import type { Combat } from '@/api/combat'
import type { Layout } from '@/api/mapkit'
import { type GameMap, useMapEditing } from '@/api/world'
import { squares } from '@/lib/battle'
import { useCombatEntities } from '@/components/combat/useCombatEntities'
import { speciesDarkvision } from '@/lib/mapkit/darkvision'
import { cellRevealed, type ImageFrame, lightLevels, lightSources, visibleCells } from '@/lib/mapkit/vision'

/**
 * Sichtlinien (Kartenbau Phase D): Ist „Sicht der SC“ an, deckt die App auf gebauten Karten mit
 * Nebel alles auf, was die platzierten SC sehen – nach jeder Bewegung und wenn Türen auf- oder
 * zugehen. Aufgedecktes bleibt aufgedeckt (erkundet); der Server filtert die Spieleransicht.
 * Ist die Karte dämmrig oder dunkel, zählen Lichtquellen (Gegenstände, getragenes Licht) und die
 * Dunkelsicht der SC (eigener Wert oder aus der Spezies).
 */
export function useAutoVision(map: GameMap | undefined, layout: Layout | undefined, combat: Combat) {
  const editing = useMapEditing(map?.id ?? 0)
  const active = !!map && !!layout && map.fog_enabled && map.vision_auto
  // nur bei Änderungen von SC-Positionen, Layout (z. B. Tür geöffnet) oder Aufgedecktem neu rechnen
  const ents = useCombatEntities(combat.campaign_id)
  const viewers = useMemo(
    () =>
      combat.combatants
        .filter((c) => c.kind === 'pc' && c.col !== null && c.row !== null && (c.level ?? 0) === (map?.level ?? 0))
        .map((c) => ({
          col: c.col!,
          row: c.row!,
          size: squares(c.size),
          darkvision: (c.darkvision_m ?? speciesDarkvision(c.pc_id ? ents.pcs.get(c.pc_id)?.species : null)) / 1.5,
        })),
    [combat.combatants, ents, map?.level],
  )
  // getragenes Licht aller Teilnehmer (auch NPC-Fackeln erhellen den Raum)
  const carried = useMemo(
    () =>
      combat.combatants
        .filter((c) => c.light_m && c.col !== null && c.row !== null && (c.level ?? 0) === (map?.level ?? 0))
        .map((c) => ({ col: c.col!, row: c.row!, size: squares(c.size), bright: c.light_m! / 1.5 })),
    [combat.combatants, map?.level],
  )
  const viewerKey = [...viewers.map((v) => `${v.col},${v.row},${v.size},${v.darkvision}`), ...carried.map((l) => `L${l.col},${l.row},${l.bright}`)].join(';')
  const revealCount = map?.reveals?.length ?? 0
  const pending = useRef(false)
  const mutate = editing.revealCells.mutate
  useEffect(() => {
    if (!active || !viewers.length || pending.current) return
    const timer = window.setTimeout(() => {
      const dark = (layout!.data.ambient ?? 'bright') !== 'bright'
      const seen = visibleCells(layout!, viewers, Infinity, dark ? lightLevels(layout!, lightSources(layout!, carried)) : undefined)
      const cells: [number, number][] = []
      for (const i of seen) {
        const c = i % layout!.cols
        const r = Math.floor(i / layout!.cols)
        if (!cellRevealed(map!.reveals ?? [], layout!.cols, layout!.rows, c, r, imageFrame(map!))) cells.push([c, r])
      }
      if (!cells.length) return
      pending.current = true
      mutate({ cols: layout!.cols, rows: layout!.rows, cells }, { onSettled: () => (pending.current = false) })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [active, layout, viewerKey, revealCount]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Bildkarte mit Layout: Raster des Bilds (sonst füllt das Layout die ganze Karte) */
export function imageFrame(map: GameMap): ImageFrame | null {
  if (!map.media_id || !map.grid_size_px || !map.width || !map.height) return null
  return { size: map.grid_size_px, offsetX: map.grid_offset_x ?? 0, offsetY: map.grid_offset_y ?? 0, width: map.width, height: map.height }
}
