/**
 * Charakterbogen (Regeln 2024): Berechnung aller abgeleiteten Werte und Übernahme aus dem SRD.
 * Gespeichert wird nur der Bogen (`pcs.sheet`); RK, Initiative, Rettungswürfe, passive Werte und
 * Fertigkeitsboni werden hier berechnet und zusätzlich in die bisherigen SC-Felder geschrieben,
 * damit Tracker, Rast und Spieleransicht unverändert funktionieren.
 */
import type { components } from '@/api/schema'
import { diceInText } from '@/lib/dice'
import { ABILITIES, type AbilityKey, SKILLS, modifier, proficiencyBonus } from '@/lib/dnd'
import type { Rule } from '@/rules/types'

type S = components['schemas']
export type Sheet = S['CharacterSheet']
export type SheetWeapon = S['SheetWeapon']
export type SheetSpell = S['SheetSpell']
export type SheetResource = S['SheetResource']
export type SheetItem = S['SheetItem']
export type DamageType = NonNullable<SheetWeapon['damage_type']>
export type SkillProf = 'half' | 'proficient' | 'expertise'

// ------------------------------------------------------------------ Begriffe

export const DAMAGE_TYPES: { value: DamageType; label: string; stem: string }[] = [
  { value: 'acid', label: 'Säure', stem: 'säure' },
  { value: 'bludgeoning', label: 'Wucht', stem: 'wucht' },
  { value: 'cold', label: 'Kälte', stem: 'kälte' },
  { value: 'fire', label: 'Feuer', stem: 'feuer' },
  { value: 'force', label: 'Energie', stem: 'energie' },
  { value: 'lightning', label: 'Blitz', stem: 'blitz' },
  { value: 'necrotic', label: 'Nekrotisch', stem: 'nekrotisch' },
  { value: 'piercing', label: 'Stich', stem: 'stich' },
  { value: 'poison', label: 'Gift', stem: 'gift' },
  { value: 'psychic', label: 'Psychisch', stem: 'psychisch' },
  { value: 'radiant', label: 'Gleißend', stem: 'gleißend' },
  { value: 'slashing', label: 'Hieb', stem: 'hieb' },
  { value: 'thunder', label: 'Schall', stem: 'schall' },
]
export const damageLabel = (t: DamageType | null | undefined) => DAMAGE_TYPES.find((d) => d.value === t)?.label ?? ''

/** Schadensart aus deutschem Text („8W6 Feuerschaden“, „1W8 Hieb“, „nekrotischen Schaden“). */
export function parseDamageType(text: string | null | undefined): DamageType | null {
  if (!text) return null
  const t = text.toLowerCase()
  let best: { v: DamageType; i: number } | null = null
  for (const d of DAMAGE_TYPES) {
    const i = t.search(new RegExp(`${d.stem}(?:schaden|e[nrs]?\\b|\\b)`))
    if (i >= 0 && (!best || i < best.i)) best = { v: d.value, i }
  }
  return best?.v ?? null
}

const EN_DAMAGE: Record<DamageType, string> = {
  acid: 'acid',
  bludgeoning: 'bludgeoning',
  cold: 'cold',
  fire: 'fire',
  force: 'force',
  lightning: 'lightning',
  necrotic: 'necrotic',
  piercing: 'piercing',
  poison: 'poison',
  psychic: 'psychic',
  radiant: 'radiant',
  slashing: 'slashing',
  thunder: 'thunder',
}

/** Alle Schadensarten in einem Text (z. B. Resistenzen eines Stat-Blocks: „Gift; Vergiftet“).
 *  Gesucht wird am Wortanfang (deutsch und englisch), also zählt „Vergiftet“ nicht; den
 *  englischen Zustand „Poisoned“ nehmen wir vorher heraus. */
