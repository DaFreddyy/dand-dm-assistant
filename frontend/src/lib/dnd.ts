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
