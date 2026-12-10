import type { components } from '@/api/schema'
import type { Size } from '@/lib/battle'
import { type DamageType, parseDamageTypes } from '@/lib/character'
import { ABILITIES, type ActionKind } from '@/lib/dnd'
import { ruleLink } from './rulebook'
import type { Lang, Rule } from './types'

type NPCCreate = components['schemas']['NPCCreate']
type NPCAction = components['schemas']['NPCActionIO']

/** Abschnitte im Stat-Block (DE/EN) → Aktionsart im DM-Assistenten */
const SECTION_KIND: Record<string, ActionKind> = {
  merkmale: 'ability',
  traits: 'ability',
  aktionen: 'attack',
  actions: 'attack',
  bonusaktionen: 'bonus',
  'bonus actions': 'bonus',
  reaktionen: 'reaction',
  reactions: 'reaction',
  'legendäre aktionen': 'legendary',
  'legendary actions': 'legendary',
}

/** Werte, die schon eigene Felder haben (alles andere landet unter „Boni“) */
const OWN_FIELDS = new Set(['rk', 'ac', 'tp', 'hp', 'bewegungsrate', 'speed', 'attribute', 'abilities', 'hg', 'cr'])

const SAVE_ABILITY: Record<string, (typeof ABILITIES)[number]['short']> = {
  stärke: 'STÄ',
  strength: 'STÄ',
  geschicklichkeit: 'GES',
  dexterity: 'GES',
  konstitution: 'KON',
  constitution: 'KON',
  intelligenz: 'INT',
  intelligence: 'INT',
  weisheit: 'WEI',
  wisdom: 'WEI',
  charisma: 'CHA',
}

