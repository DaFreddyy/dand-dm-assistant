import { describe, expect, it } from 'vitest'
import { forceLayout, initials, neighbours } from './graph'

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

describe('forceLayout', () => {
  it('setzt verbundene Knoten näher zusammen als unverbundene', () => {
    const keys = ['a', 'b', 'c', 'd', 'e', 'f']
    const pos = forceLayout(keys, [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'c' },
      { source: 'a', target: 'c' },
      { source: 'd', target: 'e' },
      { source: 'e', target: 'f' },
      { source: 'd', target: 'f' },
    ])
    expect(dist(pos.get('a')!, pos.get('b')!)).toBeLessThan(dist(pos.get('a')!, pos.get('e')!))
    expect(dist(pos.get('d')!, pos.get('f')!)).toBeLessThan(dist(pos.get('c')!, pos.get('f')!))
  })

  it('bleibt im Bild und ist deterministisch', () => {
    const keys = Array.from({ length: 30 }, (_, i) => `n${i}`)
    const edges = keys.slice(1).map((k, i) => ({ source: keys[i], target: k }))
    const a = forceLayout(keys, edges, { width: 800, height: 600 })
    const b = forceLayout(keys, edges, { width: 800, height: 600 })
    for (const k of keys) {
      const p = a.get(k)!
      expect(p).toEqual(b.get(k))
      expect(p.x).toBeGreaterThanOrEqual(40)
      expect(p.x).toBeLessThanOrEqual(760)
      expect(p.y).toBeGreaterThanOrEqual(40)
      expect(p.y).toBeLessThanOrEqual(560)
    }
  })

  it('kommt mit 0 und 1 Knoten aus', () => {
    expect(forceLayout([], []).size).toBe(0)
    expect(forceLayout(['x'], [], { width: 100, height: 100 }).get('x')).toEqual({ x: 50, y: 50 })
  })
})

describe('Hilfen', () => {
  it('findet Nachbarn in beide Richtungen', () => {
    expect([...neighbours('b', [{ source: 'a', target: 'b' }, { source: 'b', target: 'c' }, { source: 'c', target: 'd' }])].sort()).toEqual([
      'a',
      'b',
      'c',
    ])
  })

  it('bildet Initialen', () => {
    expect(initials('Gundren Steinsucher der Ältere')).toBe('GS')
    expect(initials('  sildar ')).toBe('S')
  })
})
