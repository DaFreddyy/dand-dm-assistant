/**
 * Zauberwirken von NPCs: Zauberliste aus dem Stat-Block lesen und daraus Aktionen machen.
 *
 * Regeln 2024: „Beliebig oft: …“, „Je 2-mal täglich: …“ (Version eines höheren Grades möglich).
 * Ältere Stat-Blöcke: Zauberplätze je Grad („1. Grad (4 Plätze): …“, „1st level (4 slots): …“).
 */
import type { Rule } from '@/rules/types'
import { type CombatAction, projectilesOf, upcastDice, upcastFromRule } from './actions'
import { spellFromRule } from './character'
import { conditionsInText } from './conditions'
import { type AbilityKey, modifier } from './dnd'

export type SpellGroup =
  | { kind: 'at_will'; spells: SpellRef[] }
  | { kind: 'per_day'; n: number; spells: SpellRef[] }
  | { kind: 'slots'; level: number; slots: number; spells: SpellRef[] }

export type SpellRef = { name: string; castLevel: number | null }
export type Spellcasting = {
  dc: number | null
  toHit: number | null
  groups: SpellGroup[]
  /** Attribut zum Zauberwirken („mit Weisheit als Attribut zum Zauberwirken“) */
  ability: AbilityKey | null
}

const ABILITY_WORDS: [RegExp, AbilityKey][] = [
  [/^(intelligenz|intelligence)/i, 'int'],
  [/^(weisheit|wisdom)/i, 'wis'],
  [/^(charisma)/i, 'cha'],
  [/^(konstitution|constitution)/i, 'con'],
  [/^(stärke|strength)/i, 'str'],
  [/^(geschicklichkeit|dexterity)/i, 'dex'],
]

/**
 * Zaubermodifikator eines NPC: aus dem Attribut zum Zauberwirken, sonst aus SG − 8 − Übungsbonus (HG),
 * sonst der höchste Modifikator von INT/WEI/CHA.
 */
export function npcSpellMod(
  casting: Pick<Spellcasting, 'ability' | 'dc'>,
  scores: Partial<Record<AbilityKey, number | null>>,
  challenge?: string | null,
): number {
  if (casting.ability && scores[casting.ability] != null) return modifier(scores[casting.ability]) ?? 0
  const cr = challenge ? /^\s*(\d+)(?:\s*\/\s*(\d+))?/.exec(challenge) : null
  if (casting.dc !== null && cr) {
    const value = cr[2] ? Number(cr[1]) / Number(cr[2]) : Number(cr[1])
    const pb = /(?:ÜB|PB)\s*\+\s*(\d+)/.exec(challenge ?? '')
    return casting.dc - 8 - (pb ? Number(pb[1]) : value < 5 ? 2 : Math.floor((value - 1) / 4) + 2)
  }
  return Math.max(0, ...(['int', 'wis', 'cha'] as const).map((k) => modifier(scores[k]) ?? 0))
}

export const SPELLCASTING_NAME = /^(zauberwirken|spellcasting|angeborenes zauberwirken|innate spellcasting)\b/i
const NUM: Record<string, number> = { ein: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, one: 1, two: 2, three: 3, four: 4, five: 5 }

