import { describe, expect, it } from 'vitest'
import type { LibraryMonster } from '@/api/library'
import { isLibraryId, libraryFile } from './library'
import { challengeValue, groupByFamily, matchesFilter, EMPTY_FILTER, sortMonsters, sourceLabel } from './monster'

const m = (name: string, extra: Partial<LibraryMonster> = {}) =>
  ({ id: `lib:a.json#${name}`, file: 'a.json', name, actions: [], ...extra }) as unknown as LibraryMonster

describe('Monster-Bibliothek', () => {
  it('erkennt Bibliotheks-Kennungen und ihre Datei', () => {
    expect(isLibraryId('lib:untote/zombies.json#Moorzombie')).toBe(true)
    expect(isLibraryId('srd521:monster/zombie')).toBe(false)
    expect(isLibraryId(null)).toBe(false)
    expect(libraryFile('lib:untote/zombies.json#Moorzombie')).toBe('untote/zombies.json')
  })

  it('rechnet HG als Zahl', () => {
    expect(challengeValue('1/4')).toBe(0.25)
    expect(challengeValue('5')).toBe(5)
    expect(challengeValue('0')).toBe(0)
    expect(challengeValue('')).toBeNull()
  })

  it('filtert nach Text, Typ, Größe, Habitat und HG', () => {
    const zombie = m('Zombie', { size: 'medium', challenge: '1/4', details: { type: 'Untoter', habitat: ['Stadt', 'Unterreich'] } })
    const drache = m('Drache', { size: 'huge', challenge: '17', details: { type: 'Drache' } })
    const f = EMPTY_FILTER
    expect(matchesFilter(zombie, { ...f, text: 'zomb' })).toBe(true)
    expect(matchesFilter(zombie, { ...f, text: 'untoter' })).toBe(true)
    expect(matchesFilter(drache, { ...f, type: 'Untoter' })).toBe(false)
    expect(matchesFilter(drache, { ...f, size: 'huge' })).toBe(true)
    expect(matchesFilter(zombie, { ...f, habitat: 'Unterreich' })).toBe(true)
    expect(matchesFilter(drache, { ...f, habitat: 'Unterreich' })).toBe(false)
    expect(matchesFilter(zombie, { ...f, hgMin: '1/8', hgMax: '2' })).toBe(true)
    expect(matchesFilter(drache, { ...f, hgMax: '2' })).toBe(false)
  })

  it('sortiert nach HG und gruppiert Familien', () => {
    const list = [m('B', { challenge: '5', family: 'X' }), m('A', { challenge: '1/2', family: 'X' }), m('C', { challenge: '1' })]
    expect(sortMonsters(list, 'hg').map((x) => x.name)).toEqual(['A', 'C', 'B'])
    const groups = groupByFamily(sortMonsters(list, 'name'))
    expect(groups.map((g) => [g.family, g.monsters.length])).toEqual([
      ['X', 2],
      ['C', 1],
    ])
  })

  it('zeigt die Quelle mit Seite', () => {
    expect(sourceLabel({ source: { book: 'Monsterbuch', page: 10 }, page: 12 })).toBe('Monsterbuch S. 12')
    expect(sourceLabel(null)).toBeNull()
  })
})
