import { describe, expect, it } from 'vitest'
import { presenceAround, presenceLabel } from './locationNpcs'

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
