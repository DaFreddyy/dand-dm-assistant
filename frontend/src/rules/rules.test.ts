import { describe, expect, it } from 'vitest'
import { loadRulebooks, resolveRuleRef, ruleLink } from './rulebook'
import { RuleSearch } from './search'
import type { Rule } from './types'
import cases from './search-cases.json'

const books = loadRulebooks()

describe.each(['de', 'en'] as const)('Regelsuche %s', (lang) => {
  const search = books[lang].search

  it('hat alle Regeln geladen', () => {
    expect(search.size).toBeGreaterThan(1200)
  })

  // Dieselben Fälle wie im Regel-Repo – die Suche muss identisch finden
  it.each(cases[lang] as [string, string][])('„%s“ → %s ganz oben', (input, expected) => {
    const hits = search.search(input)
    expect(hits[0]?.id, hits.slice(0, 3).map((h) => h.titel).join(', ')).toBe(expected)
  })

  it('Kategorie-Präfix filtert', () => {
    const hits = search.search(lang === 'de' ? 'z:' : 'c:')
    expect(hits).toHaveLength(15)
    expect(hits.every((h) => h.kategorie === 'zustand')).toBe(true)
  })
})

describe('Verweise', () => {
  it('stabile IDs bleiben, alte Slugs werden aufgelöst', () => {
    expect(resolveRuleRef('srd521:condition/prone', books)).toBe('srd521:condition/prone')
    expect(resolveRuleRef('zustand/liegend', books)).toBe('srd521:condition/prone')
    expect(resolveRuleRef('zauber/feuerball', books)).toBe('srd521:spell/fireball')
    expect(resolveRuleRef('zauber/magisches-geschoss', books)).toBe('srd521:spell/magic-missile')
    expect(resolveRuleRef('regel/deckung', books)).toBe('srd521:rule/cover')
    expect(resolveRuleRef('zustand/gibtsnicht', books)).toBeNull()
    expect(resolveRuleRef('Unsinn', books)).toBeNull()
  })

  it('Speicherformat', () => {
    expect(ruleLink('srd521:condition/prone', 'Liegend')).toBe('[[regel:srd521:condition/prone|Liegend]]')
    expect(ruleLink('x:y/z', 'A|B]')).toBe('[[regel:x:y/z|A B]]')
  })
})

describe('Hausregeln', () => {
  const patzer: Rule = {
    id: 'custom:rule/patzer',
    titel: 'Patzer',
    kategorie: 'mechanik',
    aliase: ['Fumble'],
    kurzfassung: ['Natürliche 1: Waffe fällt'],
    ueberschreibt: 'srd521:rule/critical-hit',
    quelle: { typ: 'custom' },
  }
  const withHouse = loadRulebooks({ de: [patzer], en: [] })

  it('auffindbar, als Hausregel markiert, an der SRD-Regel vermerkt', () => {
    const hit = withHouse.de.search.search('fumble')[0]
    expect(hit).toMatchObject({ id: 'custom:rule/patzer', house: true })
    expect(withHouse.de.houseRulesFor.get('srd521:rule/critical-hit')?.[0].id).toBe('custom:rule/patzer')
  })

  it('fehlende Übersetzung → Fallback auf die andere Sprache', () => {
    expect(withHouse.en.rules.get('custom:rule/patzer')?.fallbackLang).toBe('de')
  })
})

describe('Leistung', () => {
  it('p95 < 10 ms bei 5000 Einträgen', () => {
    let seed = 42
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    const syl = 'an ge riff be we gung zau ber scha den ret tung wurf vor teil nach re ak tion tref fer punk te'.split(' ')
    const word = () => Array.from({ length: 2 + Math.floor(rnd() * 3) }, () => syl[Math.floor(rnd() * syl.length)]).join('')
    const vocab = Array.from({ length: 3000 }, word)
    const text = (n: number) => Array.from({ length: n }, () => vocab[Math.floor(rnd() * vocab.length)]).join(' ')
    const rules: Rule[] = Array.from({ length: 5000 }, (_, i) => ({
      id: `test:rule/r${i}`,
      titel: text(2),
      kategorie: 'mechanik',
      kurzfassung: [text(12), text(12)],
      details: text(120),
      quelle: { typ: 'srd' },
    }))
    const search = new RuleSearch('de', rules)
    search.prepare()
    const times: number[] = []
    for (let round = 0; round < 20; round++) {
      for (const q of ['an', 'ang', 'beweg', 'zaub', 'schadn', 'rett vort', 'reakt', 'trefferp', 'akt', 'nachteil']) {
        const t0 = performance.now()
        search.search(q, { limit: 50 })
        times.push(performance.now() - t0)
      }
    }
    times.sort((a, b) => a - b)
    expect(times[Math.floor(times.length * 0.95)]).toBeLessThan(10)
  })
})
