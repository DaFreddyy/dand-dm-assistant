import { describe, expect, it } from 'vitest'
import type { LibraryMonster } from '@/api/library'
import { isLibraryId, libraryFile, matchesMonster, monsterToTemplate } from './library'

const m = {
  id: 'lib:untote/zombies.json#Moorzombie',
  file: 'untote/zombies.json',
  name: 'Moorzombie',
  creature_type: 'Mittelgroßer Untoter',
  ac: 8,
  hp_max: 22,
  actions: [],
} as unknown as LibraryMonster

describe('Monster-Bibliothek', () => {
  it('erkennt Bibliotheks-Kennungen und ihre Datei', () => {
    expect(isLibraryId(m.id)).toBe(true)
    expect(isLibraryId('srd521:monster/zombie')).toBe(false)
    expect(isLibraryId(null)).toBe(false)
    expect(libraryFile(m.id)).toBe('untote/zombies.json')
  })

  it('kopiert ein Monster als Vorlage mit Herkunft', () => {
    const t = monsterToTemplate(m)
    expect(t).toMatchObject({ name: 'Moorzombie', ac: 8, hp_max: 22, source_rule_id: m.id })
    expect(t).not.toHaveProperty('file')
    expect(t).not.toHaveProperty('id')
  })

  it('filtert nach Name, Art und Datei', () => {
    expect(matchesMonster(m, '')).toBe(true)
    expect(matchesMonster(m, 'zombie')).toBe(true)
    expect(matchesMonster(m, 'untoter')).toBe(true)
    expect(matchesMonster(m, 'untote/')).toBe(true)
    expect(matchesMonster(m, 'drache')).toBe(false)
  })
})
