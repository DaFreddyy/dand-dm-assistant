import { describe, expect, it } from 'vitest'
import { chance, parseEntries, pickEntry, totalWeight } from './randomTables'

const text = '3× Goblin-Patrouille\n1x Wanderhändler\n\n# Kommentar\n2: Wölfe\nNichts\n12 Schwerter liegen herum'

describe('parseEntries', () => {
  it('liest Gewichte, ignoriert Leerzeilen und Kommentare', () => {
    expect(parseEntries(text)).toEqual([
      { text: 'Goblin-Patrouille', weight: 3 },
      { text: 'Wanderhändler', weight: 1 },
      { text: 'Wölfe', weight: 2 },
      { text: 'Nichts', weight: 1 },
      { text: '12 Schwerter liegen herum', weight: 1 }, // Zahl ohne × ist Text
    ])
    expect(parseEntries(null)).toEqual([])
  })
})

describe('pickEntry', () => {
  const entries = parseEntries(text)
  it('zieht nach Gewicht', () => {
    expect(totalWeight(entries)).toBe(8)
    expect(pickEntry(entries, () => 1)?.entry.text).toBe('Goblin-Patrouille')
    expect(pickEntry(entries, () => 3)?.entry.text).toBe('Goblin-Patrouille')
    expect(pickEntry(entries, () => 4)?.entry.text).toBe('Wanderhändler')
    expect(pickEntry(entries, () => 6)?.entry.text).toBe('Wölfe')
    expect(pickEntry(entries, () => 8)?.index).toBe(4)
  })
  it('liefert null bei leerer Tabelle', () => {
    expect(pickEntry([])).toBeNull()
  })
  it('bleibt mit echtem Zufall in der Tabelle', () => {
    for (let i = 0; i < 200; i++) expect(pickEntry(entries)).not.toBeNull()
  })
})

describe('chance', () => {
  it('rundet auf ganze Prozent', () => {
    expect(chance(3, 8)).toBe('38 %')
    expect(chance(1, 200)).toBe('<1 %')
  })
})
