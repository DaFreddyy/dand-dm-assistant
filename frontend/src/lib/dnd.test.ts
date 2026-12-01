import { describe, expect, it } from 'vitest'
import { formatBonus, modifier, proficiencyBonus } from './dnd'

describe('dnd helpers', () => {
  it('berechnet Attributsmodifikatoren', () => {
    expect([1, 8, 9, 10, 11, 12, 15, 20, 30].map(modifier)).toEqual([-5, -1, -1, 0, 0, 1, 2, 5, 10])
    expect(modifier(null)).toBeNull()
  })

  it('formatiert Boni', () => {
    expect(formatBonus(3)).toBe('+3')
    expect(formatBonus(0)).toBe('+0')
    expect(formatBonus(-2)).toBe('−2')
    expect(formatBonus(null)).toBe('–')
  })

  it('kennt den Übungsbonus', () => {
    expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(proficiencyBonus)).toEqual([
      2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
    ])
  })
})
