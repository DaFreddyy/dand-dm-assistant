/**
 * Encounter-Schwierigkeit nach den Regeln 2024: XP-Budget pro Charakter je Stufe (Niedrig/Mittel/Hoch).
 * Die Werte sind Obergrenzen; die Summe der Gegner-XP wird ohne Multiplikator verglichen.
 */

/** XP-Budget pro Charakter: [niedrig, mittel, hoch] für Stufe 1–20 (Regeln 2024). */
export const XP_BUDGET: Record<number, [number, number, number]> = {
  1: [50, 75, 100],
  2: [100, 150, 200],
  3: [150, 225, 400],
  4: [250, 375, 500],
  5: [500, 750, 1100],
  6: [600, 1000, 1400],
  7: [750, 1300, 1700],
  8: [1000, 1700, 2100],
  9: [1300, 2000, 2600],
  10: [1600, 2300, 3100],
  11: [1900, 2900, 4100],
  12: [2200, 3700, 4700],
  13: [2600, 4200, 5400],
  14: [2900, 4900, 6200],
  15: [3300, 5400, 7800],
  16: [3800, 6100, 9800],
  17: [4500, 7200, 11700],
  18: [5000, 8700, 14200],
  19: [5500, 10700, 17200],
  20: [6400, 13200, 22000],
}

/** XP nach Herausforderungsgrad (HG). */
export const CR_XP: Record<string, number> = {
  '0': 10,
  '1/8': 25,
  '1/4': 50,
  '1/2': 100,
  '1': 200,
  '2': 450,
  '3': 700,
  '4': 1100,
  '5': 1800,
  '6': 2300,
  '7': 2900,
  '8': 3900,
  '9': 5000,
  '10': 5900,
  '11': 7200,
  '12': 8400,
  '13': 10000,
  '14': 11500,
  '15': 13000,
  '16': 15000,
  '17': 18000,
  '18': 20000,
  '19': 22000,
  '20': 25000,
  '21': 33000,
  '22': 41000,
  '23': 50000,
  '24': 62000,
  '25': 75000,
  '26': 90000,
  '27': 105000,
  '28': 120000,
  '29': 135000,
  '30': 155000,
}

/** „1/4“, „0,5“, „HG 2“, „2 (450 EP)“ → XP; unbekannt → null. */
export function xpForChallenge(challenge: string | null | undefined): number | null {
  if (!challenge) return null
  const raw = challenge.trim().toLowerCase().replace(/^hg\s*/, '').replace(/^cr\s*/, '')
  const explicitXp = raw.match(/\((\d[\d.]*)\s*(ep|xp)\)/)
  if (explicitXp) return Number(explicitXp[1].replace('.', ''))
  const token = raw.split(/\s/)[0].replace(',', '.')
  if (token in CR_XP) return CR_XP[token]
  const decimal: Record<string, string> = { '0.125': '1/8', '0.25': '1/4', '0.5': '1/2' }
  if (token in decimal) return CR_XP[decimal[token]]
  return null
}

export type Difficulty = 'none' | 'low' | 'moderate' | 'high' | 'over'

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  none: 'keine Gegner',
  low: 'niedrig',
  moderate: 'mittel',
  high: 'hoch',
  over: 'über „hoch“ – potenziell tödlich',
}

export interface EncounterResult {
  xp: number
  budget: [number, number, number]
  difficulty: Difficulty
  unknown: number // Gegner ohne bekannten HG
}

export function evaluateEncounter(
  enemies: { challenge?: string | null; count: number }[],
  partyLevels: number[],
): EncounterResult {
  let xp = 0
  let unknown = 0
  for (const e of enemies) {
    const value = xpForChallenge(e.challenge)
    if (value === null) unknown += e.count
    else xp += value * e.count
  }
  const budget: [number, number, number] = [0, 0, 0]
  for (const lvl of partyLevels) {
    const row = XP_BUDGET[Math.min(20, Math.max(1, lvl))]
    budget[0] += row[0]
    budget[1] += row[1]
    budget[2] += row[2]
  }
  let difficulty: Difficulty
  if (xp === 0) difficulty = 'none'
  else if (xp <= budget[0]) difficulty = 'low'
  else if (xp <= budget[1]) difficulty = 'moderate'
  else if (xp <= budget[2]) difficulty = 'high'
  else difficulty = 'over'
  return { xp, budget, difficulty, unknown }
}
