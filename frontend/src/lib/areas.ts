/**
 * Wirkungsbereiche (Regeln 2024) auf dem Raster. Alle Koordinaten in Feldeinheiten
 * (1 = ein Feld = 1,5 m; 0.5 = Feldmitte), Richtung in Grad (0 = rechts, im Uhrzeigersinn).
 *
 * Betroffen ist eine Figur, wenn der Mittelpunkt mindestens eines ihrer Felder im Bereich liegt.
 */
import { type Grid, SQUARE_M, squares, type Size } from './battle'

export type AreaShape = 'cone' | 'sphere' | 'line' | 'cube' | 'cylinder'

export type AreaGeometry = {
  shape: AreaShape | string
  origin_x: number
  origin_y: number
  direction: number
  size_m: number
  width_m: number
}

export const AREA_SHAPES: { value: AreaShape; label: string; sizeLabel: string; defaultM: number }[] = [
  { value: 'cone', label: 'Kegel', sizeLabel: 'Länge', defaultM: 4.5 },
  { value: 'sphere', label: 'Kugel', sizeLabel: 'Radius', defaultM: 6 },
  { value: 'line', label: 'Linie', sizeLabel: 'Länge', defaultM: 9 },
  { value: 'cube', label: 'Würfel', sizeLabel: 'Kante', defaultM: 4.5 },
  { value: 'cylinder', label: 'Zylinder', sizeLabel: 'Radius', defaultM: 3 },
]

export const AREA_COLORS = [
  { value: '#f97316', label: 'Feuer' },
  { value: '#38bdf8', label: 'Kälte' },
  { value: '#a3e635', label: 'Gift' },
  { value: '#c084fc', label: 'Magie' },
  { value: '#facc15', label: 'Licht' },
]

const EPS = 1e-6

export function isRound(shape: string) {
  return shape === 'sphere' || shape === 'cylinder'
}

/** Auf halbe Felder einrasten (Feldecken und -mitten). */
export function snapHalf(v: number) {
  return Math.round(v * 2) / 2
}

/** Richtung vom Ursprung zum Punkt, auf 15° gerastet. */
export function directionTo(ox: number, oy: number, x: number, y: number, step = 15): number {
  if (Math.abs(x - ox) < EPS && Math.abs(y - oy) < EPS) return 0
  const deg = (Math.atan2(y - oy, x - ox) * 180) / Math.PI
  return ((Math.round(deg / step) * step) % 360 + 360) % 360
}

/** Punkt (in Feldeinheiten) in die Achsen des Bereichs drehen: u = entlang, v = quer. */
function local(a: AreaGeometry, x: number, y: number) {
  const rad = (a.direction * Math.PI) / 180
  const dx = x - a.origin_x
  const dy = y - a.origin_y
  return { u: dx * Math.cos(rad) + dy * Math.sin(rad), v: -dx * Math.sin(rad) + dy * Math.cos(rad) }
}

export function inArea(a: AreaGeometry, x: number, y: number): boolean {
  const size = a.size_m / SQUARE_M
  if (isRound(a.shape)) return Math.hypot(x - a.origin_x, y - a.origin_y) <= size + EPS
  const { u, v } = local(a, x, y)
  switch (a.shape) {
    case 'cone':
      return u > EPS && u <= size + EPS && Math.abs(v) <= u / 2 + EPS
    case 'line':
      return u >= -EPS && u <= size + EPS && Math.abs(v) <= a.width_m / SQUARE_M / 2 + EPS
    case 'cube':
      return u >= -EPS && u <= size + EPS && Math.abs(v) <= size / 2 + EPS
    default:
      return false
  }
}

/** IDs der Figuren, die mindestens mit einem Feldmittelpunkt im Bereich stehen. */
export function affected(
  a: AreaGeometry,
  tokens: { id: number; col: number | null; row: number | null; size: Size }[],
  /** gebaute Karte: Erreicht die Wirkung dieses Feld (Wirkungslinie vom Ursprung, Wände)? */
  reach?: (col: number, row: number) => boolean,
): Set<number> {
  const out = new Set<number>()
  for (const t of tokens) {
    if (t.col === null || t.row === null) continue
    const n = squares(t.size)
    outer: for (let dc = 0; dc < n; dc++)
      for (let dr = 0; dr < n; dr++)
        if (inArea(a, t.col + dc + 0.5, t.row + dr + 0.5) && (!reach || reach(t.col + dc, t.row + dr))) {
          out.add(t.id)
          break outer
        }
  }
  return out
}

/** Umriss in Bildpixeln: Kreis oder Polygon. */
export function areaOutline(
  a: AreaGeometry,
  grid: Pick<Grid, 'size' | 'offsetX' | 'offsetY'>,
): { kind: 'circle'; cx: number; cy: number; r: number } | { kind: 'polygon'; points: string } {
  const px = (x: number) => grid.offsetX + x * grid.size
  const py = (y: number) => grid.offsetY + y * grid.size
  const size = a.size_m / SQUARE_M
  if (isRound(a.shape)) return { kind: 'circle', cx: px(a.origin_x), cy: py(a.origin_y), r: size * grid.size }
  const half =
    a.shape === 'cone' ? size / 2 : a.shape === 'line' ? a.width_m / SQUARE_M / 2 : size / 2
  const corners: [number, number][] =
    a.shape === 'cone'
      ? [
          [0, 0],
          [size, -half],
          [size, half],
        ]
      : [
          [0, -half],
          [size, -half],
          [size, half],
          [0, half],
        ]
  const rad = (a.direction * Math.PI) / 180
  const points = corners
    .map(([u, v]) => {
      const x = a.origin_x + u * Math.cos(rad) - v * Math.sin(rad)
      const y = a.origin_y + u * Math.sin(rad) + v * Math.cos(rad)
      return `${round(px(x))},${round(py(y))}`
    })
    .join(' ')
  return { kind: 'polygon', points }
}

function round(n: number) {
  return Math.round(n * 100) / 100
}

export function areaTitle(a: AreaGeometry & { label?: string | null }): string {
  const shape = AREA_SHAPES.find((s) => s.value === a.shape)
  const size = `${String(a.size_m).replace('.', ',')} m`
  return [a.label, `${shape?.label ?? a.shape} ${size}`].filter(Boolean).join(' · ')
}

/** Felder um den Bereich, die die Wirkung nicht erreicht (hinter Wänden) – zum Aussparen beim Zeichnen. */
export function blockedCells(a: AreaGeometry, reach: (col: number, row: number) => boolean, cols: number, rows: number): { col: number; row: number }[] {
  const size = Math.max(a.size_m, a.width_m ?? 0) / SQUARE_M
  const out: { col: number; row: number }[] = []
  const c0 = Math.max(0, Math.floor(a.origin_x - size - 1))
  const c1 = Math.min(cols - 1, Math.ceil(a.origin_x + size + 1))
  const r0 = Math.max(0, Math.floor(a.origin_y - size - 1))
  const r1 = Math.min(rows - 1, Math.ceil(a.origin_y + size + 1))
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (!reach(c, r)) out.push({ col: c, row: r })
  return out
}