/** Zauberrettungswurf-SG, Angriffsbonus und Gruppen aus dem Text einer Aktion „Zauberwirken“. */
export function parseSpellcasting(text: string | null | undefined): Spellcasting | null {
  if (!text) return null
  const clean = text.replace(/[*_]/g, '')
  const dc = /(?:Zauberrettungswurf-SG|Zauber-SG|spell save DC|save DC)\s*(\d+)/i.exec(clean)
  const hit = /([+-−]\s*\d+)\s*(?:auf Treffer mit Zauberangriffen|zum Treffen mit Zauberangriffen|to hit with spell attacks)/i.exec(clean)
  const groups: SpellGroup[] = []
  // Zeilen oder Abschnitte „Label: Liste“
  const re = /(Beliebig oft|Nach Belieben|At will|Zaubertricks?\s*\((?:beliebig oft|nach Belieben)\)|Cantrips?\s*\(at will\)|Je\s+(\d+|ein|zwei|drei)\s*-?\s*mal\s+täglich|(\d+|ein|zwei|drei)\s*-?\s*mal\s+täglich(?:\s+je)?|(\d+)\s*\/\s*(?:Tag|Day)(?:\s+(?:je|each))?|(\d+)\.\s*Grad\s*\((\d+)\s*(?:Plätze|Platz|Zauberplätze?)\)|(\d+)(?:st|nd|rd|th)\s+level\s*\((\d+)\s*slots?\))\s*:\s*([^\n]+)/gi
  for (const m of clean.matchAll(re)) {
    const spells = splitSpells(m[9])
    if (!spells.length) continue
    const perDay = m[2] ?? m[3] ?? m[4]
    if (m[5] || m[7]) groups.push({ kind: 'slots', level: Number(m[5] ?? m[7]), slots: Number(m[6] ?? m[8]), spells })
    else if (perDay) groups.push({ kind: 'per_day', n: NUM[perDay.toLowerCase()] ?? Number(perDay), spells })
    else groups.push({ kind: 'at_will', spells })
  }
  if (!groups.length) return null
  const abilityWord = /mit (\p{L}+) als Attribut zum Zauberwirken|using (\w+) as the spellcasting ability|(?:Attribut zum Zauberwirken|spellcasting ability) (?:ist|is) (\p{L}+)/iu.exec(clean)
  const word = abilityWord ? (abilityWord[1] ?? abilityWord[2] ?? abilityWord[3]) : null
  const ability = word ? (ABILITY_WORDS.find(([re]) => re.test(word))?.[1] ?? null) : null
  return { ability, dc: dc ? Number(dc[1]) : null, toHit: hit ? Number(hit[1].replace(/[−\s]/g, (c) => (c === '−' ? '-' : ''))) : null, groups }
}

/** „Feuerball (Version des 4. Grades), Unsichtbarkeit“ → Namen mit festem Wirkungsgrad */
function splitSpells(list: string): SpellRef[] {
  const out: SpellRef[] = []
  for (const raw of list.split(/,(?![^(]*\))/)) {
    const lvl = /(?:Version des|als Zauber des)\s+(\d+)\.\s*Grades|level\s+(\d+)\s+version|(\d+)(?:st|nd|rd|th)-level version/i.exec(raw)
    const name = raw.replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
    if (name) out.push({ name, castLevel: lvl ? Number(lvl[1] ?? lvl[2] ?? lvl[3]) : null })
  }
  return out
}

/**
 * Aktionen für die Zauber eines NPC. `findSpell` sucht die Zauberkarte im Regelwerk (deutsch/englisch);
 * unbekannte Zauber werden als Aktion ohne Wurf aufgenommen (Nutzung zählt trotzdem).
 */
