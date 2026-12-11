import { describe, expect, it } from 'vitest'
import type { Layout } from '@/api/mapkit'
import { addObject, addRoom, addWall, emptyLayout, paintCells, rectCells, setDoor, unitKey } from './edit'
import { coverBetween, coverCreatures, crossesWall, findPath, footprintCost, moveRules } from './rules'

describe('Bewegung', () => {
  it('freie Fläche: diagonal kostet wie gerade (1,5 m je Feld)', () => {
    const m = moveRules(emptyLayout(10, 10, 'grass'))
    const p = findPath(m, { col: 0, row: 0 }, { col: 4, row: 3 })!
    expect(p.cost).toBe(4)
    expect(p.cells[0]).toEqual({ col: 0, row: 0 })
    expect(p.cells.at(-1)).toEqual({ col: 4, row: 3 })
  })

  it('schwieriges Gelände kostet doppelt, der Weg geht wenn möglich drumherum', () => {
    let l = emptyLayout(7, 3, 'grass')
    // Streifen Schlamm quer über die mittlere Spalte, oben frei
    l = paintCells(l, rectCells({ col: 3, row: 1 }, { col: 3, row: 2 }), 'mud')
    const m = moveRules(l)
    expect(footprintCost(m, { col: 3, row: 2 })).toBe(2)
    const around = findPath(m, { col: 0, row: 2 }, { col: 6, row: 2 })!
    expect(around.cost).toBe(6) // über Zeile 0 ohne Umweg-Kosten
    expect(around.difficult).toBe(0)
    l = paintCells(l, [{ col: 3, row: 0 }], 'mud')
    const through = findPath(moveRules(l), { col: 0, row: 2 }, { col: 6, row: 2 })!
    expect(through.cost).toBe(7)
    expect(through.difficult).toBe(1)
  })

  it('Wände blockieren, offene Türen nicht; schräg an Wandecken vorbei geht', () => {
    let l = emptyLayout(8, 8, 'stone_floor')
    l = addRoom(l, { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const m = moveRules(l)
    expect(findPath(m, { col: 0, row: 0 }, { col: 3, row: 3 })).toBeNull()
    l = setDoor(l, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'door_open')
    const p = findPath(moveRules(l), { col: 0, row: 0 }, { col: 3, row: 3 })!
    expect(p.cost).toBe(4) // durch die Tür bei Spalte 3
    // geschlossene Tür blockiert
    l = setDoor(l, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'door')
    expect(findPath(moveRules(l), { col: 0, row: 0 }, { col: 3, row: 3 })).toBeNull()
  })

  it('diagonal durch eine gerade Wand ist gesperrt', () => {
    const l = addWall(emptyLayout(4, 4), { x: 2, y: 0 }, { x: 2, y: 4 })
    const m = moveRules(l)
    expect(crossesWall(m, { col: 1, row: 1 }, { col: 2, row: 2 })).toBe(true)
    expect(findPath(m, { col: 1, row: 1 }, { col: 2, row: 2 })).toBeNull()
    // Wand endet: an ihrem Ende vorbei ist frei
    const short = moveRules(addWall(emptyLayout(4, 4), { x: 2, y: 0 }, { x: 2, y: 2 }))
    expect(crossesWall(short, { col: 1, row: 1 }, { col: 2, row: 2 })).toBe(false)
  })

  it('nicht betretbare Gegenstände und Abgrund', () => {
    let l = emptyLayout(5, 3, 'grass')
    l = addObject(l, 'pillar', { col: 2, row: 1 }).layout
    l = paintCells(l, [{ col: 2, row: 0 }], 'chasm')
    const m = moveRules(l)
    expect(footprintCost(m, { col: 2, row: 1 })).toBe(Infinity)
    expect(m.reason[1 * 5 + 2]).toBe('Säule')
    expect(findPath(m, { col: 0, row: 1 }, { col: 2, row: 1 })).toBeNull()
    expect(findPath(m, { col: 0, row: 1 }, { col: 4, row: 1 })!.cost).toBe(4) // unten herum
  })

  it('große Kreaturen brauchen Platz für ihre ganze Größe', () => {
    let l = emptyLayout(6, 4, 'grass')
    // Engstelle: Säulen in Zeile 1 und 2 bei Spalte 3 lassen nur 1 Feld Platz oben/unten
    l = addObject(l, 'pillar', { col: 3, row: 1 }).layout
    l = addObject(l, 'pillar', { col: 3, row: 2 }).layout
    const m = moveRules(l)
    expect(findPath(m, { col: 0, row: 1 }, { col: 4, row: 1 }, 1)).not.toBeNull()
    expect(findPath(m, { col: 0, row: 1 }, { col: 4, row: 1 }, 2)).toBeNull()
  })
})

describe('Deckung', () => {
  function arena(): Layout {
    return emptyLayout(10, 10, 'stone_floor')
  }

  it('Kreatur dazwischen gibt halbe Deckung (Regeln 2024), seitlich daneben nicht', () => {
    const goblin = { col: 3, row: 4, size: 1, name: 'Goblin 2' }
    expect(coverBetween(arena(), { col: 0, row: 4 }, 1, { col: 6, row: 4 }, 1, [goblin])).toEqual({ cover: 'half', source: 'Goblin 2' })
    expect(coverBetween(arena(), { col: 0, row: 4 }, 1, { col: 6, row: 4 }, 1, [{ ...goblin, row: 6 }]).cover).toBe('none')
    // Wand bleibt stärker als die Kreatur
    const full = addWall(arena(), { x: 2, y: 0 }, { x: 2, y: 10 })
    expect(coverBetween(full, { col: 0, row: 4 }, 1, { col: 6, row: 4 }, 1, [goblin]).cover).toBe('total')
    // direkt daneben streift die Linie nur die Ecke – zählt nicht
    expect(coverBetween(arena(), { col: 0, row: 0 }, 1, { col: 2, row: 2 }, 1, [{ ...goblin, col: 1, row: 0 }]).cover).toBe('none')
  })

  it('wer als Deckung zählt: andere, platziert, gleiche Ebene, nicht bei 0 TP', () => {
    const c = (id: number, extra: object = {}) => ({ id, name: `K${id}`, col: id, row: 0, level: 0, size: null, hp_max: 10, hp_current: 10, ...extra })
    const a = c(1)
    const t = c(2)
    const all = [a, t, c(3), c(4, { col: null }), c(5, { level: 1 }), c(6, { hp_current: 0 }), c(7, { hp_max: null, hp_current: null })]
    expect(coverCreatures(all, a, t).map((k) => k.name)).toEqual(['K3', 'K7'])
  })

  it('freie Sicht = keine Deckung', () => {
    expect(coverBetween(arena(), { col: 0, row: 0 }, 1, { col: 5, row: 3 }, 1).cover).toBe('none')
  })

  it('hinter einer Wand: volle Deckung; am Wandende teilweise', () => {
    const full = addWall(arena(), { x: 3, y: 0 }, { x: 3, y: 10 })
    expect(coverBetween(full, { col: 0, row: 4 }, 1, { col: 6, row: 4 }, 1).cover).toBe('total')
    // Wand endet auf Höhe der Zielfeld-Mitte → ein Teil der Linien frei
    const partial = addWall(arena(), { x: 5, y: 0 }, { x: 5, y: 4 })
    const res = coverBetween(partial, { col: 0, row: 4 }, 1, { col: 6, row: 3 }, 1)
    expect(['half', 'three_quarters']).toContain(res.cover)
    expect(res.source).toBe('Wand')
  })

  it('Gegenstand dazwischen gibt seine Deckung', () => {
    const l = addObject(arena(), 'barrel', { col: 3, row: 4 }).layout // halbe Deckung
    const res = coverBetween(l, { col: 0, row: 4 }, 1, { col: 6, row: 4 }, 1)
    expect(res).toEqual({ cover: 'half', source: 'Fass' })
    // Gegenstand im eigenen Feld des Ziels zählt nicht
    const own = addObject(arena(), 'bush', { col: 6, row: 4 }).layout
    expect(coverBetween(own, { col: 0, row: 4 }, 1, { col: 6, row: 4 }, 1).cover).toBe('none')
  })

  it('offene Tür und Fenster lassen durch', () => {
    let l = addWall(arena(), { x: 3, y: 0 }, { x: 3, y: 10 })
    l = setDoor(l, unitKey({ x1: 3, y1: 4, x2: 3, y2: 5 }), 'window')
    expect(coverBetween(l, { col: 2, row: 4 }, 1, { col: 4, row: 4 }, 1).cover).toBe('none')
  })
})
