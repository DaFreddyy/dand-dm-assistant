import { describe, expect, it } from 'vitest'
import { OBJECTS } from './catalog'
import { OBJECT_ART } from './objectArt'

describe('Gegenstandsgrafiken', () => {
  it('jeder Gegenstand hat eine Grafik und jede Grafik einen Gegenstand', () => {
    for (const o of OBJECTS) expect(OBJECT_ART[o.id], o.id).toBeTruthy()
    const ids = new Set(OBJECTS.map((o) => o.id))
    for (const k of Object.keys(OBJECT_ART)) expect(ids.has(k), k).toBe(true)
  })
  it('keine id-Verweise (Grafiken stehen beliebig oft auf einer Karte)', () => {
    for (const [k, svg] of Object.entries(OBJECT_ART)) {
      expect(svg, k).not.toMatch(/\bid=|url\(#/)
      expect(svg, k).not.toMatch(/NaN|undefined/)
    }
  })
})
