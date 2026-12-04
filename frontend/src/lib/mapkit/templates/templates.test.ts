import { describe, expect, it } from 'vitest'
import { OBJECT_BY_ID, TERRAIN_BY_ID } from '../catalog'
import { lightSources } from '../vision'
import { MAP_TEMPLATES, TEMPLATE_CATEGORIES } from './index'

describe('Kartenvorlagen', () => {
  it('Schlüssel und Namen eindeutig, Kategorie bekannt, Hinweis kurz', () => {
    expect(new Set(MAP_TEMPLATES.map((t) => t.key)).size).toBe(MAP_TEMPLATES.length)
    expect(new Set(MAP_TEMPLATES.map((t) => t.name)).size).toBe(MAP_TEMPLATES.length)
    for (const t of MAP_TEMPLATES) {
      expect(TEMPLATE_CATEGORIES.some((c) => c.key === t.category), t.key).toBe(true)
      expect(t.hint.length, t.key).toBeLessThanOrEqual(90)
    }
  })

  const all = MAP_TEMPLATES.flatMap((t) => [
    { key: t.key, t, build: t.build, ambient: t.ambient, base: true },
    ...(t.floors ?? []).map((f) => ({ key: `${t.key}@${f.level}`, t, build: f.build, ambient: undefined, base: false })),
  ])
  for (const { key, t, build, ambient, base } of all)
    it(`${key}: baut fehlerfrei und gültig`, () => {
      const { layout, problems } = build()
      expect(problems).toEqual([])
      const { cols, rows, data } = layout
      expect([cols, rows], key).toEqual([t.cols, t.rows])
      expect(cols).toBeLessThanOrEqual(60)
      expect(rows).toBeLessThanOrEqual(60)
      expect(data.terrain).toHaveLength(cols * rows)
      expect(data.palette.length).toBeLessThanOrEqual(64)
      for (const id of data.palette) expect(TERRAIN_BY_ID.has(id), id).toBe(true)
      for (const o of data.objects ?? []) expect(OBJECT_BY_ID.has(o.type), o.type).toBe(true)
      for (const w of data.walls ?? []) {
        for (const [x, y] of [
          [w.x1, w.y1],
          [w.x2, w.y2],
        ])
          expect(x >= 0 && y >= 0 && x <= cols && y <= rows, `${t.key} Wand ${JSON.stringify(w)}`).toBe(true)
        const dx = Math.abs(w.x2 - w.x1)
        const dy = Math.abs(w.y2 - w.y1)
        expect(dx === 0 || dy === 0 || dx === dy).toBe(true)
      }
      if (ambient) expect(data.ambient).toBe(ambient)
      if (data.ambient === 'dark') expect(lightSources(layout).length, `${key}: Lichtquelle`).toBeGreaterThan(0)
      if (base) expect((data.labels ?? []).length, `${key}: Beschriftungen`).toBeGreaterThan(0)
    })

  it('Stockwerke: Treppen und Leitern haben ihr Gegenstück an derselben Stelle', () => {
    for (const t of MAP_TEMPLATES) {
      if (!t.floors) continue
      const levels = new Map<number, ReturnType<typeof t.build>['layout']>([[0, t.build().layout], ...t.floors.map((f) => [f.level, f.build().layout] as const)])
      for (const [level, layout] of levels)
        for (const o of layout.data.objects ?? []) {
          const twin = o.type === 'stairs_up' ? ['stairs_down', level + 1] : o.type === 'stairs_down' ? ['stairs_up', level - 1] : null
          if (!twin) continue
          const other = levels.get(twin[1] as number)
          expect(other, `${t.key}: ${o.type} auf ${level} ohne Stockwerk ${twin[1]}`).toBeTruthy()
          expect(
            other!.data.objects?.some((x) => x.type === twin[0] && x.col === o.col && x.row === o.row),
            `${t.key}: ${o.type} bei ${o.col},${o.row} (Ebene ${level}) ohne ${twin[0]}`,
          ).toBe(true)
        }
    }
  })

  it('alle begehbaren Felder zusammenhängend (Türen und Geheimtüren als Durchgang)', () => {
    for (const t of MAP_TEMPLATES) {
      if (t.disconnected) continue
      expect(t.build().connected, t.key).toBe(true)
      for (const f of t.floors ?? []) expect(f.build().connected, `${t.key}@${f.level}`).toBe(true)
    }
  })
})
