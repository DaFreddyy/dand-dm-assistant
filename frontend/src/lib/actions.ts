/**
 * Rechenkern für Aktionen mit Zielauswahl (Angriffe, Zauber, Fähigkeiten).
 *
 * Fred würfelt selbst und trägt nur die Würfelwerte ein; diese Datei sammelt die Aktionen eines
 * Teilnehmers (SC-Bogen oder NPC-Stat-Block), sagt, welches Würfelergebnis nötig ist
 * („Treffer ab 13“, „geschafft ab 11“), und rechnet Treffer, Rettung und Schaden aus –
 * inklusive kritischer Treffer, Vorteil/Nachteil, halbem Schaden und Resistenzen (Regeln 2024).
 */
import { type DamageType, type Sheet, type SheetSpell, damageLabel, derive, parseDamageType } from '@/lib/character'
import { ABILITIES, type AbilityKey, modifier } from '@/lib/dnd'
import { type SizeLimit, conditionIds, conditionImmunitiesFromBonuses, conditionsInText, defaultConditions, sizeLimitIn } from '@/lib/conditions'
import { critTerms, diceInText, formatExpr, parseDice, type Term } from '@/lib/dice'

// ------------------------------------------------------------------ Aktionen

export type ActionKind = 'attack' | 'save' | 'heal' | 'auto' | 'utility' | 'multi'

/** Ein Schadensanteil: Würfel plus fester Bonus und Schadensart („1W8+3 Hieb“, „+1W6 Feuer“). */
export type DamagePart = { dice: string; type: DamageType | null }

export type CombatAction = {
  id: string
  source: 'weapon' | 'spell' | 'npc'
  name: string
  kind: ActionKind
  toHit: number | null
  saveDc: number | null
  saveAbility: AbilityKey | null
  parts: DamagePart[]
  halfOnSave: boolean
  area: SheetSpell['area'] | null
  range: string | null
  /** Zaubergrad (0 = Zaubertrick); null bei Waffen und NPC-Aktionen */
  level: number | null
  concentration: boolean
  ruleId: string | null
  description: string | null
  /** NPC-Aktionsart (Aktion, Bonusaktion, Reaktion, legendär) */
  npcKind?: string
  /** begrenzte Nutzung (NPC): „3/Tag“ oder „Aufladung 5–6“; Schlüssel = Name der Aktion */
  uses?: Uses | null
  /** mehrere Geschosse/Strahlen, frei auf Ziele verteilbar (Magisches Geschoss, Sengender Strahl …) */
  projectiles?: Projectiles | null
  /** Mehrfachangriff: IDs der Teilaktionen in Reihenfolge (jede Zeile im Aktionsfeld umstellbar) */
  steps?: string[]
  /** Zustände, die bei Treffer bzw. misslungenem Rettungswurf vorgeschlagen werden (Regel-IDs) */
  conditions?: string[]
  /** Zustände (auch im Rettungswurf nach Treffer) nur bis zu dieser Zielgröße („höchstens Groß“) */
  sizeLimit?: SizeLimit | null
  /** NPC mit Zauberplätzen (ältere Stat-Blöcke): Plätze je Grad; Verbrauch in `resources_used` unter „Platz N“ */
  slotPool?: { level: number; max: number }[]
  /** fester Wirkungsgrad (NPC: „Version des 4. Grades“), Würfel sind schon hochgestuft */
  castLevel?: number | null
  /** Rettungswurf nach einem Treffer („… erleidet den folgenden Effekt: Konstitutionsrettungswurf: SG 10. Misserfolg: …“) */
  rider?: Rider | null
}

export type Rider = {
  ability: AbilityKey | null
  dc: number
  failText: string
  conditions: string[]
  /** Schaden bei Misserfolg („… erleidet 9 (2W8) Giftschaden“) */
  parts: DamagePart[]
  /** bei Erfolg halber Schaden */
  halfOnSave: boolean
}

const ABILITY_STEMS: [RegExp, AbilityKey][] = [
  [/^(stärke|strength)/i, 'str'],
  [/^(geschicklichkeit|dexterity)/i, 'dex'],
  [/^(konstitution|constitution)/i, 'con'],
  [/^(intelligenz|intelligence)/i, 'int'],
  [/^(weisheit|wisdom)/i, 'wis'],
  [/^(charisma)/i, 'cha'],
]

/**
 * Rettungswurf, den ein Treffer auslöst. Formen: „Konstitutionsrettungswurf: SG 10. Misserfolg: …“ (2024),
 * „muss einen Konstitutionsrettungswurf (SG 11) bestehen, oder …“ (älter), „Constitution Saving Throw: DC 12.
 * Failure: …“ und – nach englischem Import ohne Attribut – „… following effect. DC 10. The target …“.
 * Ausgelöst „wann immer … eine lange Rast beendet“ zählt nicht (kein Sofort-Effekt).
 */
