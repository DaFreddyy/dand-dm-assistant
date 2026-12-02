/** Kampfregeln (Regeln 2024) als reine Funktionen: Konzentration, Todesrettungswürfe, Schaden. */
import type { Combatant, CombatantPatch } from '@/api/combat'
import { applyHp } from './dnd'

export const CONCENTRATION = 'srd521:rule/concentration'
export const DEATH_SAVE_RULE = 'srd521:rule/death-saving-throw'
export const REACTION_RULE = 'srd521:rule/reaction'

/** SG des Konstitutions-Rettungswurfs: 10 oder halber Schaden (abgerundet), höchstens 30. */
export function concentrationDc(damage: number): number {
  return Math.min(30, Math.max(10, Math.floor(damage / 2)))
}

export type DeathState = 'dying' | 'stable' | 'dead'

export function deathState(c: Pick<Combatant, 'death_successes' | 'death_failures'>): DeathState {
  if (c.death_failures >= 3) return 'dead'
  if (c.death_successes >= 3) return 'stable'
  return 'dying'
}

/** Todesrettungswurf auswerten: 1 = zwei Fehlschläge, 20 = 1 TP (und zurücksetzen), ab 10 Erfolg. */
export function deathSaveResult(
  c: Pick<Combatant, 'death_successes' | 'death_failures'>,
  natural: number,
): { patch: CombatantPatch; text: string } {
  if (natural === 20) return { patch: { hp_current: 1, death_successes: 0, death_failures: 0 }, text: 'Natürliche 20: wieder bei Bewusstsein mit 1 TP' }
  if (natural === 1) return { patch: { death_failures: Math.min(3, c.death_failures + 2) }, text: 'Natürliche 1: zwei Fehlschläge' }
  if (natural >= 10) return { patch: { death_successes: Math.min(3, c.death_successes + 1) }, text: 'Erfolg' }
  return { patch: { death_failures: Math.min(3, c.death_failures + 1) }, text: 'Fehlschlag' }
}

export function isDying(c: Combatant): boolean {
  const max = c.hp_max ?? 0
  return c.kind === 'pc' && max > 0 && (c.hp_current ?? max) <= 0
}

/**
 * Schaden auf einen Teilnehmer: TP (inkl. temporärer), bei einem SC auf 0 TP ein Fehlschlag
 * (kritischer Treffer: zwei), massiver Schaden (Rest ≥ TP-Maximum) = sofort tot (3 Fehlschläge),
 * und – bei Konzentration – der SG für den Rettungswurf.
 */
export function damagePatch(c: Combatant, amount: number, crit = false): { patch: CombatantPatch; concentrationDc: number | null } {
  const max = c.hp_max ?? 0
  const cur = c.hp_current ?? max
  const temp = c.hp_temp ?? 0
  const patch: CombatantPatch = { ...applyHp({ current: cur, max, temp }, amount, 'damage') }
  // Regeln 2024: übriger Schaden nach 0 TP mindestens so hoch wie das TP-Maximum → sofort tot
  const overflow = amount - Math.min(temp, amount) - Math.max(0, cur)
  if (c.kind === 'pc' && max > 0 && amount > 0 && overflow >= max) patch.death_failures = 3
  else if (amount > 0 && isDying(c)) patch.death_failures = Math.min(3, c.death_failures + (crit ? 2 : 1))
  const concentrating = (c.conditions ?? []).includes(CONCENTRATION)
  return { patch, concentrationDc: amount > 0 && concentrating ? concentrationDc(amount) : null }
}