export function parseDamageTypes(text: string | null | undefined): DamageType[] {
  if (!text) return []
  const t = text.toLowerCase().replace(/\bpoisoned\b/g, '')
  return DAMAGE_TYPES.filter((d) => new RegExp(`(?<![a-zäöüß])(?:${d.stem}|${EN_DAMAGE[d.value]})`).test(t)).map((d) => d.value)
}

// ------------------------------------------------------------------ Klassen (SRD 5.2.1)

type Caster = 'full' | 'half' | 'pact' | null
type ClassInfo = { die: 'W6' | 'W8' | 'W10' | 'W12'; saves: AbilityKey[]; caster: Caster; spell?: AbilityKey }

export const CLASS_INFO: Record<string, ClassInfo> = {
  Barbar: { die: 'W12', saves: ['str', 'con'], caster: null },
  Barde: { die: 'W8', saves: ['dex', 'cha'], caster: 'full', spell: 'cha' },
  Druide: { die: 'W8', saves: ['int', 'wis'], caster: 'full', spell: 'wis' },
  Hexenmeister: { die: 'W8', saves: ['wis', 'cha'], caster: 'pact', spell: 'cha' },
  Kämpfer: { die: 'W10', saves: ['str', 'con'], caster: null },
  Kleriker: { die: 'W8', saves: ['wis', 'cha'], caster: 'full', spell: 'wis' },
  Magier: { die: 'W6', saves: ['int', 'wis'], caster: 'full', spell: 'int' },
  Mönch: { die: 'W8', saves: ['str', 'dex'], caster: null },
  Paladin: { die: 'W10', saves: ['wis', 'cha'], caster: 'half', spell: 'cha' },
  Schurke: { die: 'W8', saves: ['dex', 'int'], caster: null },
  Waldläufer: { die: 'W10', saves: ['str', 'dex'], caster: 'half', spell: 'wis' },
  Zauberer: { die: 'W6', saves: ['con', 'cha'], caster: 'full', spell: 'cha' },
}

