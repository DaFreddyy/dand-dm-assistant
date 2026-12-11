import { describe, expect, it } from 'vitest'
import { timesOf, presenceAround, presenceLabel, presentAt, withVisitors } from './locationNpcs'

const w = (npc_id: number, role: string) => ({ npc_id, role, count: 1, when: null, player_description: null, dialogue: null })
const locations = [
  { id: 1, name: 'Stadt', type: 'city', parent_id: null, npcs: [w(9, 'Bürgermeister')] },
  { id: 2, name: 'Laden', type: 'building', parent_id: 1, npcs: [w(1, 'Ladenbesitzerin')] },
  { id: 3, name: 'Verkaufsraum', type: 'room', parent_id: 2, npcs: [w(2, 'Gehilfe')] },
  { id: 4, name: 'Keller', type: 'room', parent_id: 2, npcs: [w(3, 'Ratte')] },
  { id: 5, name: 'Kammer', type: 'room', parent_id: 4, npcs: [w(4, 'Dieb')] },
]

describe('NSC an Orten', () => {
  it('Gebäude: es selbst und alle Räume darunter, nicht die Stadt', () => {
    expect(presenceAround(locations, 2).map((p) => p.entry.role)).toEqual(['Ladenbesitzerin', 'Gehilfe', 'Ratte', 'Dieb'])
  })
  it('Raum: das Gebäude darüber, der Raum und seine Unterräume', () => {
    expect(presenceAround(locations, 4).map((p) => `${p.location.name}:${p.entry.role}`)).toEqual(['Laden:Ladenbesitzerin', 'Keller:Ratte', 'Kammer:Dieb'])
  })
  it('ohne Ort nichts; Beschriftung', () => {
    expect(presenceAround(locations, null)).toEqual([])
    expect(presenceLabel({ ...w(1, 'Torwache'), count: 2, when: 'tagsüber' })).toBe('2× Torwache · tagsüber')
    expect(presenceLabel({ ...w(1, ''), role: null })).toBe('')
  })
})

describe('Tageszeit', () => {
  it('erkennt Tageszeiten im freien Text', () => {
    const keys = (w: string | null) => {
      const t = timesOf(w)
      return typeof t === 'string' ? t : [...t].sort().join(',')
    }
    expect(keys(null)).toBe('always')
    expect(keys('immer')).toBe('always')
    expect(keys('rund um die Uhr')).toBe('always')
    expect(keys('tagsüber')).toBe('day')
    expect(keys('Nachtwache')).toBe('night')
    expect(keys('nachmittags')).toBe('day')
    expect(keys('vormittags')).toBe('morning')
    expect(keys('Öffnungszeiten')).toBe('day')
    expect(keys('Schankzeit')).toBe('evening')
    expect(keys('tagsüber und abends')).toBe('day,evening')
    expect(keys('morgens bis abends')).toBe('day,evening,morning')
    expect(keys('abends – morgens')).toBe('evening,morning,night')
    expect(keys('nur bei Vollmond')).toBe('unknown')
  })

  it('filtert, Unbekanntes bleibt sichtbar', () => {
    const e = (when: string | null) => ({ npc_id: 1, role: null, count: 1, when, player_description: null, dialogue: null })
    expect(presentAt(e('tagsüber'), 'night')).toBe(false)
    expect(presentAt(e('tagsüber'), 'day')).toBe(true)
    expect(presentAt(e('tagsüber'), 'all')).toBe(true)
    expect(presentAt(e(null), 'night')).toBe(true)
    expect(presentAt(e('bei Vollmond'), 'morning')).toBe(true)
  })
})

describe('Gerade hier (vorübergehend)', () => {
  it('ergänzt NPCs, die sich gerade am Ort aufhalten – ohne Doppelte', () => {
    const here = { id: 7, name: 'Kerker' }
    const listed = [{ entry: { npc_id: 1, role: 'Wärter', count: 1, when: null, player_description: null, dialogue: null }, location: here }]
    const npcs = [
      { id: 1, current_location_id: 7 },
      { id: 2, current_location_id: 7 },
      { id: 3, current_location_id: 8 },
    ]
    const out = withVisitors(listed, npcs, here)
    expect(out.map((p) => [p.entry.npc_id, p.entry.role])).toEqual([
      [1, 'Wärter'],
      [2, 'gerade hier'],
    ])
    expect(withVisitors(listed, npcs, null)).toBe(listed)
  })
})
