import { describe, expect, it } from 'vitest'
import type { Layout } from '@/api/mapkit'
import { OBJECT_BY_ID, TERRAIN_BY_ID } from './catalog'
import { unitKey, units } from './edit'
import { GENERATORS, type GeneratorKind, generate } from './generators'

const SOLID = new Set(['wall', 'window'])

/** Alle begehbaren Felder erreichbar? (Türen und Fallgitter gelten als offen, blockierende Gegenstände nicht) */
function connected(l: Layout) {
  const { cols, rows } = l
  const pal = l.data.palette ?? []
  const ter = l.data.terrain ?? []
  const blocked = new Uint8Array(cols * rows)
  for (const o of l.data.objects ?? [])
    if (OBJECT_BY_ID.get(o.type)?.blocksMove) for (let r = o.row; r < o.row + (o.h ?? 1); r++) for (let c = o.col; c < o.col + (o.w ?? 1); c++) blocked[r * cols + c] = 1
  const walk = (i: number) => ter[i] >= 0 && !TERRAIN_BY_ID.get(pal[ter[i]])?.blocksMove && !blocked[i]
  const solid = new Set<string>()
  for (const w of l.data.walls ?? []) if (SOLID.has(w.kind ?? 'wall')) for (const u of units(w)) solid.add(unitKey(u))
  let start = -1
  let total = 0
  for (let i = 0; i < cols * rows; i++) {
    if (!walk(i)) continue
    total++
    if (start < 0) start = i
  }
  const seen = new Uint8Array(cols * rows)
  const stack = [start]
  seen[start] = 1
  let n = 0
  while (stack.length) {
    const i = stack.pop()!
    n++
    const c = i % cols
    const r = (i - c) / cols
    const nb: [number, number, string][] = [
      [c + 1, r, unitKey({ x1: c + 1, y1: r, x2: c + 1, y2: r + 1 })],
      [c - 1, r, unitKey({ x1: c, y1: r, x2: c, y2: r + 1 })],
      [c, r + 1, unitKey({ x1: c, y1: r + 1, x2: c + 1, y2: r + 1 })],
      [c, r - 1, unitKey({ x1: c, y1: r, x2: c + 1, y2: r })],
    ]
    for (const [x, y, k] of nb) {
      const j = y * cols + x
      if (x < 0 || y < 0 || x >= cols || y >= rows || seen[j] || !walk(j) || solid.has(k)) continue
      seen[j] = 1
      stack.push(j)
    }
  }
  return { reached: n, total }
}

describe('Generatoren', () => {
  for (const g of GENERATORS) {
    describe(g.label, () => {
      it('ist bei gleichem Seed gleich, bei anderem anders', () => {
        const a = generate(g.kind, { cols: 25, rows: 20, density: 1, seed: 42 })
        const b = generate(g.kind, { cols: 25, rows: 20, density: 1, seed: 42 })
        const c = generate(g.kind, { cols: 25, rows: 20, density: 1, seed: 43 })
        expect(JSON.stringify(a)).toBe(JSON.stringify(b))
        expect(JSON.stringify(a)).not.toBe(JSON.stringify(c))
      })

      for (const [cols, rows] of [
        [15, 12],
        [25, 20],
        [40, 30],
      ]) {
        for (const density of [0, 1, 2] as const) {
          it(`${cols}×${rows}, Dichte ${density}: gültig, nichts überlappt, alles erreichbar`, () => {
            for (const seed of [1, 7, 1234]) {
              const l = generate(g.kind as GeneratorKind, { cols, rows, density, seed })
              expect(l.cols).toBeGreaterThanOrEqual(g.min[0])
              expect(l.data.terrain).toHaveLength(l.cols * l.rows)
              // Gegenstände im Feld, auf begehbarem Boden, ohne Überlappung
              const occ = new Set<string>()
              for (const o of l.data.objects ?? []) {
                for (let r = o.row; r < o.row + (o.h ?? 1); r++)
                  for (let c = o.col; c < o.col + (o.w ?? 1); c++) {
                    expect(c >= 0 && r >= 0 && c < l.cols && r < l.rows).toBe(true)
                    const t = l.data.palette![l.data.terrain![r * l.cols + c]]
                    expect(TERRAIN_BY_ID.get(t)?.blocksMove, `${o.type} auf ${t}`).toBeFalsy()
                    expect(occ.has(`${c}:${r}`), `${o.type} überlappt bei ${c}:${r} (Seed ${seed})`).toBe(false)
                    occ.add(`${c}:${r}`)
                  }
              }
              for (const w of l.data.walls ?? []) expect(Math.max(w.x1, w.x2) <= l.cols && Math.max(w.y1, w.y2) <= l.rows).toBe(true)
              const { reached, total } = connected(l)
              expect(reached, `${g.kind} Seed ${seed}: ${reached}/${total} erreichbar`).toBe(total)
              expect(total).toBeGreaterThan(l.cols * l.rows * 0.2)
            }
          })
        }
      }
    })
  }
})