export function riderOf(text: string | null | undefined): Rider | null {
  if (!text) return null
  const t = text.replace(/[*_]/g, '').replace(/\s+/g, ' ')
  const make = (abilityWord: string | null, dc: string, fail: string, at: number): Rider | null => {
    if (/(lange Rast|long rest)/i.test(t.slice(Math.max(0, at - 120), at))) return null
    const failText = fail
      .split(/\b(?:Erfolg|Success|Misserfolg um|Failure by)\b/)[0]
      .replace(/[,;]?\s*(?:bei(?: einem)?|on a)\s*$/i, '')
      .trim()
    const ability = abilityWord ? (ABILITY_STEMS.find(([re]) => re.test(abilityWord))?.[1] ?? null) : null
    const halfOnSave = /(Erfolg:\s*Halber Schaden|Erfolg (?:die|nur die) Hälfte|halb so viel|Success:\s*Half|half as much)/i.test(fail)
    return { ability, dc: Number(dc), failText, conditions: conditionsInText(failText), parts: npcDamageParts(failText), halfOnSave }
  }
  let m = /(\p{L}+?)s?-?rettungswurf:?\s*SG\s*(\d+)\.?\s*(?:Erster\s+)?Misserfolg:\s*(.+)$/iu.exec(t)
  if (m) return make(m[1], m[2], m[3], m.index)
  m = /(\p{L}+?)s?rettungswurf\s*\(SG\s*(\d+)\)\s*bestehen,?\s*(?:oder|sonst)\s*(.+)$/iu.exec(t)
  if (m) return make(m[1], m[2], m[3], m.index)
  m = /(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw:?\s*DC\s*(\d+)\.?\s*(?:First\s+)?Failure:\s*(.+)$/i.exec(t)
  if (m) return make(m[1], m[2], m[3], m.index)
  m = /(?:following effect|folgenden Effekt)[.:]?\s*(?:DC|SG)\s*(\d+)\.\s*(.+)$/i.exec(t)
  if (m) return make(null, m[1], m[2], m.index)
  return null
}

/** Schlüssel für verbrauchte NPC-Zauberplätze in `resources_used` */
export const npcSlotKey = (level: number) => `Platz ${level}`

/** Mehrere Geschosse oder Strahlen: Anzahl beim Wirken, +perLevel je höherem Platz; jedes einzeln (Angriff, Schaden). */
export type Projectiles = { count: number; perLevel: number; noun: string }

const NUMBER_WORDS: Record<string, number> = { ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, neun: 9, zwölf: 12, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
const PROJECTILE_NAMES: [RegExp, Omit<Projectiles, 'count'> & { count: number; cantrip?: boolean }][] = [
  [/^(magisches geschoss|magic missile)$/i, { count: 3, perLevel: 1, noun: 'Wurfpfeil' }],
  [/^(sengender strahl|scorching ray)$/i, { count: 3, perLevel: 1, noun: 'Strahl' }],
  [/^(schauriger strahl|schauerlicher strahl|eldritch blast)$/i, { count: 1, perLevel: 0, noun: 'Strahl', cantrip: true }],
]

/** Strahlen eines Zaubertricks nach Stufe (Regeln 2024: ab 5, 11, 17 je einer mehr). */
export function cantripBeams(level: number): number {
  return 1 + (level >= 5 ? 1 : 0) + (level >= 11 ? 1 : 0) + (level >= 17 ? 1 : 0)
}

/**
 * Erkennt Zauber mit mehreren Geschossen/Strahlen aus dem Regeltext („Du erschaffst drei leuchtende
 * Wurfpfeile …“, „… mehr Strahlen, wenn du die 5. (zwei Strahlen) … erreichst“), sonst am Namen.
 * `cantrip` = Anzahl wächst mit der Charakterstufe statt mit dem Platz.
 */
export function projectilesOf(name: string, details: string | null | undefined): (Projectiles & { cantrip: boolean }) | null {
  const text = (details ?? '').replace(/\s+/g, ' ')
  if (text) {
    const nouns = '(Wurfpfeile|Geschosse|Strahlen|Pfeile|darts|rays|beams|missiles)'
    const cantrip = new RegExp(`mehr ${nouns}|more ${nouns}`, 'i').test(text) && /(Zaubertrick-Aufwertung|Cantrip Upgrade)/i.test(text)
    if (cantrip) return { count: 1, perLevel: 0, noun: singular(new RegExp(`mehr ${nouns}|more ${nouns}`, 'i').exec(text)!.slice(1).find(Boolean)!), cantrip: true }
    const many = new RegExp(`\\b(zwei|drei|vier|fünf|two|three|four|five|\\d)\\s+(?:[a-zäöüß-]+\\s+){0,2}${nouns}`, 'i').exec(text)
    if (many) {
      const count = NUMBER_WORDS[many[1].toLowerCase()] ?? Number(many[1])
      const more = /(zusätzlichen|weiteren|additional|one more)\s+(Wurfpfeil|Geschoss|Strahl|Pfeil|dart|ray|beam|missile)/i.test(text) ? 1 : 0
      if (count > 1) return { count, perLevel: more, noun: singular(many[2]), cantrip: false }
    }
  }
  const known = PROJECTILE_NAMES.find(([re]) => re.test(name.trim()))?.[1]
  return known ? { count: known.count, perLevel: known.perLevel, noun: known.noun, cantrip: !!known.cantrip } : null
}

function singular(noun: string): string {
  const n = noun.toLowerCase()
  if (n.startsWith('wurfpfeil') || n.startsWith('dart')) return 'Wurfpfeil'
  if (n.startsWith('geschoss') || n.startsWith('missile')) return 'Geschoss'
  if (n.startsWith('pfeil')) return 'Pfeil'
  return 'Strahl'
}

export type Uses = { kind: 'per_day'; max: number } | { kind: 'recharge'; min: number }

/** „Feuerodem (Aufladung 5–6)“, „Netz (Aufladung 6)“, „Verderben (3/Tag)“, „1/Tag je: …“ */
export function usesOf(name: string, description?: string | null): Uses | null {
  const text = `${name} ${description ?? ''}`
  const recharge = /(?:Aufladung|Recharge)\s*(\d)/i.exec(name) ?? /\((?:Aufladung|Recharge)\s*(\d)/i.exec(text)
  if (recharge) return { kind: 'recharge', min: Number(recharge[1]) }
  const perDay =
    /(\d+)\s*\/\s*(?:Tag|Day)/i.exec(name) ??
    /(\d+)\s*-?\s*mal\s+(?:täglich|pro Tag)/i.exec(name) ??
    /\((\d+)\s*\/\s*(?:Tag|Day)/i.exec(text) ??
    /\((\d+)\s*-?\s*mal\s+(?:täglich|pro Tag)/i.exec(text)
  if (perDay) return { kind: 'per_day', max: Number(perDay[1]) }
  return null
}

const ABILITY_WORDS: [RegExp, AbilityKey][] = [
  [/^(stä|stae|str|stärke|staerke|strength)/i, 'str'],
  [/^(ges|dex|geschick)/i, 'dex'],
  [/^(kon|con|konstitution)/i, 'con'],
  [/^(int)/i, 'int'],
  [/^(wei|wis|weisheit)/i, 'wis'],
  [/^(cha)/i, 'cha'],
]

/** Attribut aus „GES“, „dex“, „Geschicklichkeit“, „Wisdom“ … */
export function abilityKey(text: string | null | undefined): AbilityKey | null {
  if (!text) return null
  const t = text.trim()
  return ABILITY_WORDS.find(([re]) => re.test(t))?.[1] ?? null
}

/** Zaubertricks werden stärker (Regeln 2024): Würfelzahl ×2 ab Stufe 5, ×3 ab 11, ×4 ab 17. */
export function cantripDice(dice: string, level: number): string {
  const factor = 1 + (level >= 5 ? 1 : 0) + (level >= 11 ? 1 : 0) + (level >= 17 ? 1 : 0)
  if (factor === 1) return dice
  try {
    return formatExpr(parseDice(dice).map((t) => (t.kind === 'dice' ? { ...t, count: t.count * factor } : t)))
  } catch {
    return dice
  }
}

/** Schadensanteile aus einem Zusatztext wie „+1W6 Feuer“ oder „1W4 Gift, 1W6 Kälte“. */
export function extraParts(text: string | null | undefined): DamagePart[] {
  if (!text) return []
  return text
    .split(/,|\bund\b|\bplus\b/i)
    .map((chunk) => ({ dice: diceInText(chunk), type: parseDamageType(chunk) }))
    .filter((p): p is DamagePart => !!p.dice)
}

const withBonus = (dice: string, bonus: number) => {
  if (!bonus) return dice
  try {
    return formatExpr([...parseDice(dice), { kind: 'flat', sign: bonus < 0 ? -1 : 1, value: Math.abs(bonus) }])
  } catch {
    return dice
  }
}

/** Aktionen aus einem SC-Bogen: Waffen und vorbereitete Zauber (mit Schaden, Rettungswurf oder Heilung). */
export function actionsFromSheet(sheet: Sheet, level: number, ruleText?: (id: string) => string | null | undefined): CombatAction[] {
  const d = derive(sheet, level)
  const spellMod = sheet.spell_ability ? d.mods[sheet.spell_ability] : 0
  const weapons: CombatAction[] = d.weapons.map(({ weapon: w, toHit, damageBonus }) => ({
    id: `w:${w.id}`,
    source: 'weapon',
    name: w.name,
    kind: 'attack',
    toHit,
    saveDc: null,
    saveAbility: null,
    parts: [...(w.damage ? [{ dice: withBonus(w.damage, damageBonus), type: w.damage_type ?? null }] : []), ...extraParts(w.extra_damage)],
    halfOnSave: false,
    area: null,
    range: w.range ?? null,
    level: null,
    concentration: false,
    ruleId: w.rule_id ?? null,
    description: w.notes ?? null,
  }))
  const spells: CombatAction[] = d.spells
    .filter(({ spell: s }) => s.prepared !== false)
    .map(({ spell: s, toHit, dc }) => {
      const multi = projectilesOf(s.name, s.rule_id ? ruleText?.(s.rule_id) : null)
      // Ohne Schaden aus älteren Importen: Magisches Geschoss trifft trotzdem mit 1W4+1 Energie
      const damage = s.damage ?? (multi && /geschoss|missile/i.test(s.name) ? '1W4+1' : null)
      const damageType = s.damage_type ?? (multi && !s.damage && /geschoss|missile/i.test(s.name) ? 'force' : null)
      const kind: ActionKind = s.kind === 'utility' ? (damage ? 'auto' : 'utility') : (s.kind ?? 'auto')
      // Zaubertricks mit Strahlen werden über die Anzahl der Strahlen stärker, nicht über die Würfel
      let dice = damage ? ((s.level ?? 0) === 0 && !multi?.cantrip ? cantripDice(damage, level) : damage) : null
      // Heilzauber: Würfel + Zaubermodifikator (z. B. Wunden heilen 2W8 + Mod.)
      if (dice && kind === 'heal') dice = withBonus(dice, spellMod)
      return {
        id: `s:${s.id}`,
        source: 'spell' as const,
        name: s.name,
        kind,
        toHit,
        saveDc: dc,
        saveAbility: s.save_ability ?? null,
        parts: dice ? [{ dice, type: kind === 'heal' ? null : damageType }] : [],
        halfOnSave: !!s.half_on_save,
        area: s.area ?? null,
        range: s.range ?? null,
        level: s.level ?? 0,
        concentration: !!s.concentration,
        ruleId: s.rule_id ?? null,
        description: s.notes ?? null,
        projectiles: multi ? { count: multi.cantrip ? cantripBeams(level) : multi.count, perLevel: multi.perLevel, noun: multi.noun } : null,
        ...((text) => {
          const conditions = conditionsInText(text)
          return { conditions, sizeLimit: conditions.length ? sizeLimitIn(text) : null }
        })((s.rule_id ? ruleText?.(s.rule_id) : null) ?? s.notes),
      }
    })
  return [...weapons, ...spells]
}

export type NpcActionLike = {
  kind?: string | null
  name: string
  to_hit?: number | null
  damage?: string | null
  save_dc?: number | null
  save_ability?: string | null
  description?: string | null
}

/** Schadensanteile aus einem NPC-Schadenstext: „5 (1W6+2) Hiebschaden plus 2 (1W4) Giftschaden“. */
export function npcDamageParts(text: string | null | undefined): DamagePart[] {
  if (!text) return []
  // Bedingte Zusätze („plus 2 (1W4) Hiebschaden, wenn der Angriffswurf im Vorteil war“) nicht mitrechnen
  const chunks = text.split(/\s+(?:plus|und|and)\s+/i).filter((c, i) => i === 0 || !/\b(wenn|falls|sofern|if|when|while)\b/i.test(c))
  const parts = chunks.map((chunk) => ({ dice: diceInText(chunk), type: parseDamageType(chunk) ?? parseEnglishType(chunk) })).filter((p): p is DamagePart => !!p.dice)
  return parts
}

const EN_TYPES: DamageType[] = ['acid', 'bludgeoning', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'piercing', 'poison', 'psychic', 'radiant', 'slashing', 'thunder']
function parseEnglishType(text: string): DamageType | null {
  const t = text.toLowerCase()
  return EN_TYPES.find((x) => t.includes(x)) ?? null
}

/** Aktionen aus einem NPC-Stat-Block (Angriffe mit Angriffsbonus, Fähigkeiten mit SG, Mehrfachangriff). */
export function actionsFromNpc(actions: NpcActionLike[]): CombatAction[] {
  const single = singleNpcActions(actions)
  const multi = actions
    .map((a, i) => ({ a, i }))
    .filter(({ a }) => MULTIATTACK_NAME.test(a.name.trim()))
    .map(({ a, i }): CombatAction | null => {
      const steps = parseMultiattack(a.description ?? a.damage ?? '', single)
      if (!steps.length) return null
      return {
        id: `n:${i}`,
        source: 'npc',
        name: a.name,
        kind: 'multi',
        toHit: null,
        saveDc: null,
        saveAbility: null,
        parts: [],
        halfOnSave: false,
        area: null,
        range: null,
        level: null,
        concentration: false,
        ruleId: null,
        description: a.description ?? null,
        npcKind: a.kind ?? undefined,
        steps,
      }
    })
    .filter((a): a is CombatAction => a !== null)
  return [...multi, ...single]
}

const MULTIATTACK_NAME = /^(mehrfachangriff|multiattack)\b/i
const COUNT_WORDS: Record<string, number> = { ein: 1, einen: 1, eine: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }
const COUNT = '(ein|einen|eine|zwei|drei|vier|fünf|sechs|one|an?|two|three|four|five|six|\\d)'
const norm = (t: string) => t.toLowerCase().replace(/[^a-zäöüß0-9]/g, '')

/** Aktion eines NPC zu einem Namen aus dem Mehrfachangriff-Text („Biss“ in „Bissangriff“, „Vernichtendes-Schwert-Angriff“). */
function matchAction(fragment: string, actions: CombatAction[]): CombatAction | null {
  const f = norm(fragment.replace(/[-\s]*(angriffe?n?|attacks?)$/i, ''))
  if (!f) return null
  const names = actions.map((a) => ({ a, n: norm(a.name.replace(/\(.*?\)/g, '')) }))
  return (
    names.find((x) => x.n === f)?.a ??
    names.find((x) => x.n.startsWith(f) || f.startsWith(x.n))?.a ??
    names.find((x) => x.n.includes(f) || f.includes(x.n))?.a ??
    null
  )
}

/**
 * Folge der Angriffe aus einem Mehrfachangriff: „führt einen Bissangriff und zwei Klauenangriffe aus“,
 * „zwei Angriffe mit Kratzen oder Langbogen in beliebiger Kombination“, „setzt Umschlingen ein“,
 * „makes two Claw attacks“. Unbekanntes wird übersprungen; ohne Namen der erste Angriff.
 */
export function parseMultiattack(text: string, actions: CombatAction[]): string[] {
  const clean = text.replace(/[*_]/g, '').replace(/\s+/g, ' ')
  const main = clean.split(/(?<=\.)\s/)[0] ?? clean
  const steps: string[] = []
  const attacks = actions.filter((a) => a.kind === 'attack')
  // „N Angriffe mit A oder B (in beliebiger Kombination)“ / „N attacks, using A or B in any combination“
  const combo = new RegExp(`${COUNT}\\s+(?:Angriffe?|attacks?)\\s*(?:mit|,? using)\\s+([^.]+?)(?:\\s+in beliebiger Kombination|\\s+in any combination|$|\\.)`, 'i').exec(main)
  if (combo) {
    const first = combo[2].split(/\s+(?:oder|or)\s+|,\s*/i).map((x) => matchAction(x, actions)).find(Boolean)
    if (first) for (let i = 0; i < (COUNT_WORDS[combo[1].toLowerCase()] ?? Number(combo[1])); i++) steps.push(first.id)
  } else {
    const re = new RegExp(`${COUNT}\\s+([A-ZÄÖÜa-zäöüß][\\wäöüßÄÖÜ'-]*(?:[- ][A-ZÄÖÜ][\\wäöüßÄÖÜ'-]*)*?)[- ]?(?:angriffe?n?|Angriffe?n?|attacks?)\\b`, 'g')
    for (const m of main.matchAll(re)) {
      const n = COUNT_WORDS[m[1].toLowerCase()] ?? Number(m[1])
      const hit = matchAction(m[2], actions)
      if (hit) for (let i = 0; i < n; i++) steps.push(hit.id)
    }
    if (!steps.length) {
      const bare = new RegExp(`${COUNT}\\s+(?:Angriffe?|attacks?)\\b`, 'i').exec(main)
      if (bare && attacks[0]) for (let i = 0; i < (COUNT_WORDS[bare[1].toLowerCase()] ?? Number(bare[1])); i++) steps.push(attacks[0].id)
    }
  }
  // „und setzt X ein“ / „and uses X“: Fähigkeit mit Rettungswurf/Schaden dazu
  for (const m of main.matchAll(/(?:setzt|uses)\s+(?:entweder\s+)?([A-ZÄÖÜ][^,.]*?)(?:\s+ein\b|\s+oder\b|,|\.|$)/g)) {
    const hit = matchAction(m[1], actions)
    if (hit && hit.kind !== 'utility') steps.push(hit.id)
  }
  return steps
}

/** Zustände der Aktion und – bei Angriffen – der Rettungswurf im Treffer (seine Zustände kommen erst bei Misserfolg). */
const RIDER_START = /(\p{L}*rettungswurf|Saving Throw|following effect|folgenden Effekt)/iu

function withRider(kind: ActionKind, text: string): { conditions: string[]; rider: Rider | null; sizeLimit: SizeLimit | null } {
  const rider = kind === 'attack' ? riderOf(text) : null
  const all = conditionsInText(rider ? text.slice(0, text.search(RIDER_START)) : text)
  const conditions = all.filter((c) => !rider?.conditions.includes(c))
  // Größenbedingung nur, wenn die Aktion überhaupt einen Zustand verhängt
  return { conditions, rider, sizeLimit: conditions.length || rider?.conditions.length ? sizeLimitIn(text) : null }
}

function singleNpcActions(actions: NpcActionLike[]): CombatAction[] {
  return actions
    .map((a, i): CombatAction | null => {
      // Schaden nach dem Rettungswurf im Treffer gehört zum Rider, nicht zum Treffer
      const riderAt = a.to_hit != null && a.damage ? a.damage.search(RIDER_START) : -1
      const fromDamage = npcDamageParts(riderAt > 0 ? a.damage!.slice(0, riderAt) : a.damage)
      const parts = fromDamage.length ? fromDamage : npcDamageParts(a.description)
      const kind: ActionKind = a.to_hit != null ? 'attack' : a.save_dc != null ? 'save' : parts.length ? 'auto' : 'utility'
      const uses = usesOf(a.name, a.description)
      if (MULTIATTACK_NAME.test(a.name.trim())) return null
      if (kind === 'utility' && !uses) return null
      const text = `${a.damage ?? ''} ${a.description ?? ''}`
      return {
        id: `n:${i}`,
        source: 'npc',
        name: a.name,
        kind,
        toHit: a.to_hit ?? null,
        saveDc: a.save_dc ?? null,
        saveAbility: abilityKey(a.save_ability),
        parts,
        halfOnSave: kind === 'save' && /halb|hälfte|half/i.test(text),
        area: null,
        range: null,
        level: null,
        concentration: false,
        ruleId: null,
        description: a.description ?? null,
        npcKind: a.kind ?? undefined,
        uses,
        ...withRider(kind, `${a.damage ?? ''}. ${a.description ?? ''}`),
      }
    })
    .filter((a): a is CombatAction => a !== null)
}

// ------------------------------------------------------------------ Ziele

export type Defense = {
  /** Regel-IDs der Zustände, gegen die das Ziel immun ist */
  conditionImmunities?: string[]
  ac: number | null
  saves: Record<AbilityKey, number | null>
  resistances: DamageType[]
  immunities: DamageType[]
  vulnerabilities: DamageType[]
}

type PcLike = {
  ac?: number | null
  save_str?: number | null
  save_dex?: number | null
  save_con?: number | null
  save_int?: number | null
  save_wis?: number | null
  save_cha?: number | null
  sheet?: unknown
}

/** Verteidigungswerte eines SC (Rettungswürfe aus den Feldern, Resistenzen vom Bogen). */
export function pcDefense(pc: PcLike, acOverride?: number | null): Defense {
  const sheet = (pc.sheet ?? null) as Sheet | null
  return {
    ac: acOverride ?? pc.ac ?? null,
    saves: { str: pc.save_str ?? null, dex: pc.save_dex ?? null, con: pc.save_con ?? null, int: pc.save_int ?? null, wis: pc.save_wis ?? null, cha: pc.save_cha ?? null },
    resistances: (sheet?.resistances ?? []) as DamageType[],
    immunities: (sheet?.immunities ?? []) as DamageType[],
    vulnerabilities: (sheet?.vulnerabilities ?? []) as DamageType[],
    conditionImmunities: conditionIds(sheet?.condition_immunities ?? []),
  }
}

type NpcLike = {
  ac?: number | null
  str_score?: number | null
  dex_score?: number | null
  con_score?: number | null
  int_score?: number | null
  wis_score?: number | null
  cha_score?: number | null
  damage_resistances?: string[] | null
  damage_immunities?: string[] | null
  damage_vulnerabilities?: string[] | null
  template_details?: Record<string, unknown> | null
  key_bonuses?: string | null
}

/** Verteidigungswerte eines NPC: Rettungswürfe aus dem erweiterten Stat-Block, sonst Attributmodifikator. */
export function npcDefense(npc: NpcLike, acOverride?: number | null): Defense {
  const listed = (npc.template_details?.saves ?? {}) as Partial<Record<AbilityKey, number>>
  const saves = Object.fromEntries(
    ABILITIES.map((a) => [a.key, listed[a.key] ?? modifier((npc as Record<string, number | null | undefined>)[`${a.key}_score`])]),
  ) as Record<AbilityKey, number | null>
  return {
    ac: acOverride ?? npc.ac ?? null,
    saves,
    resistances: (npc.damage_resistances ?? []) as DamageType[],
    immunities: (npc.damage_immunities ?? []) as DamageType[],
    vulnerabilities: (npc.damage_vulnerabilities ?? []) as DamageType[],
    conditionImmunities: [
      ...new Set([
        ...conditionImmunitiesFromBonuses(npc.key_bonuses),
        ...conditionIds(String(npc.template_details?.condition_immunities ?? npc.template_details?.conditionImmunities ?? '')),
      ]),
    ],
  }
}

// ------------------------------------------------------------------ Würfe

export type RollMode = 'normal' | 'advantage' | 'disadvantage'

/** Welcher W20 zählt (bei Vorteil der höhere, bei Nachteil der niedrigere). */
export function keptD20(rolls: (number | null | undefined)[], mode: RollMode): number | null {
  const vals = rolls.filter((r): r is number => typeof r === 'number' && r >= 1 && r <= 20)
  if (!vals.length) return null
  if (mode === 'normal' || vals.length === 1) return vals[0]
  return mode === 'advantage' ? Math.max(...vals) : Math.min(...vals)
}

/** Nötiges W20-Ergebnis für einen Treffer (2–20; die natürliche 20 trifft immer, die 1 nie). */
export function attackNeeded(toHit: number, ac: number): number {
  return Math.min(20, Math.max(2, ac - toHit))
}

/** Nötiges W20-Ergebnis für einen geschafften Rettungswurf (Regeln 2024: keine Automatik bei 1/20). */
export function saveNeeded(bonus: number, dc: number): number {
  return dc - bonus
}

export type AttackResult = { d20: number; total: number; hit: boolean; crit: boolean }

export function resolveAttack(d20: number, toHit: number, ac: number | null): AttackResult {
  const total = d20 + toHit
  if (d20 === 20) return { d20, total, hit: true, crit: true }
  if (d20 === 1) return { d20, total, hit: false, crit: false }
  return { d20, total, hit: ac === null ? true : total >= ac, crit: false }
}

export type SaveResult = { d20: number; total: number; success: boolean }

export function resolveSave(d20: number, bonus: number, dc: number): SaveResult {
  const total = d20 + bonus
  return { d20, total, success: total >= dc }
}

// ------------------------------------------------------------------ Schaden

/** Würfelausdruck für den Schaden – bei einem kritischen Treffer alle Würfel doppelt. */
export function damageDice(dice: string, crit: boolean): string {
  try {
    const terms: Term[] = parseDice(dice)
    return formatExpr(crit ? critTerms(terms) : terms)
  } catch {
    return dice
  }
}

/** Nur die Würfel eines Ausdrucks („2W6+3“ → „2W6“) und der feste Bonus (3). */
export function splitDice(dice: string): { dice: string; bonus: number } {
  try {
    const terms = parseDice(dice)
    const bonus = terms.filter((t) => t.kind === 'flat').reduce((s, t) => s + t.sign * (t as { value: number }).value, 0)
    const only = terms.filter((t) => t.kind === 'dice')
    return { dice: only.length ? formatExpr(only) : '', bonus }
  } catch {
    return { dice, bonus: 0 }
  }
}

/** Eingegebene Würfelaugen: „4+6“, „4 6“, „10“ → 10; leer/ungültig → null. */
export function parseRolled(input: string | null | undefined): number | null {
  if (!input?.trim()) return null
  const nums = input.split(/[+,\s]+/).filter(Boolean)
  if (!nums.every((n) => /^\d+$/.test(n))) return null
  return nums.reduce((s, n) => s + Number(n), 0)
}

export type DamageAdjust = 'normal' | 'resistant' | 'immune' | 'vulnerable' | 'both'

/** Wie eine Schadensart ein Ziel trifft (Immunität vor Resistenz und Anfälligkeit). */
export function adjustFor(type: DamageType | null, def: Pick<Defense, 'resistances' | 'immunities' | 'vulnerabilities'>): DamageAdjust {
  if (!type) return 'normal'
  if (def.immunities.includes(type)) return 'immune'
  const res = def.resistances.includes(type)
  const vul = def.vulnerabilities.includes(type)
  if (res && vul) return 'both'
  if (res) return 'resistant'
  if (vul) return 'vulnerable'
  return 'normal'
}

/** Schaden nach Resistenz (halbiert, abgerundet), Immunität (0) oder Anfälligkeit (doppelt). */
export function applyAdjust(amount: number, adjust: DamageAdjust): number {
  if (amount <= 0) return 0
  switch (adjust) {
    case 'immune':
      return 0
    case 'resistant':
      return Math.floor(amount / 2)
    case 'vulnerable':
      return amount * 2
    case 'both': // Regeln 2024: erst Resistenz, dann Anfälligkeit
      return Math.floor(amount / 2) * 2
    default:
      return amount
  }
}

export const ADJUST_LABEL: Record<DamageAdjust, string> = {
  normal: 'normal',
  resistant: 'Resistenz (½)',
  immune: 'Immunität (0)',
  vulnerable: 'Anfälligkeit (×2)',
  both: 'Resistenz + Anfälligkeit',
}

export type PartInput = { part: DamagePart; rolled: number | null }

export type TargetOutcome = {
  status: 'hit' | 'crit' | 'miss' | 'saved' | 'failed' | 'auto' | 'heal' | 'pending'
  /** Schaden bzw. Heilung je Anteil vor und nach Resistenz */
  parts: { type: DamageType | null; raw: number; adjust: DamageAdjust; final: number }[]
  total: number
  /** Kurze Erklärung, z. B. „12 + 5 = 17 → Treffer“ */
  note: string
}

/**
 * Ergebnis für ein Ziel. `parts` sind die gewürfelten Schadenswerte (Würfelaugen ohne Bonus),
 * `adjust` erlaubt je Schadensart eine Abweichung vom Automatischen.
 */
export function resolveTarget(args: {
  action: Pick<CombatAction, 'kind' | 'toHit' | 'saveDc' | 'saveAbility' | 'halfOnSave'>
  defense: Defense
  d20: number | null
  rolls: PartInput[]
  adjust?: Partial<Record<DamageType, DamageAdjust>>
}): TargetOutcome {
  const { action, defense, d20, rolls } = args
  let status: TargetOutcome['status'] = 'auto'
  let factor = 1
  let note = ''
  if (action.kind === 'attack') {
    if (d20 === null || action.toHit === null) return { status: 'pending', parts: [], total: 0, note: '' }
    const r = resolveAttack(d20, action.toHit, defense.ac)
    status = r.crit ? 'crit' : r.hit ? 'hit' : 'miss'
    note = `${d20} ${sign(action.toHit)} = ${r.total}${defense.ac != null ? ` gegen RK ${defense.ac}` : ''} → ${r.crit ? 'kritischer Treffer' : r.hit ? 'Treffer' : d20 === 1 ? 'natürliche 1, daneben' : 'daneben'}`
    if (!r.hit) factor = 0
  } else if (action.kind === 'save') {
    const bonus = action.saveAbility ? (defense.saves[action.saveAbility] ?? 0) : 0
    if (d20 === null || action.saveDc === null) return { status: 'pending', parts: [], total: 0, note: '' }
    const r = resolveSave(d20, bonus, action.saveDc)
    status = r.success ? 'saved' : 'failed'
    note = `${d20} ${sign(bonus)} = ${r.total} gegen SG ${action.saveDc} → ${r.success ? 'geschafft' : 'misslungen'}`
    if (r.success) factor = action.halfOnSave ? 0.5 : 0
  } else if (action.kind === 'heal') {
    status = 'heal'
  }

  const parts = rolls.map(({ part, rolled }) => {
    const { bonus } = splitDice(part.dice)
    const raw = rolled === null ? 0 : Math.max(0, rolled + bonus)
    const override = part.type ? args.adjust?.[part.type] : undefined
    const adjust: DamageAdjust = action.kind === 'heal' ? 'normal' : (override ?? adjustFor(part.type, defense))
    const scaled = factor === 0.5 ? Math.floor(raw / 2) : raw * factor
    return { type: part.type, raw: scaled, adjust, final: applyAdjust(scaled, adjust) }
  })
  const total = parts.reduce((s, p) => s + p.final, 0)
  return { status, parts, total, note }
}

function sign(v: number) {
  return v >= 0 ? `+ ${v}` : `− ${Math.abs(v)}`
}

/** Lesbarer Schaden einer Aktion: „1W8+3 Hieb + 1W6 Feuer“. */
export function partsText(parts: DamagePart[]): string {
  return parts.map((p) => [p.dice, damageLabel(p.type)].filter(Boolean).join(' ')).join(' + ')
}

// ------------------------------------------------------------------ Karte: Reichweite und Deckung

/** Reichweite in Metern aus „45 Meter“, „Reichweite 24/96 m“, „Berührung“, „1,5 m“; null = unbekannt/Selbst. */
export function parseRange(text: string | null | undefined): { normal: number; long: number | null } | null {
  if (!text) return null
  if (/berührung|touch/i.test(text)) return { normal: 1.5, long: null }
  if (/^\s*(selbst|self)/i.test(text)) return null
  const nums = [...text.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => Number(m[1].replace(',', '.')))
  if (!nums.length) return null
  return { normal: nums[0], long: nums[1] ?? null }
}

export type CoverLevel = 'none' | 'half' | 'three_quarters' | 'total'
export const COVER_BONUS: Record<CoverLevel, number> = { none: 0, half: 2, three_quarters: 5, total: 0 }
export const COVER_SHORT: Record<CoverLevel, string> = { none: 'keine', half: 'halb (+2)', three_quarters: '¾ (+5)', total: 'voll' }

/** Deckung wirkt auf RK (Angriff) und Geschicklichkeitsrettungswürfe (Regeln 2024). */
export function withCover(defense: Defense, cover: CoverLevel): Defense {
  const bonus = COVER_BONUS[cover]
  if (!bonus) return defense
  return {
    ...defense,
    ac: defense.ac === null ? null : defense.ac + bonus,
    saves: { ...defense.saves, dex: defense.saves.dex === null ? null : defense.saves.dex + bonus },
  }
}

/** Farbe eines Wirkungsbereichs nach Schadensart (wie die Farbauswahl der Karte). */
export function areaColorFor(type: DamageType | null | undefined): string {
  switch (type) {
    case 'fire':
      return '#f97316'
    case 'cold':
    case 'lightning':
    case 'thunder':
      return '#38bdf8'
    case 'poison':
    case 'acid':
      return '#a3e635'
    case 'radiant':
      return '#facc15'
    default:
      return '#c084fc'
  }
}

// ------------------------------------------------------------------ Hochstufen

export type Upcast = { perLevel: string | null; note: string }

/** Abschnitt „Verwenden von Zauberplätzen höheren Grades“ einer Zauberkarte: Würfel je Grad oder Hinweis. */
export function upcastFromRule(details: string | null | undefined): Upcast | null {
  if (!details) return null
  const m = /Zauberplätzen höheren Grades\.?\**\s*([^\n]+)/i.exec(details) ?? /Using a Higher-Level Spell Slot\.?\**\s*([^\n]+)/i.exec(details)
  if (!m) return null
  const note = m[1].trim()
  const dice = /(?:Schaden|Heilung|damage|healing)[^.]*?(?:um|by)\s+(\d+[WwDd]\d+)/i.exec(note)
  return { perLevel: dice ? diceInText(dice[1]) : null, note }
}

/** Schadenswürfel beim Wirken mit höherem Platz: gleiche Würfelart wird addiert („8W6“ +2×„1W6“ → „10W6“). */
export function upcastDice(base: string, perLevel: string | null, extraLevels: number): string {
  if (!perLevel || extraLevels <= 0) return base
  try {
    const terms = parseDice(base)
    const step = parseDice(perLevel).find((t) => t.kind === 'dice')
    if (!step || step.kind !== 'dice') return base
    const same = terms.find((t) => t.kind === 'dice' && t.sides === step.sides)
    if (same && same.kind === 'dice') same.count += step.count * extraLevels
    else terms.splice(terms.findIndex((t) => t.kind === 'flat') === -1 ? terms.length : terms.findIndex((t) => t.kind === 'flat'), 0, { ...step, count: step.count * extraLevels, sign: 1 })
    return formatExpr(terms)
  } catch {
    return base
  }
}

export type SlotChoice = { kind: 'slot'; level: number } | { kind: 'pact'; level: number } | { kind: 'none' }

/** Freie Plätze für einen Zauber des Grades `level` (Paktmagie, wenn deren Grad reicht). */
export function slotOptions(sheet: Pick<Sheet, 'slots' | 'pact'>, level: number): { choice: SlotChoice; free: number; max: number }[] {
  const out: { choice: SlotChoice; free: number; max: number }[] = []
  ;(sheet.slots ?? []).forEach((s, i) => {
    const max = s.max ?? 0
    if (i + 1 >= level && max > 0) out.push({ choice: { kind: 'slot', level: i + 1 }, free: Math.max(0, max - (s.used ?? 0)), max })
  })
  const pact = sheet.pact
  if (pact && (pact.max ?? 0) > 0 && (pact.level ?? 1) >= level) out.push({ choice: { kind: 'pact', level: pact.level ?? 1 }, free: Math.max(0, (pact.max ?? 0) - (pact.used ?? 0)), max: pact.max ?? 0 })
  return out
}

/** Bogen nach dem Verbrauch eines Platzes. */
export function spendSlot<T extends Pick<Sheet, 'slots' | 'pact'>>(sheet: T, choice: SlotChoice): T {
  if (choice.kind === 'slot') {
    const slots = (sheet.slots ?? []).map((s, i) => (i + 1 === choice.level ? { ...s, used: Math.min(s.max ?? 0, (s.used ?? 0) + 1) } : s))
    return { ...sheet, slots }
  }
  if (choice.kind === 'pact' && sheet.pact) return { ...sheet, pact: { ...sheet.pact, used: Math.min(sheet.pact.max ?? 0, (sheet.pact.used ?? 0) + 1) } }
  return sheet
}

// ------------------------------------------------------------------ Mehrere Geschosse/Strahlen

/** Geschosse gleichmäßig auf Ziele verteilen (Rest auf die ersten). */
export function distribute(count: number, targetIds: number[]): Record<number, number> {
  const out: Record<number, number> = {}
  if (!targetIds.length) return out
  targetIds.forEach((id, i) => {
    out[id] = Math.floor(count / targetIds.length) + (i < count % targetIds.length ? 1 : 0)
  })
  return out
}

export type Shot = { d20: number | null; rolled: number | null; critRolled: number | null }
export type ShotOutcome = TargetOutcome & { index: number }

/**
 * Jedes Geschoss bzw. jeder Strahl ist ein eigener Treffer mit eigenem Schaden: Resistenz wirkt je
 * Treffer (abgerundet), und jeder Treffer verlangt eine eigene Konzentrationsprobe.
 */
export function resolveShots(args: {
  action: Pick<CombatAction, 'kind' | 'toHit' | 'saveDc' | 'saveAbility' | 'halfOnSave' | 'parts'>
  defense: Defense
  shots: Shot[]
  adjust?: Partial<Record<DamageType, DamageAdjust>>
}): { shots: ShotOutcome[]; total: number; hits: number[]; pending: boolean } {
  const part = args.action.parts[0]
  const shots = args.shots.map((shot, index) => {
    const first = resolveTarget({ action: args.action, defense: args.defense, d20: shot.d20, rolls: part ? [{ part, rolled: shot.rolled }] : [], adjust: args.adjust })
    const out =
      first.status === 'crit' && part
        ? resolveTarget({ action: args.action, defense: args.defense, d20: shot.d20, rolls: [{ part, rolled: (shot.rolled ?? 0) + (shot.critRolled ?? 0) }], adjust: args.adjust })
        : first
    return { ...out, index }
  })
  const pending = shots.some((s, i) => s.status === 'pending' || ((s.status === 'hit' || s.status === 'crit' || s.status === 'auto') && args.shots[i].rolled === null))
  const hits = shots.filter((s) => s.total > 0).map((s) => s.total)
  return { shots, total: hits.reduce((a, b) => a + b, 0), hits, pending }
}

export type RiderState = {
  rider: Rider
  bonus: number
  /** null: noch kein W20 */
  total: number | null
  status: 'pending' | 'saved' | 'failed'
  /** gewählte Zustände (bei Misserfolg vorausgewählt, per Klick umschaltbar) */
  selected: string[]
  /** Schaden des Riders (Misserfolg voll, Erfolg halb bzw. keiner) */
  damage: { needed: boolean; pending: boolean; parts: TargetOutcome['parts']; total: number }
}

/** Folge-Rettungswurf eines Treffers für ein Ziel – nur wenn der Angriff getroffen hat. */
export function riderState(
  rider: Rider | null | undefined,
  hit: boolean,
  d20: number | null,
  defense: Defense,
  present: string[],
  toggled: string[],
  rolls: (number | null)[] = [],
  adjust?: Partial<Record<DamageType, DamageAdjust>>,
): RiderState | null {
  if (!rider || !hit) return null
  const bonus = (rider.ability ? defense.saves[rider.ability] : null) ?? 0
  const total = d20 === null ? null : d20 + bonus
  // Regeln 2024: bei Rettungswürfen gilt keine natürliche 20/1
  const status = total === null ? 'pending' : total >= rider.dc ? 'saved' : 'failed'
  const auto = defaultConditions(rider.conditions, status === 'failed', defense.conditionImmunities ?? [], present)
  const needed = rider.parts.length > 0 && (status === 'failed' || (status === 'saved' && rider.halfOnSave))
  const factor = status === 'failed' ? 1 : status === 'saved' && rider.halfOnSave ? 0.5 : 0
  const parts = needed
    ? rider.parts.map((part, i) => {
        const rolled = rolls[i] ?? null
        const { bonus: plus } = splitDice(part.dice)
        const raw = rolled === null ? 0 : Math.max(0, rolled + plus)
        const scaled = factor === 0.5 ? Math.floor(raw / 2) : raw
        const adj: DamageAdjust = (part.type ? adjust?.[part.type] : undefined) ?? adjustFor(part.type, defense)
        return { type: part.type, raw: scaled, adjust: adj, final: applyAdjust(scaled, adj) }
      })
    : []
  return {
    rider,
    bonus,
    total,
    status,
    selected: rider.conditions.filter((c) => auto.includes(c) !== toggled.includes(c)),
    damage: { needed, pending: needed && rider.parts.some((_, i) => (rolls[i] ?? null) === null), parts, total: parts.reduce((n, p) => n + p.final, 0) },
  }
}

const num = (w: string) => (/^\d+$/.test(w) ? Number(w) : (NUMBER_WORDS[w.toLowerCase()] ?? null))

/** Springender Zauber (Kettenblitz): vom ersten Ziel auf bis zu `count` weitere Ziele im Umkreis `radius_m`. */
export type Chain = { count: number; radius_m: number; perLevel: boolean }

export function chainOf(text: string | null | undefined): Chain | null {
  if (!text) return null
  const t = text.replace(/[*_]/g, '').replace(/\s+/g, ' ')
  let m = /springen (\w+) \w+ von diesem Ziel auf bis zu (\w+) weitere Ziele.*?(?:von|innerhalb von) bis zu (\w+) Metern/i.exec(t)
  let radius: number | null = null
  let count: number | null = null
  if (m) {
    count = num(m[2]) ?? num(m[1])
    radius = num(m[3])
  } else {
    m = /(\w+) bolts? (?:then )?leaps? from that target to as many as (\w+) other targets.*?within (\d+) feet/i.exec(t)
    if (m) {
      count = num(m[2]) ?? num(m[1])
      radius = Number(m[3]) * 0.3
    }
  }
  if (!count || !radius) return null
  return { count, radius_m: radius, perLevel: /zusätzlicher Blitz|additional bolt/i.test(t) }
}

/**
 * Vorschlag für die Sprünge: Teilnehmer auf der Karte im Umkreis des ersten Ziels (Kante zu Kante),
 * zuerst die Gegenseite des Handelnden (SC ↔ NPC), dann die nächsten.
 */
export function chainTargets<T extends { id: number; kind: string; col: number | null; row: number | null; size?: string | null }>(
  primary: T,
  all: T[],
  actor: T,
  chain: { count: number; radius_m: number },
  distance: (a: T, b: T) => number,
): T[] {
  if (primary.col === null || primary.row === null) return []
  const foe = (c: T) => (actor.kind === 'pc') !== (c.kind === 'pc')
  return all
    .filter((c) => c.id !== primary.id && c.id !== actor.id && c.col !== null && c.row !== null)
    .map((c) => ({ c, d: distance(primary, c) }))
    .filter(({ d }) => d <= chain.radius_m + 0.01)
    .sort((a, b) => Number(foe(b.c)) - Number(foe(a.c)) || a.d - b.d)
    .slice(0, chain.count)
    .map(({ c }) => c)
}
