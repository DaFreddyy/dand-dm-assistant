import { describe, expect, it } from 'vitest'
import { addWall, emptyLayout, paintCells } from './edit'
import { hasOpenings, levelDistance, lookAcross, visibleAcross } from './levels'
import { coverBetween } from './rules'

const idx = (cols: number, c: number, r: number) => r * cols + c
const one = (col: number, row: number) => ({ col, row, size: 1 })

/** Halle 12×6: oben eine Galerie (Spalten 0–3), daneben Luftraum über der Halle */
function hall() {
  const lower = emptyLayout(12, 6, 'stone_floor')
  const cells = []
  for (let r = 0; r < 6; r++) for (let c = 4; c < 12; c++) cells.push({ col: c, row: r })
  const upper = paintCells(emptyLayout(12, 6, 'wood_planks'), cells, 'open_air')
  return { lower, upper }
}

describe('Sicht zwischen Stockwerken', () => {
  it('von der Galeriekante in die Halle, aber nicht unter die eigene Galerie', () => {
    const { lower, upper } = hall()
    expect(hasOpenings(upper)).toBe(true)
    expect(hasOpenings(lower)).toBe(false)
    const seen = visibleAcross(upper, 1, [one(3, 2)], lower, 0)
    expect(seen.has(idx(12, 8, 2))).toBe(true)
    expect(seen.has(idx(12, 11, 5))).toBe(true)
    expect(seen.has(idx(12, 1, 2))).toBe(false)
  })

  it('weit hinten auf der Galerie sieht man nur den fernen Teil der Halle', () => {
    const { lower, upper } = hall()
    const seen = visibleAcross(upper, 1, [one(0, 2)], lower, 0)
    expect(seen.has(idx(12, 4, 2))).toBe(false)
    expect(seen.has(idx(12, 10, 2))).toBe(true)
  })

  it('Wände der unteren Ebene blockieren den Rest des Blicks', () => {
    const { upper } = hall()
    const lower = addWall(emptyLayout(12, 6, 'stone_floor'), { x: 9, y: 0 }, { x: 9, y: 6 })
    const seen = visibleAcross(upper, 1, [one(3, 2)], lower, 0)
    expect(seen.has(idx(12, 7, 2))).toBe(true)
    expect(seen.has(idx(12, 10, 2))).toBe(false)
  })

  it('ohne Öffnung und über zwei Ebenen: nichts', () => {
    const { lower } = hall()
    const closed = emptyLayout(12, 6, 'wood_planks')
    expect(visibleAcross(closed, 1, [one(3, 2)], lower, 0).size).toBe(0)
    expect(visibleAcross(hall().upper, 2, [one(3, 2)], lower, 0).size).toBe(0)
  })

  it('Fernkampf von unten nach oben: frei, hinter Geländer halbe Deckung, unter der Galerie volle', () => {
    const { lower, upper } = hall()
    expect(lookAcross(lower, 0, one(8, 2), upper, 1, one(3, 2))).toEqual({ cover: 'none', source: null })
    const railed = addWall(upper, { x: 4, y: 0 }, { x: 4, y: 6 }, 'railing')
    expect(lookAcross(lower, 0, one(8, 2), railed, 1, one(3, 2))).toEqual({ cover: 'half', source: 'Geländer' })
    // wer oben hinter dem Geländer schießt, gibt dem Ziel unten keine Deckung
    expect(lookAcross(railed, 1, one(3, 2), lower, 0, one(8, 2)).cover).toBe('none')
    expect(lookAcross(lower, 0, one(1, 2), upper, 1, one(2, 2))).toEqual({ cover: 'total', source: 'Decke' })
    expect(lookAcross(upper, 1, one(2, 2), lower, 0, one(1, 2))).toEqual({ cover: 'total', source: 'Boden' })
  })

  it('Geländer gibt auf derselben Ebene halbe Deckung und blockiert die Sicht nicht', () => {
    const l = addWall(emptyLayout(6, 3, 'wood_planks'), { x: 3, y: 0 }, { x: 3, y: 3 }, 'railing')
    expect(coverBetween(l, { col: 0, row: 1 }, 1, { col: 4, row: 1 }, 1)).toEqual({ cover: 'half', source: 'Geländer' })
  })

  it('Abstand: waagerecht oder ein Stockwerk (3 m), je nachdem was größer ist', () => {
    expect(levelDistance({ col: 0, row: 0 }, 1, 1, { col: 0, row: 0 }, 1, 0)).toBe(2)
    expect(levelDistance({ col: 0, row: 0 }, 1, 1, { col: 6, row: 0 }, 1, 0)).toBe(6)
    expect(levelDistance({ col: 0, row: 0 }, 1, 0, { col: 1, row: 0 }, 1, 0)).toBe(1)
  })
})
