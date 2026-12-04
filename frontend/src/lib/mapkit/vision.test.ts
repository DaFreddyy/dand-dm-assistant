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
