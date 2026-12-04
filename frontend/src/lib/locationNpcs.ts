/**
 * NSC an Orten: Wer ist an einem Ort anzutreffen? Für eine Szene zählen der Ort selbst, alle
 * Räume und Unterorte darunter und – wenn die Szene in einem Raum spielt – das Gebäude bzw. der
 * Dungeon darüber (die Wache am Eingang gehört zum ganzen Gebäude).
 */
import type { components } from '@/api/schema'

type LocationLike = { id: number; name: string; type?: string | null; parent_id?: number | null; npcs?: components['schemas']['LocationNpcIO'][] }
export type LocationNpc = components['schemas']['LocationNpcIO']
export type Presence = { entry: LocationNpc; location: { id: number; name: string } }

const CONTAINERS = new Set(['building', 'dungeon'])

export function presenceAround(locations: LocationLike[], locationId: number | null | undefined): Presence[] {
  if (!locationId) return []
  const byId = new Map(locations.map((l) => [l.id, l]))
  const start = byId.get(locationId)
  if (!start) return []
  const ids: number[] = []
  // nach oben: nur Gebäude/Dungeons, in denen der Ort liegt
  const up: number[] = []
  let parent = start.parent_id ? byId.get(start.parent_id) : undefined
  const seen = new Set<number>([start.id])
  while (parent && CONTAINERS.has(parent.type ?? '') && !seen.has(parent.id)) {
    seen.add(parent.id)
    up.unshift(parent.id)
    parent = parent.parent_id ? byId.get(parent.parent_id) : undefined
  }
  ids.push(...up, start.id)
  // nach unten: alle Unterorte (Räume)
  const queue = [start.id]
  while (queue.length) {
    const id = queue.shift()!
    for (const l of locations)
      if (l.parent_id === id && !seen.has(l.id)) {
        seen.add(l.id)
        ids.push(l.id)
        queue.push(l.id)
      }
  }
  return ids.flatMap((id) => {
    const l = byId.get(id)!
    return (l.npcs ?? []).map((entry) => ({ entry, location: { id: l.id, name: l.name } }))
  })
}

/** „2× Torwache · tagsüber“ */
export function presenceLabel(entry: LocationNpc): string {
  return [`${(entry.count ?? 1) > 1 ? `${entry.count}× ` : ''}${entry.role ?? ''}`.trim(), entry.when ?? ''].filter(Boolean).join(' · ')
}
