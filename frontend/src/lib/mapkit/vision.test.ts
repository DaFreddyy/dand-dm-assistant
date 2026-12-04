import { describe, expect, it } from 'vitest'
import { addObject, addRoom, emptyLayout, paintCells, setDoor, unitKey } from './edit'
import { cellRevealed, visibleCells } from './vision'

const idx = (cols: number, c: number, r: number) => r * cols + c

describe('Sichtlinien', () => {
  it('freie Fläche: alles sichtbar, Sichtweite begrenzt', () => {
    const l = emptyLayout(8, 6, 'grass')
    expect(visibleCells(l, [{ col: 0, row: 0, size: 1 }]).size).toBe(48)
    const near = visibleCells(l, [{ col: 0, row: 0, size: 1 }], 2)
    expect(near.has(idx(8, 2, 2))).toBe(true)
    expect(near.has(idx(8, 3, 0))).toBe(false)
  })

  it('Raum: von außen sieht man nicht hinein, durch die offene Tür schon', () => {
    // Raum Felder 2..5 × 2..5 mit Wänden rundum
    let l = addRoom(emptyLayout(10, 10, 'grass'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const outside = { col: 3, row: 0, size: 1 }
    let seen = visibleCells(l, [outside])
    expect(seen.has(idx(10, 3, 3))).toBe(false) // Innenraum
    expect(seen.has(idx(10, 3, 1))).toBe(true) // davor
    expect(seen.has(idx(10, 3, 8))).toBe(false) // hinter dem Raum
    // geschlossene Tür blockiert, offene nicht
    l = setDoor(l, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'door')
    expect(visibleCells(l, [outside]).has(idx(10, 3, 3))).toBe(false)
    l = setDoor(l, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'door_open')
    seen = visibleCells(l, [outside])
    expect(seen.has(idx(10, 3, 3))).toBe(true)
    expect(seen.has(idx(10, 3, 4))).toBe(true)
    // Fenster lassen durchsehen
    let w = addRoom(emptyLayout(10, 10, 'grass'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    w = setDoor(w, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'window')
    expect(visibleCells(w, [outside]).has(idx(10, 3, 3))).toBe(true)
  })

  it('Säule und Fels werfen Schatten, sind aber selbst sichtbar', () => {
    let l = emptyLayout(9, 3, 'stone_floor')
    l = addObject(l, 'pillar', { col: 3, row: 1 }).layout
    const seen = visibleCells(l, [{ col: 0, row: 1, size: 1 }])
    expect(seen.has(idx(9, 3, 1))).toBe(true)
    expect(seen.has(idx(9, 8, 1))).toBe(false) // genau dahinter
    expect(seen.has(idx(9, 8, 0))).toBe(true) // seitlich vorbei
    const rock = paintCells(emptyLayout(9, 3, 'grass'), [{ col: 4, row: 0 }, { col: 4, row: 1 }, { col: 4, row: 2 }], 'rock_wall')
    const behind = visibleCells(rock, [{ col: 0, row: 1, size: 1 }])
    expect(behind.has(idx(9, 4, 1))).toBe(true)
    expect(behind.has(idx(9, 6, 1))).toBe(false)
  })

  it('mehrere SC zusammen; aufgedeckte Rechtecke', () => {
    const l = addRoom(emptyLayout(10, 10, 'grass'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const both = visibleCells(l, [
      { col: 3, row: 0, size: 1 },
      { col: 3, row: 3, size: 1 },
    ])
    expect(both.has(idx(10, 4, 4))).toBe(true) // innen über den zweiten SC
    expect(both.has(idx(10, 0, 0))).toBe(true)
    expect(cellRevealed([{ x1: 0, y1: 0, x2: 0.5, y2: 0.5 }], 10, 10, 4, 4)).toBe(true)
    expect(cellRevealed([{ x1: 0, y1: 0, x2: 0.5, y2: 0.5 }], 10, 10, 5, 4)).toBe(false)
  })
})

describe('Wirkungsbereiche an Wänden', () => {
  it('Feuerball im Raum erreicht nichts hinter der Wand, durch die offene Tür schon', async () => {
    const { effectReach } = await import('./vision')
    const { affected } = await import('@/lib/areas')
    // Raum 2..5 × 2..5, Ursprung mitten im Raum
    let l = addRoom(emptyLayout(10, 10, 'stone_floor'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const reach = effectReach(l, 4, 4)
    expect(reach(3, 3)).toBe(true)
    expect(reach(1, 4)).toBe(false) // hinter der linken Wand
    const ball = { shape: 'sphere', origin_x: 4, origin_y: 4, direction: 0, size_m: 6, width_m: 1.5 }
    const tokens = [
      { id: 1, col: 3, row: 3, size: 'medium' as const },
      { id: 2, col: 0, row: 4, size: 'medium' as const },
      { id: 3, col: 7, row: 4, size: 'medium' as const },
    ]
    expect([...affected(ball, tokens)].sort()).toEqual([1, 2, 3]) // ohne Karte: alles im Radius
    expect([...affected(ball, tokens, reach)]).toEqual([1])
    // rechte Wand bekommt eine offene Tür auf Höhe der Figur 3
    l = setDoor(l, unitKey({ x1: 6, y1: 4, x2: 6, y2: 5 }), 'door_open')
    expect([...affected(ball, tokens, effectReach(l, 4, 4))].sort()).toEqual([1, 3])
    // Fenster halten die Wirkung auf
    l = setDoor(l, unitKey({ x1: 6, y1: 4, x2: 6, y2: 5 }), 'window')
    expect([...affected(ball, tokens, effectReach(l, 4, 4))]).toEqual([1])
  })

  it('Ursprung genau auf einer Wand: diese Wand zählt nicht', async () => {
    const { effectReach } = await import('./vision')
    const l = addRoom(emptyLayout(10, 10, 'stone_floor'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    // Ursprung auf der oberen Wand (y = 2): beide Seiten erreichbar
    const reach = effectReach(l, 4, 2)
    expect(reach(4, 1)).toBe(true)
    expect(reach(4, 2)).toBe(true)
  })
})
