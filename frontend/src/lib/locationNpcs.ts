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

// ------------------------------------------------------------------ Tageszeit

export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night'
export const TIMES: { key: TimeOfDay; label: string }[] = [
  { key: 'morning', label: 'Morgen' },
  { key: 'day', label: 'Tag' },
  { key: 'evening', label: 'Abend' },
  { key: 'night', label: 'Nacht' },
]
/** Vorschläge für das Feld „wann“ am Ort */
export const WHEN_SUGGESTIONS = ['immer', 'morgens', 'tagsüber', 'abends', 'nachts', 'tagsüber und abends', 'abends bis nachts']

const ORDER: TimeOfDay[] = ['morning', 'day', 'evening', 'night']
const W = '(?<![\\p{L}])' // Wortanfang (auch vor Umlauten)
const WORDS: [TimeOfDay | 'always', RegExp][] = [
  ['always', new RegExp(`${W}(immer|ganztägig|ganztags|rund um die uhr|durchgehend|always|24/7)`, 'giu')],
  ['morning', new RegExp(`${W}(morgen|früh|frueh|vormittag|sonnenaufgang|morning|dawn)`, 'giu')],
  ['day', new RegExp(`${W}(tag|mittag|nachmittag|öffnungszeit|oeffnungszeit|geschäftszeit|marktzeit|day|noon|afternoon)`, 'giu')],
  ['evening', new RegExp(`${W}(abend|schankzeit|dämmerung|sonnenuntergang|evening|dusk)`, 'giu')],
  ['night', new RegExp(`${W}(nacht|nachts|mitternacht|night|midnight)`, 'giu')],
]

/**
 * Wann ist jemand da? Aus dem freien Text „wann“ („tagsüber“, „abends bis nachts“, „Nachtwache“):
 * `always` (immer/leer), eine Menge von Tageszeiten oder `unknown` (nichts erkannt → immer zeigen).
 */
export function timesOf(when: string | null | undefined): 'always' | 'unknown' | Set<TimeOfDay> {
  const text = (when ?? '').trim()
  if (!text) return 'always'
  const hits: { key: TimeOfDay | 'always'; at: number; end: number }[] = []
  for (const [key, re] of WORDS) for (const m of text.matchAll(re)) hits.push({ key, at: m.index, end: m.index + m[0].length })
  if (hits.some((h) => h.key === 'always')) return 'always'
  if (!hits.length) return 'unknown'
  hits.sort((a, b) => a.at - b.at)
  const out = new Set<TimeOfDay>(hits.map((h) => h.key as TimeOfDay))
  // „morgens bis abends“, „abends – nachts“: Zeiten dazwischen mitnehmen (auch über Mitternacht)
  for (let i = 0; i + 1 < hits.length; i++) {
    const between = text.slice(hits[i].end, hits[i + 1].at)
    if (!/(bis|–|-|to|until)/i.test(between)) continue
    let k = ORDER.indexOf(hits[i].key as TimeOfDay)
    const stop = ORDER.indexOf(hits[i + 1].key as TimeOfDay)
    while (k !== stop) {
      k = (k + 1) % ORDER.length
      out.add(ORDER[k])
    }
  }
  return out
}

/** Ist der Eintrag zu dieser Tageszeit da? `all` = kein Filter; Unbekanntes zählt immer. */
export function presentAt(entry: LocationNpc, time: TimeOfDay | 'all'): boolean {
  if (time === 'all') return true
  const t = timesOf(entry.when)
  return t === 'always' || t === 'unknown' || t.has(time)
}

/**
 * NPCs, die sich gerade (vorübergehend) an diesem Ort aufhalten („Gerade in“ auf der NPC-Seite),
 * zusätzlich zu den Einträgen „Hier anzutreffen“ – als Eintrag „gerade hier“.
 */
export function withVisitors(
  presence: Presence[],
  npcs: { id: number; current_location_id?: number | null }[],
  location: { id: number; name: string } | null | undefined,
): Presence[] {
  if (!location) return presence
  const listed = new Set(presence.map((p) => p.entry.npc_id))
  const visitors = npcs
    .filter((n) => n.current_location_id === location.id && !listed.has(n.id))
    .map((n) => ({ entry: { npc_id: n.id, role: 'gerade hier', count: 1, when: null, player_description: null, dialogue: null }, location }))
  return [...presence, ...visitors]
}
