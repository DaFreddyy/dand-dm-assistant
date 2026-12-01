import type { HouseRule } from '@/api/houseRules'
import type { HouseRules } from './rulebook'
import type { Rule, RuleCategory } from './types'

/** DB-Schlüssel (englisch) ↔ Kategorie des Regel-Austauschformats */
export const CATEGORY_FROM_DB: Record<HouseRule['category'], RuleCategory> = {
  condition: 'zustand',
  action: 'aktion',
  rule: 'mechanik',
  spell: 'zauber',
  equipment: 'ausruestung',
  magic_item: 'magisch',
  weapon_mastery: 'waffenmeisterschaft',
  creature: 'kreatur',
  character_class: 'klasse',
  origin: 'herkunft',
  feat: 'talent',
  other: 'sonstiges',
}

export const CATEGORY_TO_DB = Object.fromEntries(
  Object.entries(CATEGORY_FROM_DB).map(([db, cat]) => [cat, db]),
) as Record<RuleCategory, HouseRule['category']>

const PREFIX = 'custom:house/'

/** Regel-ID einer Hausregel – stabil, solange der Eintrag existiert */
export const houseRuleId = (id: number) => `${PREFIX}${id}`

export function houseRuleDbId(ruleId: string): number | null {
  return ruleId.startsWith(PREFIX) ? Number(ruleId.slice(PREFIX.length)) || null : null
}

export function toRule(h: HouseRule): Rule {
  return {
    id: houseRuleId(h.id),
    titel: h.title,
    kategorie: CATEGORY_FROM_DB[h.category ?? 'other'],
    unterkategorie: h.subcategory ?? undefined,
    aliase: h.aliases ?? [],
    tags: ['hausregel'],
    kurzfassung: (h.summary ?? '')
      .split('\n')
      .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
      .filter(Boolean),
    details: h.details ?? undefined,
    ueberschreibt: h.overrides ?? undefined,
    ueberschreibModus: h.overrides ? (h.override_mode === 'replace' ? 'ersetzt' : 'ergaenzt') : undefined,
    quelle: { typ: 'custom', autor: h.author ?? undefined },
    geaendert: h.updated_at,
  }
}

export function toHouseRules(list: HouseRule[]): HouseRules {
  const rules = list.map((h) => ({ lang: h.lang ?? 'de', rule: toRule(h) }))
  return {
    de: rules.filter((r) => r.lang === 'de').map((r) => r.rule),
    en: rules.filter((r) => r.lang === 'en').map((r) => r.rule),
  }
}

/**
 * Import aus dem Regel-Assistenten (custom_rules.json bzw. Hausregel-Export):
 * `{ eintraege: Rule[] }` oder ein Array von Regeln.
 */
export function fromRuleFile(json: unknown, lang: 'de' | 'en' = 'de') {
  const entries: Partial<Rule>[] = Array.isArray(json)
    ? json
    : ((json as { eintraege?: Partial<Rule>[] } | null)?.eintraege ?? [])
  const fileLang = (json as { sprache?: string } | null)?.sprache
  return entries
    .filter((r) => typeof r.titel === 'string' && r.titel.trim())
    .map((r) => ({
      title: r.titel!.trim().slice(0, 200),
      lang: fileLang === 'en' || fileLang === 'de' ? fileLang : lang,
      category: CATEGORY_TO_DB[r.kategorie as RuleCategory] ?? 'other',
      subcategory: r.unterkategorie ?? null,
      summary: (r.kurzfassung ?? []).join('\n') || null,
      details: r.details ?? null,
      aliases: r.aliase ?? [],
      overrides: r.ueberschreibt ?? null,
      override_mode: r.ueberschreibModus === 'ersetzt' ? ('replace' as const) : ('supplement' as const),
      author: r.quelle?.autor ?? null,
    }))
}
