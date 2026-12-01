import { describe, expect, it } from 'vitest'
import { fromLatLng, normalizeRect, toLatLng } from './mapcoords'

describe('Kartenkoordinaten', () => {
  it('rechnet normiert ↔ Leaflet hin und zurück', () => {
    expect(toLatLng(0, 0, 400, 200)).toEqual([200, 0]) // oben links
    expect(toLatLng(1, 1, 400, 200)).toEqual([0, 400]) // unten rechts
    expect(fromLatLng(...toLatLng(0.25, 0.75, 400, 200), 400, 200)).toEqual({ x: 0.25, y: 0.75 })
  })

  it('begrenzt auf die Karte', () => {
    expect(fromLatLng(500, -20, 400, 200)).toEqual({ x: 0, y: 0 })
  })

  it('sortiert Rechteck-Ecken', () => {
    expect(normalizeRect({ x1: 0.8, y1: 0.9, x2: 0.2, y2: -0.1 })).toEqual({ x1: 0.2, y1: 0, x2: 0.8, y2: 0.9 })
  })
})
