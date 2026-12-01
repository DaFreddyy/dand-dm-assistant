import MiniSearch, { type Query, type SearchResult } from 'minisearch'
import { normalizeTerm, titleSuffixes, tokenize } from './normalize'
import type { Lang, Rule, RuleCategory } from './types'

/** „haus“ = nur Hausregeln */
export type RuleFilter = RuleCategory | 'haus' | null

/** Kategorie-Präfixe in der Eingabe, z. B. „z: verg“ (DE) oder „c: pois“ (EN). */
const PREFIXES: Record<Lang, Record<string, Exclude<RuleFilter, null>>> = {
  de: {
    z: 'zustand',
    a: 'aktion',
    m: 'mechanik',
    zb: 'zauber',
    r: 'ausruestung',
    mg: 'magisch',
    w: 'waffenmeisterschaft',
    k: 'kreatur',
    kl: 'klasse',
    he: 'herkunft',
    t: 'talent',
    h: 'haus',
  },
  en: {
    c: 'zustand',
    a: 'aktion',
    m: 'mechanik',
    s: 'zauber',
    e: 'ausruestung',
    mi: 'magisch',
    w: 'waffenmeisterschaft',
    cr: 'kreatur',
    cl: 'klasse',
    o: 'herkunft',
    f: 'talent',
    h: 'haus',
  },
}

/** Nur hier wird der komplette Fließtext indiziert; sonst Titel, Kurzfassung, Werte. */
const FULLTEXT_CATEGORIES = new Set<string>(['zustand', 'aktion', 'mechanik', 'waffenmeisterschaft', 'sonstiges'])
/** Zauberlisten und Klassen-Übersichten wiederholen nur Namen anderer Karten – Werte nicht indizieren. */
const AGGREGATE_CARD = /^srd521:(class|spell-list)\//
/** Charakteroptionen werden am Tisch seltener gesucht als Regeln und Gegenstände – leicht zurückstufen. */
const CATEGORY_WEIGHT: Record<string, number> = { klasse: 0.5, herkunft: 0.8, talent: 0.8 }
const HEAD_FIELDS = ['titel', 'aliase', 'fremdtitel', 'tags', 'titelTeile']
const TEXT_FIELDS = ['kurzfassung', 'details']

export interface RuleHit {
  id: string
  titel: string
  kategorie: RuleCategory
  unterkategorie?: string
  house: boolean
  concentration?: boolean
  ritual?: boolean
  score: number
  /** normalisierte Suchbegriffe, die getroffen haben */
  terms: string[]
}

interface Doc {
  id: string
  titel: string
  aliase: string
  fremdtitel: string
  tags: string
  kurzfassung: string
  details: string
  titelTeile: string
  kategorie: RuleCategory
  unterkategorie?: string
  house: boolean
  concentration: boolean
  ritual: boolean
}

export interface SearchOptions {
  filter?: RuleFilter
  limit?: number
  /** leicht bevorzugte IDs (z. B. angeheftete Regeln) */
  preferred?: Set<string>
}

const matches = (h: Pick<RuleHit, 'kategorie' | 'house'>, filter: RuleFilter) =>
  !filter || (filter === 'haus' ? h.house : h.kategorie === filter)

/** Volltext- und Fuzzy-Suche über die Regeln einer Sprache (MiniSearch, Index bei Bedarf). */
export class RuleSearch {
  readonly lang: Lang
  private rules: Rule[]
  /** Titel derselben IDs in der anderen Sprache – „poisoned“ findet „Vergiftet“ */
  private otherTitles: Map<string, string>
  private synonyms: Record<string, string[]>
  private index: MiniSearch<Doc> | null = null
  private titleNorm = new Map<string, string>()
  private weight = new Map<string, number>()

  constructor(
    lang: Lang,
    rules: Rule[],
    otherTitles: Map<string, string> = new Map(),
    synonyms: Record<string, string[]> = {},
  ) {
    this.lang = lang
    this.rules = rules
    this.otherTitles = otherTitles
    this.synonyms = synonyms
  }

  get size(): number {
    return this.rules.length
  }

  /** Index vorab bauen (z. B. im Leerlauf), damit die erste Suche sofort antwortet. */
  prepare(): void {
    this.getIndex()
  }

