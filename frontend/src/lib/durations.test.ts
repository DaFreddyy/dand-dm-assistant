import { describe, expect, it } from 'vitest'
import { getRulebooks } from '@/rules/useRulebooks'
import { durationOf, repeatsSave, spellRounds, untilFor } from './durations'

const de = getRulebooks().de.rules
const dur = (id: string) => de.get(id)!.daten?.wirkungsdauer as string | undefined

describe('Dauer aus dem Text', () => {
  it('Zauberkarten', () => {
    expect(durationOf(de.get('srd521:spell/ray-of-sickness')!.details)).toEqual({ kind: 'end_source_next' })
    // Person festhalten: „für die Wirkungsdauer“ = Konzentration, bis zu 1 Minute; RW am Zugende
    const hold = de.get('srd521:spell/hold-person')!
    expect(durationOf(hold.details, dur('srd521:spell/hold-person'))).toEqual({ kind: 'rounds', rounds: 10 })
    expect(repeatsSave(hold.details)).toBe(true)
    expect(repeatsSave(de.get('srd521:spell/ray-of-sickness')!.details)).toBe(false)
  })

  it('Formulierungen', () => {
    expect(durationOf('ist bis zum Beginn deines nächsten Zugs liegend')).toEqual({ kind: 'start_source_next' })
    expect(durationOf('ist bis zum Ende seines nächsten Zugs betäubt')).toEqual({ kind: 'end_target_next' })
    expect(durationOf('Das Ziel ist eine Minute lang taub.')).toEqual({ kind: 'rounds', rounds: 10 })
    expect(durationOf('Das Ziel ist vergiftet.')).toEqual({ kind: 'open' })
    expect(spellRounds('Konzentration, bis zu 1 Minute')).toBe(10)
    expect(spellRounds('1 Runde')).toBe(1)
    expect(spellRounds('Sofort')).toBeNull()
  })
})

describe('Ablauf im Kampf', () => {
  // Reihenfolge: 1 (Thalia), 2 (Goblin), 3 (Brom); Thalia ist in Runde 1 dran
  const ctx = { order: [1, 2, 3], current: 1, round: 1, source: 1, target: 2 }
  it('nächster Zug des Verursachers ist in der nächsten Runde', () => {
    expect(untilFor({ kind: 'end_source_next' }, ctx)).toEqual({ who: 1, at: 'end', round: 2 })
    expect(untilFor({ kind: 'start_source_next' }, ctx)).toEqual({ who: 1, at: 'start', round: 2 })
  })
  it('nächster Zug des Ziels noch in dieser Runde, wenn es später dran ist', () => {
    expect(untilFor({ kind: 'end_target_next' }, ctx)).toEqual({ who: 2, at: 'end', round: 1 })
    expect(untilFor({ kind: 'end_target_next' }, { ...ctx, current: 3, source: 3 })).toEqual({ who: 2, at: 'end', round: 2 })
  })
  it('1 Minute = 10 Runden ab dem Zug des Verursachers', () => {
    expect(untilFor({ kind: 'rounds', rounds: 10 }, ctx)).toEqual({ who: 1, at: 'start', round: 11 })
    expect(untilFor({ kind: 'open' }, ctx)).toBeNull()
  })
})
