import { describe, expect, it } from 'vitest'
import { activeAdventure, recentItems, upcomingScenes } from './cockpit'

describe('Cockpit', () => {
  it('laufendes Abenteuer vor geplantem, sonst das zuletzt bearbeitete', () => {
    const a = [
      { id: 1, title: 'Alt', status: 'planned', updated_at: '2026-12-01' },
      { id: 2, title: 'Neu', status: 'planned', updated_at: '2026-12-10' },
      { id: 3, title: 'Fertig', status: 'finished', updated_at: '2026-12-11' },
    ]
    expect(activeAdventure(a)?.id).toBe(2)
    expect(activeAdventure([...a, { id: 4, title: 'Läuft', status: 'running', updated_at: '2026-11-01' }])?.id).toBe(4)
    expect(activeAdventure([a[2]])).toBeNull()
  })

  it('nächste geplante Szenen in Reihenfolge', () => {
    const s = [
      { id: 5, title: 'C', adventure_id: 1, status: 'planned', sort_order: 2 },
      { id: 6, title: 'A', adventure_id: 1, status: 'played', sort_order: 0 },
      { id: 7, title: 'B', adventure_id: 1, status: 'planned', sort_order: 1 },
      { id: 8, title: 'X', adventure_id: 2, status: 'planned', sort_order: 0 },
    ]
    expect(upcomingScenes(s, 1).map((x) => x.title)).toEqual(['B', 'C'])
  })

  it('zuletzt bearbeitet über alle Arten', () => {
    const out = recentItems([
      { kind: 'NPC', path: (id) => `/npcs/${id}`, items: [{ id: 1, name: 'Greta', updated_at: '2026-12-11T10:00' }] },
      { kind: 'Ort', path: (id) => `/orte/${id}`, items: [{ id: 2, name: 'Kapelle', updated_at: '2026-12-11T12:00' }] },
      { kind: 'Szene', path: (id) => `/szenen/${id}`, items: [{ id: 3, title: 'Gruft', updated_at: '2026-12-09T12:00' }] },
    ], 2)
    expect(out.map((i) => [i.title, i.path])).toEqual([
      ['Kapelle', '/orte/2'],
      ['Greta', '/npcs/1'],
    ])
  })
})
