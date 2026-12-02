import { describe, expect, it } from 'vitest'
import { type AreaGeometry, affected, areaOutline, areaTitle, directionTo, inArea, snapHalf } from './areas'

const base = { direction: 0, width_m: 1.5 }
const area = (a: Partial<AreaGeometry>): AreaGeometry => ({ shape: 'sphere', origin_x: 0, origin_y: 0, size_m: 3, ...base, ...a })

describe('inArea', () => {
  it('Kugel: Radius in Metern, 1 Feld = 1,5 m', () => {
    const a = area({ shape: 'sphere', origin_x: 5, origin_y: 5, size_m: 6 }) // Radius 4 Felder
    expect(inArea(a, 5, 9)).toBe(true)
    expect(inArea(a, 8.5, 6.5)).toBe(true) // √(3,5²+1,5²) ≈ 3,8
    expect(inArea(a, 9, 6.5)).toBe(false) // ≈ 4,3
  })

  it('Kegel: Breite an jeder Stelle = Abstand zum Ursprung', () => {
    const a = area({ shape: 'cone', origin_x: 0, origin_y: 0, size_m: 4.5 }) // 3 Felder nach rechts
    expect(inArea(a, 0.5, 0)).toBe(true)
    expect(inArea(a, 2, 1)).toBe(true) // Halbbreite bei u=2 ist 1
    expect(inArea(a, 2, 1.1)).toBe(false)
    expect(inArea(a, 3.5, 0)).toBe(false) // zu weit
    expect(inArea(a, -0.5, 0)).toBe(false) // hinter dem Ursprung
  })

  it('Linie mit Breite, gedreht', () => {
    const a = area({ shape: 'line', origin_x: 0, origin_y: 0, size_m: 9, direction: 90 }) // 6 Felder nach unten
    expect(inArea(a, 0.5, 5.5)).toBe(true)
    expect(inArea(a, 0.8, 3)).toBe(false) // breiter als ½ Feld zur Seite
    expect(inArea(a, 0, 6.5)).toBe(false)
  })

  it('Würfel: Ursprung in der Mitte einer Seite', () => {
    const a = area({ shape: 'cube', origin_x: 2, origin_y: 3, size_m: 4.5 }) // 3×3 Felder nach rechts
    expect(inArea(a, 2.5, 3)).toBe(true)
    expect(inArea(a, 4.5, 4.5)).toBe(true)
    expect(inArea(a, 4.5, 4.6)).toBe(false)
    expect(inArea(a, 1.5, 3)).toBe(false)
  })
})

describe('affected', () => {
  it('zählt Figuren, deren Feldmittelpunkt im Bereich liegt – auch große', () => {
    const fireball = area({ shape: 'sphere', origin_x: 5, origin_y: 5, size_m: 3 }) // Radius 2 Felder
    const tokens = [
      { id: 1, col: 5, row: 5, size: 'medium' as const }, // Mitte 5,5/5,5 → drin
      { id: 2, col: 7, row: 5, size: 'medium' as const }, // 7,5/5,5 → 2,55 → draußen
      { id: 3, col: 6, row: 6, size: 'large' as const }, // Feld 6/6 → Mitte 6,5/6,5 → 2,12 → draußen; …
      { id: 4, col: null, row: null, size: 'medium' as const },
      { id: 5, col: 2, row: 3, size: 'large' as const }, // Feld 3/4 → 3,5/4,5 → 1,58 → drin
    ]
    expect(affected(fireball, tokens)).toEqual(new Set([1, 5]))
  })
})

describe('Hilfen', () => {
  it('rastet auf halbe Felder und 15°-Schritte', () => {
    expect(snapHalf(2.3)).toBe(2.5)
    expect(snapHalf(2.2)).toBe(2)
    expect(directionTo(0, 0, 1, 0)).toBe(0)
    expect(directionTo(0, 0, 0, 1)).toBe(90)
    expect(directionTo(0, 0, -1, -1)).toBe(225)
    expect(directionTo(0, 0, 1, 0.1)).toBe(0)
  })

  it('liefert Umrisse in Bildpixeln', () => {
    const grid = { size: 10, offsetX: 5, offsetY: 0 }
    expect(areaOutline(area({ shape: 'sphere', origin_x: 1, origin_y: 2, size_m: 3 }), grid)).toEqual({ kind: 'circle', cx: 15, cy: 20, r: 20 })
    expect(areaOutline(area({ shape: 'cone', origin_x: 0, origin_y: 0, size_m: 3 }), grid)).toEqual({
      kind: 'polygon',
      points: '5,0 25,-10 25,10',
    })
  })

  it('benennt Bereiche', () => {
    expect(areaTitle({ ...area({ shape: 'cone', size_m: 4.5 }), label: 'Brennende Hände' })).toBe('Brennende Hände · Kegel 4,5 m')
    expect(areaTitle(area({ shape: 'sphere', size_m: 6 }))).toBe('Kugel 6 m')
  })
})
