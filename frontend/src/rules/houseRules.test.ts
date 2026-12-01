import { afterEach, describe, expect, it } from 'vitest'
import type { HouseRule } from '@/api/houseRules'
import { fromRuleFile, houseRuleDbId, houseRuleId, toHouseRules, toRule } from './houseRules'
import { getRulebooks, resolveRef, setHouseRules } from './useRulebooks'

const base: HouseRule = {
  id: 7,
  campaign_id: 1,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  title: 'Brutale Krits',
  lang: 'de',
  category: 'rule',
  summary: '- Ein Würfel zeigt das Maximum\n\nDer zweite wird geworfen',
  aliases: ['Krit'],
  overrides: 'srd521:rule/critical-hit',
  override_mode: 'replace',
}

describe('Hausregeln', () => {
  afterEach(() => setHouseRules({ de: [], en: [] }))

  it('wandelt DB-Einträge ins Regelformat', () => {
    const rule = toRule(base)
    expect(rule).toMatchObject({
      id: 'custom:house/7',
      kategorie: 'mechanik',
      kurzfassung: ['Ein Würfel zeigt das Maximum', 'Der zweite wird geworfen'],
      ueberschreibt: 'srd521:rule/critical-hit',
      ueberschreibModus: 'ersetzt',
      quelle: { typ: 'custom' },
    })
    expect(houseRuleDbId(houseRuleId(42))).toBe(42)
    expect(houseRuleDbId('srd521:condition/prone')).toBeNull()
  })

  it('erscheinen in Suche, Verweisen und an der SRD-Regel – auch in der anderen Sprache', () => {
    setHouseRules(toHouseRules([base]))
    const books = getRulebooks()
    expect(books.de.search.search('brutale krits')[0].id).toBe('custom:house/7')
    expect(books.de.search.search('', { filter: 'haus' }).map((h) => h.id)).toEqual(['custom:house/7'])
    expect(books.de.houseRulesFor.get('srd521:rule/critical-hit')?.[0].titel).toBe('Brutale Krits')
    expect(books.en.rules.get('custom:house/7')?.fallbackLang).toBe('de')
    expect(resolveRef('custom:house/7')).toBe('custom:house/7')

    setHouseRules({ de: [], en: [] })
    expect(getRulebooks().de.rules.has('custom:house/7')).toBe(false)
  })

  it('importiert Dateien des Regel-Assistenten', () => {
    const file = {
      schemaVersion: '1.1.0',
      quelle: 'custom',
      sprache: 'en',
      eintraege: [
        {
          id: 'custom:rule/flanking',
          titel: 'Flanking',
          kategorie: 'mechanik',
          kurzfassung: ['Advantage when flanking'],
          ueberschreibt: 'srd521:rule/advantage',
          ueberschreibModus: 'ergaenzt',
          quelle: { typ: 'custom', autor: 'Fred' },
        },
        { titel: '' },
      ],
    }
    expect(fromRuleFile(file)).toEqual([
      {
        title: 'Flanking',
        lang: 'en',
        category: 'rule',
        subcategory: null,
        summary: 'Advantage when flanking',
        details: null,
        aliases: [],
        overrides: 'srd521:rule/advantage',
        override_mode: 'supplement',
        author: 'Fred',
      },
    ])
    expect(fromRuleFile([{ titel: 'X', kategorie: 'zauber' }])[0]).toMatchObject({ lang: 'de', category: 'spell' })
    expect(fromRuleFile(null)).toEqual([])
  })
})