const plain = (md: string) =>
  md
    .replace(/\*+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const stripDot = (s: string) => s.trim().replace(/[.\s]+$/, '')
const firstInt = (s: unknown) => {
  const m = String(s ?? '').match(/\d+/)
  return m ? Number(m[0]) : null
}

/** Einen Eintrag „***Name.*** Text“ in eine Aktion zerlegen (Angriff, Rettungswurf, sonst Text). */
export function parseAction(kind: ActionKind, name: string, md: string): NPCAction {
  const action: NPCAction = { kind, name: name.slice(0, 200) }
  const attack = md.match(/^\*([^*]*(?:angriffswurf|attack roll)):\*\s*([+-−]\d+),?\s*(.*?)\s*\*(?:Treffer|Hit):\*\s*(.*)$/is)
  if (attack) {
    action.to_hit = Number(attack[2].replace('−', '-'))
    action.damage = stripDot(plain(attack[4]))
    action.description = capitalize(stripDot(`${plain(attack[1])}, ${plain(attack[3])}`.replace(/,\s*$/, '')))
    return action
  }
  const save = md.match(/^\*(?:[^*]*?[–-]+\s*)?(\p{L}+?)[- ]?(?:rettungswurf|saving throw):\*\s*(?:SG|DC)\s*(\d+)[;,.]?\s*(.*)$/isu)
  if (save) {
    action.save_dc = Number(save[2])
    const ability = save[1].toLowerCase()
    action.save_ability = SAVE_ABILITY[ability] ?? SAVE_ABILITY[ability.replace(/s$/, '')] ?? null
    action.description = capitalize(plain(save[3]))
    return action
  }
  action.description = plain(md)
  return action
}

/** Aktionen aus dem Markdown-Volltext einer Kreatur (## Aktionen, ***Name.*** …) */
export function parseActions(details: string): NPCAction[] {
  const actions: NPCAction[] = []
  let kind: ActionKind | null = null
  let heading = ''
  let inSection = 0 // Einträge im aktuellen Abschnitt
  for (const block of details.split(/\n\s*\n/)) {
    const text = block.trim()
    if (!text) continue
    const h = text.match(/^#{2,4}\s+(.+?)\s*$/m)
    if (h && text.startsWith('#')) {
      heading = h[1]
      kind = SECTION_KIND[heading.toLowerCase()] ?? null
      inSection = 0
      continue
    }
    if (!kind) continue
    const entry = text.match(/^\*\*\*(.+?)\.?\*\*\*\s*([\s\S]*)$/) ?? text.match(/^\*\*(.+?:)\*\*\s*([\s\S]*)$/)
    // Zauberliste („***Beliebig oft:*** *Licht*, …“, „**1/Day:** …“) gehört zum vorigen Eintrag (Zauberwirken)
    if (entry && entry[1].trim().endsWith(':') && inSection > 0) {
      const last = actions[actions.length - 1]
      last.description = `${last.description ?? ''}\n${entry[1].trim()} ${plain(entry[2])}`.trim()
      continue
    }
    if (entry) {
      actions.push(parseAction(kind, entry[1].replace(/\.$/, ''), entry[2]))
      inSection++
    } else if (inSection > 0) {
      // Fortsetzung des vorigen Eintrags
      const last = actions[actions.length - 1]
      last.description = `${last.description ?? ''} ${plain(text)}`.trim()
    } else {
      // Einleitung eines Abschnitts, z. B. „Anwendungen legendärer Aktionen: 3 …“
      const intro = plain(text)
      const colon = intro.indexOf(':')
      const named = colon > 0 && colon < 60
      actions.push({ kind, name: named ? intro.slice(0, colon) : heading, description: named ? intro.slice(colon + 1).trim() : intro })
      inSection++
    }
  }
  return actions
}

const SIZE_WORDS: [RegExp, Size][] = [
  [/\b(mittelgro(ß|ss)\w*|medium)/i, 'medium'],
  [/\b(winzig\w*|tiny)/i, 'tiny'],
  [/\b(klein\w*|small)/i, 'small'],
  [/\b(gro(ß|ss)\w*|large)/i, 'large'],
  [/\b(riesig\w*|huge)/i, 'huge'],
  [/\b(gigantisch\w*|gargantuan)/i, 'gargantuan'],
]

/**
 * Größe aus dem SRD-Typ („Großer Riese“): das zuerst genannte Wort. Bei einer Wahl wie
 * „Kleiner oder mittelgroßer Humanoide“ / „Medium or Small“ gilt Mittelgroß – das ist der
 * Normalfall (Menschen, Wachen, Adelige …).
 */
export function sizeFromType(type: string | null | undefined): Size | null {
  if (!type) return null
  let best: { index: number; size: Size } | null = null
  let medium = false
  for (const [re, size] of SIZE_WORDS) {
    const m = re.exec(type)
    if (!m) continue
    if (size === 'medium') medium = true
    if (best === null || m.index < best.index) best = { index: m.index, size }
  }
  return medium ? 'medium' : (best?.size ?? null)
}

const DAMAGE_MECHANICS = [
  ['damage_resistances', /^(resistenzen|resistances|damage resistances)$/i],
  ['damage_immunities', /^(immunitäten|immunities|damage immunities)$/i],
  ['damage_vulnerabilities', /^(anfälligkeiten|vulnerabilities|damage vulnerabilities)$/i],
] as const

/** Resistenzen, Immunitäten, Anfälligkeiten aus den Mechanik-Zeilen des SRD (zum Rechnen). */
export function damageTypesFromMechanics(mechanik: { betrifft: string; effekt: string }[]) {
  const out: Partial<Record<(typeof DAMAGE_MECHANICS)[number][0], DamageType[]>> = {}
  for (const [field, re] of DAMAGE_MECHANICS) {
    const found = mechanik.filter((m) => re.test(m.betrifft.trim())).flatMap((m) => parseDamageTypes(m.effekt))
    if (found.length) out[field] = [...new Set(found)]
  }
  return out
}

/**
 * Kreatur aus dem SRD als NPC-Gegnertyp mit Stat-Block.
 * Ein Verweis auf die Regelkarte steht in den DM-Notizen (inkl. Lizenzhinweis).
 */
export function creatureToNpc(rule: Rule, lang: Lang): NPCCreate {
  const d = (rule.daten ?? {}) as Record<string, unknown>
  const scores = Object.values((d.attribute as Record<string, number>) ?? {})
  // Schadensarten stehen strukturiert im Stat-Block; als Text bleiben nur Zustandsimmunitäten
  const bonuses = (rule.mechanik ?? [])
    .filter((m) => !OWN_FIELDS.has(m.betrifft.toLowerCase()))
    .flatMap((m) => {
      const kind = DAMAGE_MECHANICS.find(([, re]) => re.test(m.betrifft.trim()))
      if (!kind) return [`${m.betrifft} ${m.effekt}`]
      const conditions = m.effekt.split(';')[1]?.trim()
      const leftover = parseDamageTypes(m.effekt).length ? conditions : m.effekt
      if (!leftover) return []
      return [kind[0] === 'damage_immunities' && conditions ? `${lang === 'de' ? 'Zustandsimmunitäten' : 'Condition Immunities'} ${leftover}` : `${m.betrifft} ${leftover}`]
    })
  const source = lang === 'de' ? 'Werte aus dem SRD 5.2.1 (CC-BY-4.0)' : 'Stats from SRD 5.2.1 (CC-BY-4.0)'
  return {
    name: rule.titel.slice(0, 200),
    title: typeof d.typ === 'string' ? d.typ : null,
    is_generic: true,
    ac: firstInt(d.ruestungsklasse),
    hp_max: firstInt(d.trefferpunkte),
    speed: typeof d.bewegungsrate === 'string' ? d.bewegungsrate : null,
    size: sizeFromType(typeof d.typ === 'string' ? d.typ : null),
    str_score: scores[0] ?? null,
    dex_score: scores[1] ?? null,
    con_score: scores[2] ?? null,
    int_score: scores[3] ?? null,
    wis_score: scores[4] ?? null,
    cha_score: scores[5] ?? null,
    challenge: typeof d.hg === 'string' ? d.hg : null,
    key_bonuses: bonuses.join(' · ') || null,
    ...damageTypesFromMechanics(rule.mechanik ?? []),
    dm_notes: `${source}: ${ruleLink(rule.id, rule.titel)}`,
    actions: parseActions(rule.details ?? ''),
  }
}

type StatTemplateCreate = components['schemas']['StatTemplateCreate']

/** Kreatur aus dem SRD als Stat-Vorlage (Werte, Boni, Aktionen; Quelle in den Notizen). */
export function creatureToTemplate(rule: Rule, lang: Lang): StatTemplateCreate {
  const { name, title, ac, hp_max, speed, size, str_score, dex_score, con_score, int_score, wis_score, cha_score, challenge, key_bonuses, damage_resistances, damage_immunities, damage_vulnerabilities, dm_notes, actions } =
    creatureToNpc(rule, lang)
  return {
    name,
    creature_type: title?.slice(0, 200) ?? null,
    ac,
    hp_max,
    speed,
    size,
    str_score,
    dex_score,
    con_score,
    int_score,
    wis_score,
    cha_score,
    challenge,
    key_bonuses,
    damage_resistances,
    damage_immunities,
    damage_vulnerabilities,
    notes: dm_notes,
    source_rule_id: rule.id,
    actions,
  }
}