export function spellActions(
  casting: Spellcasting,
  idPrefix: string,
  findSpell: (name: string) => Rule | null | undefined,
  /** Zaubermodifikator für Heilzauber (Wunden heilen: 2W8 + Mod.) */
  spellMod = 0,
): CombatAction[] {
  const toHit = casting.toHit ?? (casting.dc !== null ? casting.dc - 8 : null)
  const pools = casting.groups.filter((g): g is Extract<SpellGroup, { kind: 'slots' }> => g.kind === 'slots').map((g) => ({ level: g.level, max: g.slots }))
  const out: CombatAction[] = []
  casting.groups.forEach((g, gi) =>
    g.spells.forEach((ref, si) => {
      const rule = findSpell(ref.name)
      const spell = rule ? spellFromRule(rule) : null
      const base = spell?.level ?? (g.kind === 'slots' ? g.level : 0)
      const castLevel = ref.castLevel ?? (g.kind === 'slots' ? g.level : base)
      const upcast = rule && castLevel > base ? upcastFromRule(rule.details) : null
      const multi = rule ? projectilesOf(rule.titel, rule.details) : null
      const rolled = spell?.damage ? upcastDice(spell.damage, upcast?.perLevel ?? null, castLevel - base) : null
      const kind = spell ? (spell.kind === 'utility' ? (rolled ? 'auto' : 'utility') : (spell.kind ?? 'utility')) : 'utility'
      // Heilzauber: Würfel + Zaubermodifikator
      const dice = rolled && kind === 'heal' && spellMod ? `${rolled}${spellMod > 0 ? '+' : '-'}${Math.abs(spellMod)}` : rolled
      const name = g.kind === 'per_day' ? `${ref.name} (${g.n}/Tag)` : ref.name
      out.push({
        id: `${idPrefix}:${gi}:${si}`,
        source: 'spell',
        name: ref.castLevel && ref.castLevel > base ? `${name.replace(/ \(\d+\/Tag\)$/, '')} (Grad ${ref.castLevel})${g.kind === 'per_day' ? ` (${g.n}/Tag)` : ''}` : name,
        kind,
        toHit: kind === 'attack' ? toHit : null,
        saveDc: kind === 'save' ? casting.dc : null,
        saveAbility: spell?.save_ability ?? null,
        parts: dice ? [{ dice, type: kind === 'heal' ? null : (spell?.damage_type ?? null) }] : [],
        halfOnSave: !!spell?.half_on_save,
        area: spell?.area ?? null,
        range: spell?.range ?? null,
        level: base,
        concentration: !!spell?.concentration,
        ruleId: rule?.id ?? null,
        description: null,
        npcKind: 'spell',
        uses: g.kind === 'per_day' ? { kind: 'per_day', max: g.n } : null,
        projectiles: multi ? { count: multi.cantrip ? 1 : multi.count + (castLevel - base) * multi.perLevel, perLevel: 0, noun: multi.noun } : null,
        conditions: conditionsInText(rule?.details),
        slotPool: g.kind === 'slots' && base > 0 ? pools : undefined,
        castLevel: g.kind === 'slots' ? null : castLevel,
      })
    }),
  )
  return out
}

/**
 * Zauberkarten nach Titel (deutsch und englisch, ohne Groß/Klein), für `spellActions`. `canonical`
 * bildet einen Treffer auf die deutsche Karte derselben ID ab (die Auswertung liest deutsche Texte).
 */
export function spellFinder(rules: Iterable<Rule>[], canonical?: (id: string) => Rule | undefined): (name: string) => Rule | null {
  const map = new Map<string, Rule>()
  for (const list of rules)
    for (const r of list) {
      if (!/:spell\//.test(r.id)) continue
      const key = r.titel.toLowerCase().trim()
      if (!map.has(key)) map.set(key, r)
    }
  return (name) => {
    const hit = map.get(name.toLowerCase().trim())
    return hit ? (canonical?.(hit.id) ?? hit) : null
  }
}

type ActionLike = { name: string; description?: string | null; kind?: string | null }

/**
 * Ältere SRD-Importe legten „Beliebig oft: …“ / „Je 2-mal täglich: …“ als eigene Einträge ab –
 * hier wieder an „Zauberwirken“ anhängen, damit die Zauberliste vollständig ist.
 */
export function mergeSpellLists<T extends ActionLike>(actions: T[]): T[] {
  const out: T[] = []
  for (const a of actions) {
    const prev = out[out.length - 1]
    if (prev && SPELLCASTING_NAME.test(prev.name.trim()) && /:\s*$/.test(a.name.trim())) {
      out[out.length - 1] = { ...prev, description: `${prev.description ?? ''}\n${a.name.trim()} ${a.description ?? ''}` }
      continue
    }
    out.push(a)
  }
  return out
}
