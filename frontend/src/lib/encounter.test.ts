import { describe, expect, it } from 'vitest'
import { evaluateEncounter, xpForChallenge } from './encounter'

describe('Encounter-Schwierigkeit (Regeln 2024)', () => {
  it('liest verschiedene HG-Schreibweisen', () => {
    expect(xpForChallenge('1/4')).toBe(50)
    expect(xpForChallenge('0,5')).toBe(100)
    expect(xpForChallenge('HG 2')).toBe(450)
    expect(xpForChallenge('5 (1.800 EP)')).toBe(1800)
    expect(xpForChallenge('unbekannt')).toBeNull()
    expect(xpForChallenge(null)).toBeNull()
  })

  it('Beispiel aus dem Regelwerk: Gruppe aus 5 Charakteren der Stufe 5, Budget „mittel“ 3.750 EP', () => {
    const r = evaluateEncounter([], [5, 5, 5, 5, 5])
    expect(r.budget).toEqual([2500, 3750, 5500])
  })

  it('stuft ein, ohne Multiplikator für mehrere Gegner', () => {
    const party = [1, 1, 1, 1]
    // 4 Goblins (HG 1/4 = 50 EP) = 200 EP ≤ niedrig (200)
    expect(evaluateEncounter([{ challenge: '1/4', count: 4 }], party).difficulty).toBe('low')
    // + Anführer HG 1 = 400 EP ≤ hoch (400)
    expect(evaluateEncounter([{ challenge: '1/4', count: 4 }, { challenge: '1', count: 1 }], party).difficulty).toBe('high')
    // Oger HG 2 = 450 EP > hoch
    expect(evaluateEncounter([{ challenge: '2', count: 1 }], party).difficulty).toBe('over')
  })

  it('zählt Gegner ohne HG separat', () => {
    const r = evaluateEncounter([{ challenge: null, count: 3 }, { challenge: '1', count: 1 }], [3])
    expect(r).toMatchObject({ xp: 200, unknown: 3, difficulty: 'moderate' })
  })
})
