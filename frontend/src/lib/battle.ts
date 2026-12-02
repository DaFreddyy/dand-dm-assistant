/** Battlemap: Raster, Abstände und Bewegung (Regeln 2024: jedes Feld 1,5 m, auch diagonal). */

export type Size = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan'

export const SIZES: { value: Size; label: string; squares: number }[] = [
  { value: 'tiny', label: 'Winzig', squares: 1 },
  { value: 'small', label: 'Klein', squares: 1 },
  { value: 'medium', label: 'Mittelgroß', squares: 1 },
  { value: 'large', label: 'Groß', squares: 2 },
  { value: 'huge', label: 'Riesig', squares: 3 },
  { value: 'gargantuan', label: 'Gigantisch', squares: 4 },
]

export const SQUARE_M = 1.5

export function squares(size: Size | null | undefined): number {
  return SIZES.find((s) => s.value === size)?.squares ?? 1
}

export type Cell = { col: number; row: number }

export type Grid = {
  size: number // Kantenlänge eines Felds in Bildpixeln
  offsetX: number
  offsetY: number
  cols: number
  rows: number
}

/** Raster einer Karte – null, wenn keins eingestellt ist. */
export function gridOf(map: {
  grid_size_px?: number | null
  grid_offset_x?: number | null
  grid_offset_y?: number | null
  width?: number | null
  height?: number | null
}): Grid | null {
  const size = map.grid_size_px
  if (!size || size < 4 || !map.width || !map.height) return null
  const offsetX = mod(map.grid_offset_x ?? 0, size)
  const offsetY = mod(map.grid_offset_y ?? 0, size)
  return {
    size,
    offsetX,
    offsetY,
    cols: Math.max(1, Math.floor((map.width - offsetX) / size)),
    rows: Math.max(1, Math.floor((map.height - offsetY) / size)),
  }
}

function mod(n: number, m: number) {
  return ((n % m) + m) % m
}

/** Linke obere Ecke eines Felds in Bildpixeln. */
export function cellOrigin(grid: Grid, cell: Cell) {
  return { x: grid.offsetX + cell.col * grid.size, y: grid.offsetY + cell.row * grid.size }
}

/** Feld unter einem Bildpunkt (auf die Karte begrenzt). */
export function cellAt(grid: Grid, x: number, y: number, footprint = 1): Cell {
  return clampCell(grid, {
    col: Math.floor((x - grid.offsetX) / grid.size),
    row: Math.floor((y - grid.offsetY) / grid.size),
  }, footprint)
}

/** Figur so platzieren, dass ihr ganzer Platz auf der Karte liegt. */
export function clampCell(grid: Grid, cell: Cell, footprint = 1): Cell {
  return {
    col: Math.min(Math.max(0, cell.col), Math.max(0, grid.cols - footprint)),
    row: Math.min(Math.max(0, cell.row), Math.max(0, grid.rows - footprint)),
  }
}

/** Felder zwischen zwei Feldern (jede Diagonale zählt 1 – Regeln 2024). */
export function squaresBetween(a: Cell, b: Cell): number {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row))
}

/** Abstand zwischen zwei Figuren in Feldern: von Kante zu Kante (große Kreaturen belegen mehr Felder).
 *  Benachbarte Figuren haben Abstand 1 (= 1,5 m, in Reichweite eines Nahkampfangriffs). */
export function tokenDistance(a: Cell, sizeA: number, b: Cell, sizeB: number): number {
  const gap = (a0: number, sa: number, b0: number, sb: number) =>
    Math.max(0, b0 - (a0 + sa - 1), a0 - (b0 + sb - 1))
  return Math.max(gap(a.col, sizeA, b.col, sizeB), gap(a.row, sizeA, b.row, sizeB))
}

export function meters(nSquares: number): number {
  return nSquares * SQUARE_M
}

/** 7.5 → „7,5 m“, 9 → „9 m“ */
export function formatMeters(m: number): string {
  const rounded = Math.round(m * 10) / 10
  return `${String(rounded).replace('.', ',')} m`
}

/** Bewegungsrate aus Freitext: erste Zahl in Metern („9 m, Fliegen 18 m“ → 9; „30 ft.“ → 9). */
export function parseSpeed(text: string | null | undefined): number | null {
  if (!text) return null
  const match = /(\d+(?:[.,]\d+)?)\s*(m\b|meter|ft|fuß|fuss|feet)?/i.exec(text)
  if (!match) return null
  const value = Number.parseFloat(match[1].replace(',', '.'))
  if (!Number.isFinite(value)) return null
  const unit = (match[2] ?? 'm').toLowerCase()
  return unit === 'm' || unit === 'meter' ? value : Math.round((value / 5) * SQUARE_M * 10) / 10
}

/** „6 / 9 m“ – zurückgelegt / Bewegungsrate */
export function movementLabel(movedSquares: number, speed: number | null): string {
  const moved = formatMeters(meters(movedSquares))
  if (speed === null) return moved
  return `${moved.replace(' m', '')} / ${formatMeters(speed)}`
}

export function sameCell(a: Cell | null | undefined, b: Cell | null | undefined): boolean {
  return !!a && !!b && a.col === b.col && a.row === b.row
}

/** Freies Feld in der Nähe (Spirale um den Startpunkt) – für „Alle platzieren“. */
export function freeCellNear(grid: Grid, start: Cell, occupied: Set<string>, footprint = 1): Cell {
  const key = (c: Cell) => `${c.col}:${c.row}`
  const fits = (c: Cell) => {
    for (let dc = 0; dc < footprint; dc++)
      for (let dr = 0; dr < footprint; dr++) if (occupied.has(key({ col: c.col + dc, row: c.row + dr }))) return false
    return true
  }
  const maxRadius = Math.max(grid.cols, grid.rows)
  for (let r = 0; r <= maxRadius; r++) {
    for (let dr = -r; dr <= r; dr++) {
      for (let dc = -r; dc <= r; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue
        const c = clampCell(grid, { col: start.col + dc, row: start.row + dr }, footprint)
        if (fits(c)) return c
      }
    }
  }
  return clampCell(grid, start, footprint)
}

export function occupiedCells(tokens: { col: number | null; row: number | null; size: Size }[], exceptIndex = -1) {
  const out = new Set<string>()
  tokens.forEach((t, i) => {
    if (i === exceptIndex || t.col === null || t.row === null) return
    const n = squares(t.size)
    for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) out.add(`${t.col + dc}:${t.row + dr}`)
  })
  return out
}
