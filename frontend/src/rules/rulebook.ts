import { slugify } from './normalize'
import { RuleSearch } from './search'
import type { Lang, Rule, RuleCategory, RuleFile } from './types'
import synonymsDe from './srd/synonyms.de.json'
import synonymsEn from './srd/synonyms.en.json'

// Alle SRD-Dateien werden zur Build-Zeit eingebettet (offline).
const files = import.meta.glob<RuleFile>('./srd/*/*.json', { eager: true, import: 'default' })
const SYNONYMS: Record<Lang, Record<string, string[]>> = { de: synonymsDe, en: synonymsEn }

export interface Rulebook {
  lang: Lang
  rules: Map<string, Rule>
  search: RuleSearch
  /** SRD-ID → Hausregeln, die sie ergänzen oder ersetzen */
  houseRulesFor: Map<string, Rule[]>
}

export type Rulebooks = Record<Lang, Rulebook>
export type HouseRules = Record<Lang, Rule[]>
const NONE: HouseRules = { de: [], en: [] }

export const otherLang = (lang: Lang): Lang => (lang === 'de' ? 'en' : 'de')

function srdRules(lang: Lang): Rule[] {
  return Object.values(files)
    .filter((f) => f.sprache === lang)
    .flatMap((f) => f.eintraege)
}

/** Hausregeln einer Sprache + die, die es nur in der anderen Sprache gibt (als Fallback markiert). */
function houseRulesIn(lang: Lang, house: HouseRules): Rule[] {
  const other = otherLang(lang)
  const own = new Set(house[lang].map((r) => r.id))
  return [...house[lang], ...house[other].filter((r) => !own.has(r.id)).map((r) => ({ ...r, fallbackLang: other }))]
}

/** Baut die Regelwerke beider Sprachen inkl. Hausregeln. Suchindizes entstehen erst bei Bedarf. */
export function loadRulebooks(house: HouseRules = NONE): Rulebooks {
  const lists = {
    de: [...srdRules('de'), ...houseRulesIn('de', house)],
    en: [...srdRules('en'), ...houseRulesIn('en', house)],
  }
  const titles = (list: Rule[]) => new Map(list.filter((r) => !r.fallbackLang).map((r) => [r.id, r.titel]))
  const build = (lang: Lang): Rulebook => {
    const houseRulesFor = new Map<string, Rule[]>()
    for (const r of lists[lang]) {
      if (r.ueberschreibt) houseRulesFor.set(r.ueberschreibt, [...(houseRulesFor.get(r.ueberschreibt) ?? []), r])
    }
    return {
      lang,
      rules: new Map(lists[lang].map((r) => [r.id, r])),
      search: new RuleSearch(lang, lists[lang], titles(lists[otherLang(lang)]), SYNONYMS[lang]),
      houseRulesFor,
    }
  }
  return { de: build('de'), en: build('en') }
}

// ---------------------------------------------------------------- Verweise auflösen

/** Deutsche Kategorie-Wörter alter Verweise wie [[regel:zustand/liegend]] */
const LEGACY_CATEGORY: Record<string, RuleCategory> = {
  zustand: 'zustand',
  aktion: 'aktion',
  mechanik: 'mechanik',
  regel: 'mechanik',
  zauber: 'zauber',
  ausruestung: 'ausruestung',
  gegenstand: 'ausruestung',
  waffe: 'ausruestung',
  ruestung: 'ausruestung',
  magisch: 'magisch',
  waffenmeisterschaft: 'waffenmeisterschaft',
  meisterschaft: 'waffenmeisterschaft',
  kreatur: 'kreatur',
  monster: 'kreatur',
}

/**
 * Löst einen Regel-Verweis auf eine ID auf. Akzeptiert die stabilen IDs
 * (srd521:condition/prone, custom:rule/…) und – für ältere Texte – Slugs wie
 * „zustand/liegend“ oder „zauber/feuerball“ (deutscher Titel).
 */
export function resolveRuleRef(ref: string, books: Rulebooks): string | null {
  const r = ref.trim()
  if (books.de.rules.has(r) || books.en.rules.has(r)) return r
  const m = r.toLowerCase().match(/^([a-zäöü]+)\/([a-z0-9äöüß-]+)$/)
  if (!m) return null
  const category = LEGACY_CATEGORY[slugify(m[1])]
  const name = slugify(m[2])
  // „liegend“, „feuerball“ – auch ohne Umlaut-Umschreibung („ruestung“ = „rustung“)
  const loose = (s: string) => s.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
  for (const rule of books.de.rules.values()) {
    if (category && rule.kategorie !== category) continue
    const s = slugify(rule.titel)
    if (s === name || loose(s) === loose(name)) return rule.id
  }
  return null
}

/** Speicherformat eines Regel-Verweises im Text. */
export function ruleLink(id: string, label: string): string {
  return `[[regel:${id}|${label.replace(/[|\]\n]/g, ' ').trim()}]]`
}
