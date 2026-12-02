import { describe as group, expect, it } from 'vitest'
import { applyMode, critTerms, cryptoRng, describe, diceInText, formatExpr, parseDice, roll } from './dice'

/** Würfelt der Reihe nach die angegebenen Werte */
const seq = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length]
}

group('parseDice', () => {
  it('versteht W und d, Leerzeichen, Vorzeichen', () => {
    expect(formatExpr(parseDice('2W6+3'))).toBe('2W6+3')
    expect(formatExpr(parseDice('1d20 + 5'))).toBe('1W20+5')
    expect(formatExpr(parseDice('w100'))).toBe('1W100')
    expect(formatExpr(parseDice('1W8 - 1'))).toBe('1W8-1')
    expect(formatExpr(parseDice('4W6kh3'))).toBe('4W6kh3')
    expect(formatExpr(parseDice('2d6 + 1d4 + 2'))).toBe('2W6+1W4+2')
  })
  it('meldet Unsinn verständlich', () => {
    expect(() => parseDice('')).toThrow('Leerer Ausdruck')
    expect(() => parseDice('2W6 3')).toThrow('Unverständlich')
    expect(() => parseDice('500W6')).toThrow('Höchstens 100')
    expect(() => parseDice('1W1')).toThrow('2 bis 1000')
    expect(() => parseDice('2W6kh3')).toThrow('kh/kl')
    expect(() => parseDice('Feuerball')).toThrow('Unverständlich')
  })
})

group('roll', () => {
  it('summiert Würfel und Boni', () => {
    const r = roll('2W6+3', 'normal', seq(4, 2))
    expect(r.total).toBe(9)
    expect(describe(r)).toBe('[4, 2] + 3')
  })
  it('behält die höchsten (4W6kh3)', () => {
    const r = roll('4W6kh3', 'normal', seq(1, 5, 3, 6))
    expect(r.total).toBe(14)
    expect(describe(r)).toBe('[(1), 5, 3, 6]')
  })
  it('Vorteil und Nachteil wirken auf den ersten W20', () => {
    expect(roll('1W20+5', 'advantage', seq(3, 17)).total).toBe(22)
    expect(roll('1W20+5', 'disadvantage', seq(3, 17)).total).toBe(8)
    expect(formatExpr(applyMode(parseDice('1W20+1W4'), 'advantage'))).toBe('2W20kh1+1W4')
    expect(formatExpr(applyMode(parseDice('2W6'), 'advantage'))).toBe('2W6')
  })
  it('erkennt natürliche 20 und 1', () => {
    expect(roll('1W20+3', 'normal', seq(20)).crit).toBe(true)
    expect(roll('1W20+3', 'advantage', seq(20, 2)).crit).toBe(true)
    expect(roll('1W20+3', 'disadvantage', seq(20, 1)).fumble).toBe(true)
    expect(roll('2W6', 'normal', seq(6, 6)).crit).toBe(false)
  })
  it('Kritischer Treffer verdoppelt nur die Würfel', () => {
    expect(formatExpr(critTerms(parseDice('1W8+3')))).toBe('2W8+3')
    expect(formatExpr(critTerms(parseDice('2W6+1W4+2')))).toBe('4W6+2W4+2')
  })
  it('cryptoRng bleibt im Bereich', () => {
    for (let i = 0; i < 500; i++) {
      const v = cryptoRng(6)
      expect(v >= 1 && v <= 6).toBe(true)
    }
  })
})

group('diceInText', () => {
  it('findet den Ausdruck im Schadenstext', () => {
    expect(diceInText('7 (1W8 + 3) Stichschaden')).toBe('1W8+3')
    expect(diceInText('13 (2d8 + 4) piercing damage')).toBe('2W8+4')
    expect(diceInText('5 (1W6 + 2) Hieb plus 3 (1W6) Feuer')).toBe('1W6+2')
    expect(diceInText('2W6')).toBe('2W6')
    expect(diceInText('4 Wuchtschaden')).toBeNull()
    expect(diceInText(null)).toBeNull()
  })
})
