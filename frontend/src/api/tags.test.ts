import { describe, expect, it } from 'vitest'
import { suggestTags, type Tag, tagStyle } from './tags'

const tag = (id: number, name: string): Tag => ({ id, name, campaign_id: 1, color: null, count: 0 })
const all = [tag(1, 'Akt 1'), tag(2, 'Zhentarim'), tag(3, 'Verrat'), tag(4, 'Rotmarken-Verbündete')]

describe('suggestTags', () => {
  it('zeigt ohne Eingabe alle freien Tags', () => {
    expect(suggestTags(all, [1], '').map((t) => t.id)).toEqual([2, 3, 4])
  })

  it('bevorzugt Präfix-Treffer vor Teiltreffern', () => {
    expect(suggestTags(all, [], 'ver').map((t) => t.name)).toEqual(['Verrat', 'Rotmarken-Verbündete'])
  })

  it('ignoriert Groß-/Kleinschreibung und schon gesetzte Tags', () => {
    expect(suggestTags(all, [3], 'VER').map((t) => t.id)).toEqual([4])
  })

  it('fällt bei fehlender Farbe auf Grau zurück', () => {
    expect(tagStyle(null)).toEqual(tagStyle('gray'))
  })
})
