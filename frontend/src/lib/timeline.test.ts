import { describe, expect, it } from 'vitest'
import { groupByDate } from './timeline'

describe('groupByDate', () => {
  it('fasst aufeinanderfolgende Einträge desselben Tages zusammen', () => {
    const groups = groupByDate([
      { kind: 'event', sort_key: 10000000, ingame_date: 'Jahr 1000' },
      { kind: 'session', sort_key: 14920501, ingame_date: '1. Mirtul 1492' },
      { kind: 'interaction', sort_key: 14920501, ingame_date: 'Mirtul 1, 1492' },
      { kind: 'event', sort_key: null, ingame_date: 'irgendwann' },
      { kind: 'interaction', sort_key: null, ingame_date: null },
    ])
    expect(groups.map((g) => [g.label, g.year, g.showYear, g.items.length])).toEqual([
      ['Jahr 1000', 1000, true, 1],
      ['1. Mirtul 1492', 1492, true, 2],
      [null, 0, false, 2],
    ])
  })

  it('zeigt das Jahr nur beim ersten Tag eines Jahres', () => {
    const groups = groupByDate([
      { kind: 'session', sort_key: 14920501, ingame_date: '1. Mirtul 1492' },
      { kind: 'session', sort_key: 14920502, ingame_date: '2. Mirtul 1492' },
    ])
    expect(groups.map((g) => g.showYear)).toEqual([true, false])
  })

  it('liefert für eine leere Liste keine Gruppen', () => {
    expect(groupByDate([])).toEqual([])
  })
})