  private getIndex(): MiniSearch<Doc> {
    if (this.index) return this.index
    const process = (t: string) => normalizeTerm(t, this.lang)
    const index = new MiniSearch<Doc>({
      fields: [...HEAD_FIELDS, ...TEXT_FIELDS],
      storeFields: ['titel', 'kategorie', 'unterkategorie', 'house', 'concentration', 'ritual'],
      tokenize,
      processTerm: process,
      searchOptions: { processTerm: process },
    })
    index.addAll(
      this.rules.map((r) => {
        this.titleNorm.set(r.id, this.normText(r.titel))
        if (CATEGORY_WEIGHT[r.kategorie]) this.weight.set(r.id, CATEGORY_WEIGHT[r.kategorie])
        return {
          id: r.id,
          titel: r.titel,
          aliase: (r.aliase ?? []).join(' · '),
          fremdtitel: this.otherTitles.get(r.id) ?? '',
          tags: (r.tags ?? []).join(' '),
          kurzfassung: r.kurzfassung.join(' '),
          details: FULLTEXT_CATEGORIES.has(r.kategorie)
            ? (r.details ?? '')
            : AGGREGATE_CARD.test(r.id)
              ? ''
              : (r.mechanik ?? []).map((m) => m.effekt).join(' '),
          titelTeile: titleSuffixes(r.titel).join(' '),
          kategorie: r.kategorie,
          unterkategorie: r.unterkategorie,
          house: r.quelle.typ === 'custom',
          concentration: r.daten?.konzentration === true,
          ritual: r.daten?.ritual === true,
        }
      }),
    )
    this.index = index
    return index
  }

  private normText(text: string): string {
    return tokenize(text)
      .map((w) => normalizeTerm(w, this.lang, false))
      .join(' ')
  }

  /** Trennt ein Kategorie-Präfix („z: verg“) von der eigentlichen Suche. */
  splitInput(input: string): { text: string; filter: RuleFilter } {
    const m = input.match(/^\s*([a-z]{1,2}):\s*(.*)$/i)
    const cat = m ? PREFIXES[this.lang][m[1].toLowerCase()] : undefined
    return cat ? { text: m![2], filter: cat } : { text: input, filter: null }
  }

  search(input: string, options: SearchOptions = {}): RuleHit[] {
    const { text, filter: prefixFilter } = this.splitInput(input)
    const filter = prefixFilter ?? options.filter ?? null
    const limit = options.limit ?? 50
    const words = tokenize(text)
    const index = this.getIndex()

    if (words.length === 0) {
      if (!filter) return []
      return index
        .search(MiniSearch.wildcard)
        .map((r) => this.toHit(r))
        .filter((h) => matches(h, filter))
        .sort((a, b) => a.titel.localeCompare(b.titel, this.lang))
        .slice(0, limit)
    }

    // Kopf-Felder: Präfix + Fuzzy; Text-Felder: exakt bzw. Präfix ab 5 Zeichen
    const term = (word: string): Query => ({
      combineWith: 'OR',
      queries: [
        { queries: [word], fields: HEAD_FIELDS, prefix: true, fuzzy: word.length >= 4 ? 0.2 : false },
        { queries: [word], fields: TEXT_FIELDS, prefix: word.length >= 5, fuzzy: false },
      ],
    })
    const withSynonyms = (word: string): Query => {
      const n = normalizeTerm(word, this.lang, false) ?? word.toLowerCase()
      const alts = this.synonyms[n]
      return alts ? { combineWith: 'OR', queries: [word, ...alts].map(term) } : term(word)
    }
    const queryNorm = this.normText(text)
    const preferred = options.preferred

    const run = (combineWith: 'AND' | 'OR') =>
      index.search(
        { combineWith, queries: words.map(withSynonyms) },
        {
          maxFuzzy: 2,
          weights: { fuzzy: 0.45, prefix: 0.75 },
          boost: { titel: 5, aliase: 4, fremdtitel: 3, tags: 2, kurzfassung: 1.5, details: 1, titelTeile: 0.5 },
          filter: filter ? (r) => matches(r as unknown as RuleHit, filter) : undefined,
          boostDocument: (id) => {
            let factor = 1
            const title = this.titleNorm.get(id as string) ?? ''
            // exakter Titel zählt voll, sonst Charakteroptionen leicht zurückstufen
            const weight = this.weight.get(id as string) ?? 1
            if (title === queryNorm) factor *= 3
            else if (title.startsWith(queryNorm)) factor *= 1.5 * weight
            else factor *= weight
            if (preferred?.has(id as string)) factor *= 1.3
            return factor
          },
        },
      )

    let results: SearchResult[] = run('AND')
    if (results.length === 0 && words.length > 1) results = run('OR')
    return results.slice(0, limit).map((r) => this.toHit(r))
  }

  private toHit(r: SearchResult): RuleHit {
    return {
      id: r.id as string,
      titel: r.titel as string,
      kategorie: r.kategorie as RuleCategory,
      unterkategorie: r.unterkategorie as string | undefined,
      house: r.house as boolean,
      concentration: r.concentration as boolean,
      ritual: r.ritual as boolean,
      score: r.score,
      terms: r.terms ?? [],
    }
  }
}
