/**
 * Dauer von Zuständen aus Zauber- und Fähigkeitstexten (Regeln 2024) und Ablauf im Kampf.
 *
 * Der Server lässt Effekte beim Zugwechsel ablaufen („bis zum Ende/Beginn des Zugs von X in Runde N“)
 * und beendet Konzentrationseffekte, wenn der Zaubernde die Konzentration verliert. Hier entsteht
 * aus dem Text die passende Angabe.
 */
import type { AbilityKey } from './dnd'

export type DurationSpec =
  | { kind: 'end_source_next' } // „bis zum Ende deines nächsten Zugs“
  | { kind: 'start_source_next' } // „bis zum Beginn deines nächsten Zugs“
  | { kind: 'end_target_next' } // „bis zum Ende seines nächsten Zugs“
  | { kind: 'rounds'; rounds: number } // „1 Minute“ = 10 Runden (bis zum Beginn des Zugs des Verursachers)
  | { kind: 'open' } // ohne feste Dauer (endet nur durch Rettungswurf oder Konzentration)

const MINUTES = /(\d+|eine?|one|zehn|ten)\s*(Minuten?|minutes?)/i
const ROUNDS = /(\d+|eine?|one)\s*(Runden?|rounds?)/i
const NUM: Record<string, number> = { ein: 1, eine: 1, one: 1, zehn: 10, ten: 10 }
const num = (s: string) => NUM[s.toLowerCase()] ?? Number(s)

/** Wirkungsdauer einer Zauberkarte („Konzentration, bis zu 1 Minute“, „1 Runde“) in Runden; null = länger/unbekannt. */
export function spellRounds(duration: string | null | undefined): number | null {
  if (!duration) return null
  const r = ROUNDS.exec(duration)
  if (r) return num(r[1])
  const m = MINUTES.exec(duration)
  if (m) return num(m[1]) * 10
  return null
}

/**
 * Dauer eines Zustands aus dem Text: zuerst ausdrückliche Zugangaben, dann „für die Wirkungsdauer“
 * (→ Wirkungsdauer des Zaubers), dann „eine Minute lang“. Ohne Angabe: offen.
 */
export function durationOf(text: string | null | undefined, spellDuration?: string | null): DurationSpec {
  const t = (text ?? '').replace(/[*_]/g, '')
  if (/bis zum Ende (deines|ihres|des) nächsten Zug|until the end of your next turn/i.test(t)) return { kind: 'end_source_next' }
  if (/bis zum Beginn (deines|ihres) nächsten Zug|until the start of your next turn/i.test(t)) return { kind: 'start_source_next' }
  if (/bis zum Ende (seines|ihres) nächsten Zug|until the end of its next turn|until the end of the target's next turn/i.test(t)) return { kind: 'end_target_next' }
  if (/für die Wirkungsdauer|bis der Zauber endet|for the duration|until the spell ends/i.test(t)) {
    const rounds = spellRounds(spellDuration)
    if (rounds) return { kind: 'rounds', rounds }
  }
  const m = new RegExp(`${MINUTES.source}\\s*(lang|long)`, 'i').exec(t) ?? new RegExp(`for\\s+${MINUTES.source}`, 'i').exec(t)
  if (m) return { kind: 'rounds', rounds: num(m[1]) * 10 }
  const rounds = spellRounds(spellDuration)
  if (rounds) return { kind: 'rounds', rounds }
  return { kind: 'open' }
}

/** „Das Ziel wiederholt den Rettungswurf am Ende jedes seiner Züge“ */
export function repeatsSave(text: string | null | undefined): boolean {
  return /wiederholt (?:den|diesen) Rettungswurf am Ende jedes seiner Züge|repeats the save at the end of each of its turns|at the end of each of its turns, the target repeats the save/i.test(text ?? '')
}

export type EffectUntil = { who: number; at: 'start' | 'end'; round: number }

/**
 * Ablaufzeitpunkt im Kampf. `order` = IDs in Zugreihenfolge, `current`/`round` = jetzt.
 * „Nächster Zug“ des Verursachers ist sein Zug in der nächsten Runde (er handelt ja gerade);
 * der nächste Zug des Ziels kommt noch in dieser Runde, wenn es nach dem aktuellen dran ist.
 */
export function untilFor(spec: DurationSpec, ctx: { order: number[]; current: number | null; round: number; source: number; target: number }): EffectUntil | null {
  const pos = (id: number) => ctx.order.indexOf(id)
  const cur = ctx.current === null ? -1 : pos(ctx.current)
  /** Runde des nächsten Zugs von `id` (wer gerade dran ist, ist erst in der nächsten Runde wieder dran) */
  const nextTurn = (id: number) => (id !== ctx.current && pos(id) > cur ? ctx.round : ctx.round + 1)
  switch (spec.kind) {
    case 'end_source_next':
      return { who: ctx.source, at: 'end', round: nextTurn(ctx.source) }
    case 'start_source_next':
      return { who: ctx.source, at: 'start', round: nextTurn(ctx.source) }
    case 'end_target_next':
      return { who: ctx.target, at: 'end', round: nextTurn(ctx.target) }
    case 'rounds':
      // N Runden ab jetzt: zu Beginn des Zugs des Verursachers N Runden später
      return { who: ctx.source, at: 'start', round: nextTurn(ctx.source) + spec.rounds - 1 }
    default:
      return null
  }
}

export type Effect = {
  id: string
  label: string
  condition?: string | null
  source_id?: number | null
  until?: EffectUntil | null
  save?: { ability: AbilityKey; dc: number } | null
  concentration_of?: number | null
}

/** Kurztext für die Anzeige im Tracker: „bis Ende Thalias Zug (R2)“ */
export function untilText(u: EffectUntil | null | undefined, name: (id: number) => string): string {
  if (!u) return ''
  return `bis ${u.at === 'end' ? 'Ende' : 'Beginn'} Zug ${name(u.who)} (R${u.round})`
}

export const newEffectId = () => Math.random().toString(36).slice(2, 10)

/**
 * Effekte für neu gesetzte Zustände eines Ziels: Dauer aus dem Text, wiederholter Rettungswurf,
 * Bindung an die Konzentration des Handelnden. Ohne Dauer, Rettungswurf und Konzentration gibt es
 * keinen Effekt – dann bleibt der Zustand, bis der DM ihn entfernt.
 */
export function effectsFor(args: {
  label: string
  conditions: string[]
  text: string
  spellDuration?: string | null
  save?: { ability: AbilityKey | null; dc: number | null } | null
  concentration: boolean
  source: number
  target: number
  order: number[]
  current: number | null
  round: number
}): Effect[] {
  const spec = durationOf(args.text, args.spellDuration)
  const until = untilFor(spec, { order: args.order, current: args.current, round: args.round, source: args.source, target: args.target })
  const save = repeatsSave(args.text) && args.save?.ability && args.save.dc ? { ability: args.save.ability, dc: args.save.dc } : null
  if (!until && !save && !args.concentration) return []
  return args.conditions.map((condition) => ({
    id: newEffectId(),
    label: args.label,
    condition,
    source_id: args.source,
    until,
    save,
    concentration_of: args.concentration ? args.source : null,
  }))
}
