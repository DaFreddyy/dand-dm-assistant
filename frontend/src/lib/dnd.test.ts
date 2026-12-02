import { describe, expect, it } from 'vitest'
import { applyHp, formatBonus, hpConditionLabel, modifier, proficiencyBonus, scaledHp } from './dnd'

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

describe('applyHp', () => {
  it('Schaden zuerst von temporären TP, nicht unter 0', () => {
    expect(applyHp({ current: 10, max: 20, temp: 3 }, 5, 'damage')).toEqual({ hp_current: 8, hp_temp: 0 })
    expect(applyHp({ current: 4, max: 20, temp: 0 }, 9, 'damage')).toEqual({ hp_current: 0, hp_temp: 0 })
  })
  it('Heilung bis zum Maximum', () => {
    expect(applyHp({ current: 18, max: 20, temp: 2 }, 5, 'heal')).toEqual({ hp_current: 20, hp_temp: 2 })
    expect(applyHp({ current: 5, max: null, temp: 0 }, 5, 'heal')).toEqual({ hp_current: 10, hp_temp: 0 })
  })
})

describe('scaledHp', () => {
  it('senkt bei Verletzung die aktuellen TP, bei Elite auch das Maximum', () => {
    expect(scaledHp(11, 100)).toEqual({ current: 11, max: 11 })
    expect(scaledHp(11, 50)).toEqual({ current: 6, max: 11 })
    expect(scaledHp(5, 50)).toEqual({ current: 3, max: 5 }) // 2,5 → 3 wie im Backend
    expect(scaledHp(11, 150)).toEqual({ current: 17, max: 17 })
    expect(scaledHp(1, 25)).toEqual({ current: 1, max: 1 })
    expect(scaledHp(null, 50)).toBeNull()
    expect(hpConditionLabel(50)).toBe('Verletzt')
    expect(hpConditionLabel(60)).toBe('60 % TP')
  })
})
