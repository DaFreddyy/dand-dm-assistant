/** Regelbezogene Konstanten und Helfer (5E-kompatibel, Regeln 2024, deutsche Begriffe). */

export const ABILITIES = [
  { key: 'str', short: 'STÄ', label: 'Stärke' },
  { key: 'dex', short: 'GES', label: 'Geschicklichkeit' },
  { key: 'con', short: 'KON', label: 'Konstitution' },
  { key: 'int', short: 'INT', label: 'Intelligenz' },
  { key: 'wis', short: 'WEI', label: 'Weisheit' },
  { key: 'cha', short: 'CHA', label: 'Charisma' },
] as const

export type AbilityKey = (typeof ABILITIES)[number]['key']

export const SKILLS: { key: string; label: string; ability: AbilityKey }[] = [
  { key: 'acrobatics', label: 'Akrobatik', ability: 'dex' },
  { key: 'arcana', label: 'Arkane Kunde', ability: 'int' },
  { key: 'athletics', label: 'Athletik', ability: 'str' },
  { key: 'performance', label: 'Auftreten', ability: 'cha' },
  { key: 'intimidation', label: 'Einschüchtern', ability: 'cha' },
  { key: 'sleight_of_hand', label: 'Fingerfertigkeit', ability: 'dex' },
  { key: 'history', label: 'Geschichte', ability: 'int' },
  { key: 'medicine', label: 'Heilkunde', ability: 'wis' },
  { key: 'stealth', label: 'Heimlichkeit', ability: 'dex' },
  { key: 'animal_handling', label: 'Mit Tieren umgehen', ability: 'wis' },
  { key: 'insight', label: 'Motiv erkennen', ability: 'wis' },
  { key: 'investigation', label: 'Nachforschungen', ability: 'int' },
  { key: 'nature', label: 'Naturkunde', ability: 'int' },
  { key: 'religion', label: 'Religion', ability: 'int' },
  { key: 'deception', label: 'Täuschung', ability: 'cha' },
  { key: 'survival', label: 'Überlebenskunst', ability: 'wis' },
  { key: 'persuasion', label: 'Überzeugen', ability: 'cha' },
  { key: 'perception', label: 'Wahrnehmung', ability: 'wis' },
]

export const skillLabel = (key: string) => SKILLS.find((s) => s.key === key)?.label ?? key

/** Vorschläge (frei überschreibbar) – Grundregeln 2024 */
export const CLASSES = [
  'Barbar', 'Barde', 'Druide', 'Hexenmeister', 'Kämpfer', 'Kleriker',
  'Magier', 'Mönch', 'Paladin', 'Schurke', 'Waldläufer', 'Zauberer',
]
export const SPECIES = [
  'Aasimar', 'Drachenblütiger', 'Elf', 'Gnom', 'Goliath', 'Halbling',
  'Mensch', 'Ork', 'Tiefling', 'Zwerg',
]
export const BACKGROUNDS = [
  'Adeliger', 'Akolyth', 'Bauer', 'Einsiedler', 'Fälscher', 'Führer', 'Gelehrter',
  'Handwerker', 'Händler', 'Krimineller', 'Matrose', 'Pilger', 'Schreiber',
  'Soldat', 'Straßenkind', 'Unterhaltungskünstler', 'Wache', 'Wanderer',
]

