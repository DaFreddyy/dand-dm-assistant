import { describe, expect, it } from 'vitest'
import type { Combatant } from '@/api/combat'
import { CONCENTRATION, concentrationDc, damagePatch, deathSaveResult, deathState } from './combatRules'

const c = (over: Partial<Combatant>) =>
  ({ kind: 'pc', hp_current: 10, hp_max: 20, hp_temp: 0, conditions: [], death_successes: 0, death_failures: 0, ...over }) as Combatant

describe('Konzentration', () => {
  it('SG = max(10, ½ Schaden), höchstens 30', () => {
    expect(concentrationDc(7)).toBe(10)
    expect(concentrationDc(23)).toBe(11)
    expect(concentrationDc(44)).toBe(22)
    expect(concentrationDc(100)).toBe(30)
  })
  it('meldet den SG nur bei Konzentration', () => {
    expect(damagePatch(c({ conditions: [CONCENTRATION] }), 24).concentrationDc).toBe(12)
    expect(damagePatch(c({}), 24).concentrationDc).toBeNull()
  })
})

describe('Todesrettungswürfe', () => {
  it('werten den W20 nach Regeln 2024 aus', () => {
    expect(deathSaveResult(c({ death_successes: 1 }), 12).patch).toEqual({ death_successes: 2 })
    expect(deathSaveResult(c({ death_failures: 1 }), 9).patch).toEqual({ death_failures: 2 })
    expect(deathSaveResult(c({ death_failures: 2 }), 1).patch).toEqual({ death_failures: 3 })
    expect(deathSaveResult(c({ death_failures: 2 }), 20).patch).toEqual({ hp_current: 1, death_successes: 0, death_failures: 0 })
  })
  it('Schaden bei 0 TP = Fehlschlag, Krit = zwei', () => {
    const down = c({ hp_current: 0 })
    expect(damagePatch(down, 5).patch.death_failures).toBe(1)
    expect(damagePatch(down, 5, true).patch.death_failures).toBe(2)
    expect(damagePatch(c({}), 5).patch.death_failures).toBeUndefined()
    expect(damagePatch(c({ kind: 'npc', hp_current: 0 }), 5).patch.death_failures).toBeUndefined()
  })
  it('massiver Schaden tötet sofort (Rest ≥ TP-Maximum)', () => {
    expect(damagePatch(c({ hp_current: 5 }), 25).patch.death_failures).toBe(3) // 20 Rest ≥ 20
    expect(damagePatch(c({ hp_current: 5 }), 24).patch.death_failures).toBeUndefined()
    expect(damagePatch(c({ hp_current: 0 }), 20).patch.death_failures).toBe(3)
    expect(damagePatch(c({ hp_current: 5, hp_temp: 5 }), 29).patch.death_failures).toBeUndefined()
  })
  it('Zustand: stabil bei 3 Erfolgen, tot bei 3 Fehlschlägen', () => {
    expect(deathState(c({ death_successes: 3 }))).toBe('stable')
    expect(deathState(c({ death_failures: 3 }))).toBe('dead')
    expect(deathState(c({ death_successes: 2, death_failures: 2 }))).toBe('dying')
  })
})
