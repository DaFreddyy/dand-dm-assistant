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

  for (const t of MAP_TEMPLATES)
    it(`${t.key}: baut fehlerfrei und gültig`, () => {
      const { layout, problems } = t.build()
      expect(problems).toEqual([])
      const { cols, rows, data } = layout
      expect([cols, rows]).toEqual([t.cols, t.rows])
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
      expect(data.ambient).toBe(t.ambient)
      if (t.ambient === 'dark') expect(lightSources(layout).length, `${t.key}: Lichtquelle`).toBeGreaterThan(0)
      expect((data.labels ?? []).length, `${t.key}: Beschriftungen`).toBeGreaterThan(0)
    })

  it('alle begehbaren Felder zusammenhängend (Türen und Geheimtüren als Durchgang)', () => {
    for (const t of MAP_TEMPLATES) if (!t.disconnected) expect(t.build().connected, t.key).toBe(true)
  })
})