const FULL: number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
]
// Halbzauberer 2024 (Paladin, Waldläufer): Zauberplätze ab Stufe 1
const HALF: number[][] = [
  [2],
  [2],
  [3],
  [3],
  [4, 2],
  [4, 2],
  [4, 3],
  [4, 3],
  [4, 3, 2],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2],
]
/** Paktmagie (Hexenmeister): [Anzahl, Grad] je Stufe */
const PACT: [number, number][] = [
  [1, 1],
  [2, 1],
  [2, 2],
  [2, 2],
  [2, 3],
  [2, 3],
  [2, 4],
  [2, 4],
  [2, 5],
  [2, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [3, 5],
  [4, 5],
  [4, 5],
  [4, 5],
  [4, 5],
]

export function classInfo(className: string | null | undefined): ClassInfo | null {
  if (!className) return null
  const key = Object.keys(CLASS_INFO).find((k) => className.toLowerCase().startsWith(k.toLowerCase()))
  return key ? CLASS_INFO[key] : null
}

/** Zauberplätze laut Klassentabelle (bisher verbrauchte bleiben verbraucht, soweit vorhanden). */
export function slotsFor(className: string | null | undefined, level: number, current?: Sheet['slots']): Pick<Sheet, 'slots' | 'pact'> {
  const info = classInfo(className)
  const lvl = Math.min(20, Math.max(1, level))
  if (info?.caster === 'pact') {
    const [max, grade] = PACT[lvl - 1]
    return { slots: [], pact: { level: grade, max, used: 0 } }
  }
  const table = info?.caster === 'full' ? FULL : info?.caster === 'half' ? HALF : null
  const row = table ? table[lvl - 1] : []
  return { slots: row.map((max, i) => ({ max, used: Math.min(max, current?.[i]?.used ?? 0) })), pact: null }
}

// ------------------------------------------------------------------ Bogen anlegen

let n = 0
export function sheetId(prefix: string) {
  n = (n + 1) % 1296
  return `${prefix}${Date.now().toString(36)}${n.toString(36)}`
}

type PcLike = {
  character_class?: string | null
  level?: number | null
  speed?: string | null
  skills?: { skill_key: string; proficiency?: string | null }[] | null
}

/** Neuer Bogen mit Klassenvorgaben (Trefferwürfel, Rettungswürfe, Zauber) und vorhandenen Fertigkeiten. */
export function newSheet(pc: PcLike): Sheet {
  const info = classInfo(pc.character_class)
  const skills: Record<string, SkillProf> = {}
  for (const s of pc.skills ?? []) if (s.proficiency === 'proficient' || s.proficiency === 'expertise') skills[s.skill_key] = s.proficiency
  const speed = /(\d+(?:[.,]\d+)?)/.exec(pc.speed ?? '')
  return {
    version: 1,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    save_proficiencies: info?.saves ?? [],
    skills,
    armor: { name: null, kind: 'none', base: 10, bonus: 0, rule_id: null },
    shield: false,
    ac_formula: 'armor',
    ac_bonus: 0,
    ac_override: null,
    hit_die: info?.die ?? null,
    hit_dice_used: 0,
    speed_m: speed ? Number.parseFloat(speed[1].replace(',', '.')) : 9,
    initiative_extra: 0,
    spell_ability: info?.spell ?? null,
    spell_bonus: 0,
    ...slotsFor(pc.character_class, pc.level ?? 1),
    weapons: [],
    spells: [],
    resources: [],
    items: [],
    currency: { pm: 0, gm: 0, em: 0, sm: 0, km: 0 },
    resistances: [],
    immunities: [],
    vulnerabilities: [],
    condition_immunities: [],
    features: null,
    proficiencies_text: null,
    languages: null,
    inspiration: false,
    exhaustion: 0,
  }
}

/** Durchschnittliche TP nach Regeln 2024: Stufe 1 voller Würfel, danach Durchschnitt (aufgerundet) + KON je Stufe. */
export function averageHp(die: Sheet['hit_die'], level: number, conMod: number): number | null {
  if (!die) return null
  const sides = Number(die.slice(1))
  const lvl = Math.min(20, Math.max(1, level))
  return sides + (lvl - 1) * (sides / 2 + 1) + lvl * conMod
}

// ------------------------------------------------------------------ Berechnung

export type DerivedWeapon = { weapon: SheetWeapon; toHit: number; damageText: string; damageBonus: number }
export type DerivedSpell = { spell: SheetSpell; toHit: number | null; dc: number | null }

export type Derived = {
  pb: number
  mods: Record<AbilityKey, number>
  saves: Record<AbilityKey, number>
  skills: Record<string, { bonus: number; prof: SkillProf | null }>
  passive: { perception: number; insight: number; investigation: number }
  ac: number
  acNote: string
  initiative: number
  spellAttack: number | null
  spellDc: number | null
  weapons: DerivedWeapon[]
  spells: DerivedSpell[]
  hitDiceMax: number
}

const SKILL_FACTOR: Record<SkillProf, (pb: number) => number> = { half: (pb) => Math.floor(pb / 2), proficient: (pb) => pb, expertise: (pb) => pb * 2 }

function sign(v: number) {
  return v >= 0 ? `+${v}` : `−${Math.abs(v)}`
}

export function derive(sheet: Sheet, level: number): Derived {
  const pb = proficiencyBonus(level)
  const a = sheet.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
  const mods = Object.fromEntries(ABILITIES.map((x) => [x.key, modifier(a[x.key] ?? 10) ?? 0])) as Record<AbilityKey, number>
  const saveProf = new Set(sheet.save_proficiencies ?? [])
  const saves = Object.fromEntries(ABILITIES.map((x) => [x.key, mods[x.key] + (saveProf.has(x.key) ? pb : 0)])) as Record<AbilityKey, number>
  const skills: Derived['skills'] = {}
  for (const s of SKILLS) {
    const prof = (sheet.skills?.[s.key] as SkillProf | undefined) ?? null
    skills[s.key] = { bonus: mods[s.ability] + (prof ? SKILL_FACTOR[prof](pb) : 0), prof }
  }

  // Rüstungsklasse
  const armor = sheet.armor ?? { kind: 'none', base: 10, bonus: 0 }
  const shield = sheet.shield ? 2 : 0
  const bonus = sheet.ac_bonus ?? 0
  let ac: number
  let acNote: string
  switch (sheet.ac_formula) {
    case 'barbarian':
      ac = 10 + mods.dex + mods.con
      acNote = 'Ungerüstete Verteidigung (10 + GES + KON)'
      break
    case 'monk':
      ac = 10 + mods.dex + mods.wis
      acNote = 'Ungerüstete Verteidigung (10 + GES + WEI)'
      break
    case 'natural':
      ac = (armor.base ?? 10) + mods.dex
      acNote = `Natürliche Rüstung (${armor.base ?? 10} + GES)`
      break
    default: {
      const base = armor.kind === 'none' ? 10 : (armor.base ?? 10)
      const dex = armor.kind === 'heavy' ? 0 : armor.kind === 'medium' ? Math.min(2, mods.dex) : mods.dex
      ac = base + dex + (armor.bonus ?? 0)
      acNote = armor.kind === 'none' ? 'ohne Rüstung (10 + GES)' : `${armor.name || 'Rüstung'} (${base}${armor.kind === 'heavy' ? '' : armor.kind === 'medium' ? ' + GES max. 2' : ' + GES'}${armor.bonus ? ` ${sign(armor.bonus)}` : ''})`
    }
  }
  ac += shield + bonus
  if (shield) acNote += ' + Schild'
  if (bonus) acNote += ` ${sign(bonus)}`
  if (sheet.ac_override !== null && sheet.ac_override !== undefined) {
    ac = sheet.ac_override
    acNote = 'fest eingetragen'
  }

  const spellMod = sheet.spell_ability ? mods[sheet.spell_ability] : null
  const spellAttack = spellMod === null ? null : pb + spellMod + (sheet.spell_bonus ?? 0)
  const spellDc = spellMod === null ? null : 8 + pb + spellMod + (sheet.spell_bonus ?? 0)

  const weapons = (sheet.weapons ?? []).map((w): DerivedWeapon => {
    const ab = w.ability ?? 'str'
    const mod = ab === 'finesse' ? Math.max(mods.str, mods.dex) : mods[ab]
    const toHit = mod + (w.proficient === false ? 0 : pb) + (w.bonus ?? 0)
    const damageBonus = (w.add_modifier === false ? 0 : mod) + (w.bonus ?? 0)
    const dmg = w.damage ? `${w.damage}${damageBonus ? ` ${sign(damageBonus)}` : ''}` : damageBonus ? String(damageBonus) : ''
    const damageText = [dmg, damageLabel(w.damage_type), w.extra_damage].filter(Boolean).join(' ')
    return { weapon: w, toHit, damageText, damageBonus }
  })
  const spells = (sheet.spells ?? []).map((s): DerivedSpell => ({
    spell: s,
    toHit: s.kind === 'attack' ? spellAttack : null,
    dc: s.kind === 'save' ? spellDc : null,
  }))

  return {
    pb,
    mods,
    saves,
    skills,
    passive: { perception: 10 + skills.perception.bonus, insight: 10 + skills.insight.bonus, investigation: 10 + skills.investigation.bonus },
    ac,
    acNote,
    initiative: mods.dex + (sheet.initiative_extra ?? 0),
    spellAttack,
    spellDc,
    weapons,
    spells,
    hitDiceMax: Math.min(20, Math.max(1, level)),
  }
}

/** Werte für die bisherigen SC-Felder (Tracker, Spieltisch, Rast). */
export function pcFieldsFromSheet(sheet: Sheet, level: number) {
  const d = derive(sheet, level)
  return {
    ac: d.ac,
    initiative_bonus: d.initiative,
    passive_perception: d.passive.perception,
    passive_insight: d.passive.insight,
    passive_investigation: d.passive.investigation,
    save_str: d.saves.str,
    save_dex: d.saves.dex,
    save_con: d.saves.con,
    save_int: d.saves.int,
    save_wis: d.saves.wis,
    save_cha: d.saves.cha,
    speed: sheet.speed_m !== null && sheet.speed_m !== undefined ? `${String(sheet.speed_m).replace('.', ',')} m` : null,
    skills: Object.entries(d.skills)
      .filter(([, v]) => v.prof === 'proficient' || v.prof === 'expertise')
      .map(([key, v]) => ({ skill_key: key, bonus: v.bonus, proficiency: v.prof as 'proficient' | 'expertise' })),
  }
}

// ------------------------------------------------------------------ Übernahme aus dem SRD

const NUM_WORDS: Record<string, number> = { eineinhalb: 1.5, drei: 3, viereinhalb: 4.5, sechs: 6, neun: 9, zwölf: 12, fünfzehn: 15, achtzehn: 18, dreißig: 30 }
const num = (s: string) => NUM_WORDS[s.toLowerCase()] ?? Number.parseFloat(s.replace(',', '.'))
const N = '(\\d+(?:,\\d+)?|eineinhalb|drei|viereinhalb|sechs|neun|zwölf|fünfzehn|achtzehn|dreißig)'

const ABILITY_WORDS: Record<string, AbilityKey> = { stärke: 'str', geschicklichkeit: 'dex', konstitution: 'con', intelligenz: 'int', weisheit: 'wis', charisma: 'cha' }

function mech(rule: Rule, key: string): string | null {
  return rule.mechanik?.find((m) => m.betrifft.toLowerCase().startsWith(key.toLowerCase()))?.effekt ?? null
}

/** Waffe aus einem SRD-Eintrag (Schaden, Schadensart, Finesse/Fernkampf, Reichweite). */
export function weaponFromRule(rule: Rule): SheetWeapon {
  const daten = (rule.daten ?? {}) as { schaden?: string; eigenschaften?: string[]; typ?: string }
  const damageText = daten.schaden ?? mech(rule, 'Schaden') ?? ''
  const props = daten.eigenschaften ?? (mech(rule, 'Eigenschaften')?.split(/,\s*/) ?? [])
  const ranged = /fernkampf/i.test(daten.typ ?? rule.unterkategorie ?? '')
  const finesse = props.some((p) => /finesse/i.test(p))
  const range = props.find((p) => /reichweite/i.test(p)) ?? null
  return {
    id: sheetId('w'),
    name: rule.titel,
    ability: finesse ? 'finesse' : ranged ? 'dex' : 'str',
    proficient: true,
    bonus: 0,
    damage: diceInText(damageText) ?? (damageText.split(' ')[0] || null),
    damage_type: parseDamageType(damageText),
    extra_damage: null,
    add_modifier: true,
    range: range ? (/\((.*)\)/.exec(range)?.[1] ?? range) : null,
    properties: props.slice(0, 12),
    rule_id: rule.id,
    notes: null,
  }
}

/** Rüstung aus einem SRD-Eintrag. Schild → null (Schild ist ein eigener Schalter). */
export function armorFromRule(rule: Rule): Sheet['armor'] | null {
  const daten = (rule.daten ?? {}) as { typ?: string; ruestungsklasse?: string }
  const typ = daten.typ ?? rule.unterkategorie ?? ''
  if (/schild/i.test(typ)) return null
  const rk = daten.ruestungsklasse ?? mech(rule, 'Rüstungsklasse') ?? ''
  const base = Number.parseInt(/\d+/.exec(rk)?.[0] ?? '10', 10)
  const kind = /mittel/i.test(typ) ? 'medium' : /schwer/i.test(typ) ? 'heavy' : /leicht/i.test(typ) ? 'light' : 'none'
  return { name: rule.titel, kind, base, bonus: 0, rule_id: rule.id }
}

/** Zauber aus einem SRD-Eintrag: Grad, Angriff oder Rettungswurf, Schaden, Bereich, Konzentration. */
export function spellFromRule(rule: Rule): SheetSpell {
  const sub = rule.unterkategorie ?? ''
  const level = /zaubertrick/i.test(sub) ? 0 : Number.parseInt(/Grad (\d)/.exec(sub)?.[1] ?? '0', 10)
  const text = rule.details ?? rule.kurzfassung.join(' ')
  const main = text.split(/\*\*\*/)[0] // ohne „Verwenden von Zauberplätzen höheren Grades“
  const saveWord = /(Stärke|Geschicklichkeit|Konstitution|Intelligenz|Weisheit|Charisma)s?rettungswurf/i.exec(main)
  const attack = /Zauberangriff/i.test(main)
  const heal = /Trefferpunkte[^.]*zurück|zurück[^.]*Trefferpunkte/i.test(main) && !/Schaden/i.test(main.split('.')[0])
  const kind: SheetSpell['kind'] = attack ? 'attack' : saveWord ? 'save' : heal ? 'heal' : 'utility'
  // Sonstige Zauber mit festem Schaden ohne Wurf (z. B. Magisches Geschoss): Satz mit Würfeln und „Schaden“
  const autoDamage = kind === 'utility' ? (main.split(/(?<=[.!?])\s+/).find((x) => diceInText(x) && /schaden/i.test(x)) ?? null) : null
  const dice = kind === 'utility' ? (autoDamage ? diceInText(autoDamage) : null) : diceInText(main)
  const duration = mech(rule, 'Wirkungsdauer') ?? rule.mechanik?.[4]?.effekt ?? ''
  const area = (() => {
    let m = new RegExp(`Kegel(?:s)? von ${N} Metern`, 'i').exec(main) ?? new RegExp(`${N}[- ]Meter[- ]Kegel`, 'i').exec(main)
    if (m) return { shape: 'cone' as const, size_m: num(m[1]) }
    m = new RegExp(`Kugel mit einem Radius von ${N} Metern`, 'i').exec(main)
    if (m) return { shape: 'sphere' as const, size_m: num(m[1]) }
    m = new RegExp(`Zylinder(?:s)? mit einem Radius von ${N} Metern`, 'i').exec(main)
    if (m) return { shape: 'cylinder' as const, size_m: num(m[1]) }
    m = new RegExp(`Würfel(?:s)? mit einer Seitenlänge von ${N} Metern`, 'i').exec(main)
    if (m) return { shape: 'cube' as const, size_m: num(m[1]) }
    m = new RegExp(`${N} Meter langen[^.]*Linie`, 'i').exec(main)
    if (m) return { shape: 'line' as const, size_m: num(m[1]) }
    return null
  })()
  return {
    id: sheetId('s'),
    name: rule.titel,
    level,
    prepared: true,
    kind,
    save_ability: saveWord ? ABILITY_WORDS[saveWord[1].toLowerCase()] : null,
    damage: dice,
    damage_type: kind === 'heal' ? null : kind === 'utility' ? parseDamageType(autoDamage) : parseDamageType(main),
    half_on_save: kind === 'save' && /die Hälfte|halben Schaden/i.test(main),
    concentration: /konzentration/i.test(duration),
    ritual: /ritual/i.test(sub) || rule.mechanik?.some((x) => /ritual/i.test(x.effekt)) === true,
    area,
    range: mech(rule, 'Reichweite') ?? rule.mechanik?.[2]?.effekt ?? null,
    rule_id: rule.id,
    notes: null,
  }
}
