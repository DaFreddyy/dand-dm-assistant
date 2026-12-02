import { describe, expect, it } from 'vitest'
import {
  cellAt,
  cellOrigin,
  clampCell,
  formatMeters,
  freeCellNear,
  gridOf,
  meters,
  movementLabel,
  occupiedCells,
  parseSpeed,
  squaresBetween,
  tokenDistance,
} from './battle'

const map = { grid_size_px: 50, grid_offset_x: 10, grid_offset_y: -5, width: 1010, height: 500 }

describe('gridOf', () => {
  it('berechnet Felder und normiert den Versatz', () => {
    expect(gridOf(map)).toEqual({ size: 50, offsetX: 10, offsetY: 45, cols: 20, rows: 9 })
  })
  it('liefert null ohne Raster oder Bildgröße', () => {
    expect(gridOf({ ...map, grid_size_px: null })).toBeNull()
    expect(gridOf({ ...map, width: null })).toBeNull()
  })
})

describe('Rasterkoordinaten', () => {
  const grid = gridOf(map)!
  it('wandelt Feld ↔ Bildpunkt um', () => {
    expect(cellOrigin(grid, { col: 2, row: 1 })).toEqual({ x: 110, y: 95 })
    expect(cellAt(grid, 110, 95)).toEqual({ col: 2, row: 1 })
    expect(cellAt(grid, 159, 144)).toEqual({ col: 2, row: 1 })
  })
  it('hält große Figuren auf der Karte', () => {
    expect(cellAt(grid, 5000, 5000, 2)).toEqual({ col: 18, row: 7 })
    expect(clampCell(grid, { col: -3, row: 4 })).toEqual({ col: 0, row: 4 })
  })
})

describe('Abstände (Regeln 2024)', () => {
  it('zählt jede Diagonale als ein Feld', () => {
    expect(squaresBetween({ col: 0, row: 0 }, { col: 5, row: 0 })).toBe(5)
    expect(squaresBetween({ col: 0, row: 0 }, { col: 5, row: 5 })).toBe(5)
    expect(squaresBetween({ col: 0, row: 0 }, { col: 3, row: 5 })).toBe(5)
    expect(formatMeters(meters(5))).toBe('7,5 m')
  })
  it('misst zwischen Figuren von Kante zu Kante', () => {
    // nebeneinander = 1 Feld (Nahkampfreichweite)
    expect(tokenDistance({ col: 0, row: 0 }, 1, { col: 1, row: 1 }, 1)).toBe(1)
    // großer Oger (2×2) bei 3/3, Held bei 0/0 → nächstes Ogerfeld 3/3 → 3 Felder
    expect(tokenDistance({ col: 0, row: 0 }, 1, { col: 3, row: 3 }, 2)).toBe(3)
    expect(tokenDistance({ col: 6, row: 3 }, 1, { col: 3, row: 3 }, 2)).toBe(2)
  })
})

describe('parseSpeed', () => {
  it('liest die erste Zahl in Metern', () => {
    expect(parseSpeed('9 m')).toBe(9)
    expect(parseSpeed('9 m, Fliegen 18 m')).toBe(9)
    expect(parseSpeed('7,5 m')).toBe(7.5)
    expect(parseSpeed('12')).toBe(12)
  })
  it('rechnet Fuß um (5 ft = 1,5 m)', () => {
    expect(parseSpeed('30 ft.')).toBe(9)
    expect(parseSpeed('25 Fuß')).toBe(7.5)
  })
  it('ignoriert Leeres', () => {
    expect(parseSpeed(null)).toBeNull()
    expect(parseSpeed('fliegt')).toBeNull()
  })
})

describe('movementLabel', () => {
  it('zeigt Strecke und Bewegungsrate', () => {
    expect(movementLabel(4, 9)).toBe('6 / 9 m')
    expect(movementLabel(5, null)).toBe('7,5 m')
  })
})

describe('freeCellNear', () => {
  const grid = gridOf({ grid_size_px: 10, width: 50, height: 50 })!
  it('sucht spiralförmig ein freies Feld', () => {
    const occupied = occupiedCells([
      { col: 0, row: 0, size: 'medium' },
      { col: 1, row: 0, size: 'medium' },
      { col: null, row: null, size: 'medium' },
    ])
    expect(occupied).toEqual(new Set(['0:0', '1:0']))
    expect(freeCellNear(grid, { col: 0, row: 0 }, occupied)).toEqual({ col: 0, row: 1 })
  })
  it('berücksichtigt große Figuren', () => {
    const occupied = occupiedCells([{ col: 0, row: 0, size: 'large' }])
    expect(occupied.size).toBe(4)
    const cell = freeCellNear(grid, { col: 0, row: 0 }, occupied, 2)
    expect(occupiedCells([{ ...cell, size: 'large' }]).has('1:1')).toBe(false)
  })
})