export type NpcStatus = 'alive' | 'missing' | 'dead' | 'unknown'
export const NPC_STATUS: Record<NpcStatus, { label: string; className: string }> = {
  alive: { label: 'lebendig', className: 'bg-success/15 text-success border-success/40' },
  missing: { label: 'vermisst', className: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/40' },
  dead: { label: 'tot', className: 'bg-danger/15 text-danger border-danger/40' },
  unknown: { label: 'unbekannt', className: 'bg-muted/15 text-muted border-muted/40' },
}

export type ActionKind = 'attack' | 'ability' | 'bonus' | 'reaction' | 'legendary'
export const ACTION_KINDS: Record<ActionKind, string> = {
  attack: 'Angriff',
  ability: 'Fähigkeit',
  bonus: 'Bonusaktion',
  reaction: 'Reaktion',
  legendary: 'Legendäre Aktion',
}

/** Attributsmodifikator aus dem Attributswert (10–11 → +0). */
export function modifier(score: number | null | undefined): number | null {
  if (score === null || score === undefined) return null
  return Math.floor((score - 10) / 2)
}

/** +3 / −1 / +0 – mit echtem Minuszeichen für gute Lesbarkeit. */
export function formatBonus(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–'
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`
}

/** Übungsbonus nach Stufe (Stufe 1–4: +2 … 17–20: +6). */
export function proficiencyBonus(level: number): number {
  return 2 + Math.floor((Math.min(Math.max(level, 1), 20) - 1) / 4)
}

/**
 * Schaden oder Heilung anwenden. Schaden verbraucht zuerst temporäre TP, TP fallen nicht unter 0;
 * Heilung geht höchstens bis zum Maximum (falls bekannt).
 */
export function applyHp(
  hp: { current: number; max: number | null | undefined; temp: number },
  amount: number,
  kind: 'damage' | 'heal',
): { hp_current: number; hp_temp: number } {
  if (kind === 'heal') {
    return { hp_current: hp.max ? Math.min(hp.max, hp.current + amount) : hp.current + amount, hp_temp: hp.temp }
  }
  const fromTemp = Math.min(hp.temp, amount)
  return { hp_current: Math.max(0, hp.current - (amount - fromTemp)), hp_temp: hp.temp - fromTemp }
}

/** Zustand einer Gegnergruppe zu Kampfbeginn (Prozent der TP) – passt die Härte eines Encounters an */
export const HP_CONDITIONS: { percent: number; label: string; hint: string }[] = [
  { percent: 100, label: 'Unversehrt', hint: 'volle TP' },
  { percent: 75, label: 'Angeschlagen', hint: '¾ der TP' },
  { percent: 50, label: 'Verletzt', hint: '½ der TP' },
  { percent: 25, label: 'Schwer verletzt', hint: '¼ der TP' },
  { percent: 125, label: 'Gestärkt', hint: '+25 % TP' },
  { percent: 150, label: 'Elite', hint: '+50 % TP' },
]

export function hpConditionLabel(percent: number | null | undefined): string {
  const p = percent ?? 100
  return HP_CONDITIONS.find((c) => c.percent === p)?.label ?? `${p} % TP`
}

/**
 * TP zu Kampfbeginn (wie im Backend): unter 100 % sinken die aktuellen TP („Verletzt“),
 * über 100 % steigt auch das Maximum („Elite“). Mindestens 1 TP.
 */
export function scaledHp(max: number | null | undefined, percent: number | null | undefined): { current: number; max: number } | null {
  if (max == null) return null
  const p = percent ?? 100
  if (p === 100) return { current: max, max }
  const scaled = Math.max(1, Math.floor((max * p + 50) / 100)) // kaufmännisch gerundet wie im Backend
  return p > 100 ? { current: scaled, max: scaled } : { current: scaled, max }
}

/** Ein einzelner Gegner einer Szenen-Gruppe zu Kampfbeginn (wie `SceneMemberIO`). */
export type SceneMember = { hp_percent?: number; conditions?: string[] }

/**
 * Gegner einer Gruppe einzeln: je Gegner der eigene Eintrag, sonst der Wert der Gruppe
 * (wie `_npc_combatants` im Backend). Ohne `members` sind alle gleich.
 */
export function groupMembers(count: number, hpPercent: number | null | undefined, members?: SceneMember[] | null): { hp_percent: number; conditions: string[] }[] {
  return Array.from({ length: count }, (_, i) => ({
    hp_percent: members?.[i]?.hp_percent ?? hpPercent ?? 100,
    conditions: members?.[i]?.conditions ?? [],
  }))
}

/** Kurzfassung der Einzelwerte: „Elite, 2× Verletzt (liegend)“; leer, wenn alle unversehrt und ohne Zustand. */
export function membersSummary(list: { hp_percent: number; conditions: string[] }[], title: (id: string) => string = (id) => id): string {
  const groups = new Map<string, number>()
  for (const m of list) {
    const label = [m.hp_percent !== 100 ? hpConditionLabel(m.hp_percent) : '', m.conditions.length ? `(${m.conditions.map(title).join(', ')})` : ''].filter(Boolean).join(' ')
    if (label) groups.set(label, (groups.get(label) ?? 0) + 1)
  }
  return [...groups].map(([label, n]) => (n > 1 ? `${n}× ${label}` : label)).join(', ')
}
