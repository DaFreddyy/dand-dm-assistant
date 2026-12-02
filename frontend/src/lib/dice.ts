/**
 * Würfelausdrücke: „2W6+3“, „1d20 + 5“, „4W6kh3“ (die höchsten 3 behalten), „2W20kl1“, „W100“.
 * W und d gleichwertig, Groß-/Kleinschreibung egal. Zufall über crypto.getRandomValues.
 */

export type Rng = (sides: number) => number

/** Gleichverteilte Zahl 1…sides (Verwerfungsverfahren, kein Modulo-Bias). */
export const cryptoRng: Rng = (sides) => {
  const limit = Math.floor(0x1_0000_0000 / sides) * sides
  const buf = new Uint32Array(1)
  for (;;) {
    crypto.getRandomValues(buf)
    if (buf[0] < limit) return (buf[0] % sides) + 1
  }
}

export type DiceTerm = { kind: 'dice'; sign: 1 | -1; count: number; sides: number; keep?: { mode: 'h' | 'l'; n: number } }
export type FlatTerm = { kind: 'flat'; sign: 1 | -1; value: number }
export type Term = DiceTerm | FlatTerm

export type TermResult =
  | { kind: 'dice'; label: string; sign: 1 | -1; rolls: number[]; kept: boolean[]; value: number }
  | { kind: 'flat'; label: string; sign: 1 | -1; value: number }

export type RollResult = {
  expr: string
  total: number
  terms: TermResult[]
  /** natürliche 20 bzw. 1 beim ersten W20 (Angriff/Rettungswurf) */
  crit: boolean
  fumble: boolean
}

export type Mode = 'normal' | 'advantage' | 'disadvantage'

const MAX_DICE = 100
const MAX_SIDES = 1000
const TERM = /^([+-]?)\s*(?:(\d*)\s*[wd]\s*(\d+)(?:\s*k([hl])\s*(\d+))?|(\d+))/i

export class DiceError extends Error {}

export function parseDice(input: string): Term[] {
  let rest = input.trim()
  if (!rest) throw new DiceError('Leerer Ausdruck')
  const terms: Term[] = []
  while (rest.length) {
    const m = TERM.exec(rest)
    if (!m || (terms.length > 0 && !m[1])) throw new DiceError(`Unverständlich: „${rest}“`)
    const sign = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) {
      terms.push({ kind: 'flat', sign, value: Number(m[6]) })
    } else {
      const count = m[2] ? Number(m[2]) : 1
      const sides = Number(m[3])
      if (count < 1 || count > MAX_DICE) throw new DiceError(`Höchstens ${MAX_DICE} Würfel`)
      if (sides < 2 || sides > MAX_SIDES) throw new DiceError('Würfel mit 2 bis 1000 Seiten')
      const term: DiceTerm = { kind: 'dice', sign, count, sides }
      if (m[4]) {
        const n = Number(m[5])
        if (n < 1 || n > count) throw new DiceError('„kh/kl“ muss zwischen 1 und der Würfelzahl liegen')
        term.keep = { mode: m[4].toLowerCase() as 'h' | 'l', n }
      }
      terms.push(term)
    }
    rest = rest.slice(m[0].length).trim()
  }
  return terms
}

function label(t: Term): string {
  if (t.kind === 'flat') return String(t.value)
  return `${t.count}W${t.sides}${t.keep ? `k${t.keep.mode}${t.keep.n}` : ''}`
}

/** Normalisierte Schreibweise: „2W6+3“, „1W20-1“ */
export function formatExpr(terms: Term[]): string {
  return terms.map((t, i) => `${t.sign < 0 ? '-' : i > 0 ? '+' : ''}${label(t)}`).join('')
}

/** Vorteil/Nachteil: der erste einzelne W20 wird zu 2W20kh1 bzw. kl1. */
export function applyMode(terms: Term[], mode: Mode): Term[] {
  if (mode === 'normal') return terms
  let done = false
  return terms.map((t) => {
    if (done || t.kind !== 'dice' || t.sides !== 20 || t.count !== 1 || t.keep) return t
    done = true
    return { ...t, count: 2, keep: { mode: mode === 'advantage' ? 'h' : 'l', n: 1 } }
  })
}

/** Kritischer Treffer (Regeln 2024): alle Schadenswürfel doppelt, Boni einfach. */
export function critTerms(terms: Term[]): Term[] {
  return terms.map((t) => (t.kind === 'dice' ? { ...t, count: Math.min(MAX_DICE, t.count * 2), keep: undefined } : t))
}

export function rollTerms(terms: Term[], rng: Rng = cryptoRng): RollResult {
  let total = 0
  let crit = false
  let fumble = false
  let firstD20 = true
  const out: TermResult[] = terms.map((t) => {
    if (t.kind === 'flat') {
      total += t.sign * t.value
      return { kind: 'flat', label: label(t), sign: t.sign, value: t.value }
    }
    const rolls = Array.from({ length: t.count }, () => rng(t.sides))
    const kept = rolls.map(() => true)
    if (t.keep) {
      const order = rolls.map((v, i) => ({ v, i })).sort((a, b) => (t.keep!.mode === 'h' ? b.v - a.v : a.v - b.v))
      kept.fill(false)
      order.slice(0, t.keep.n).forEach(({ i }) => (kept[i] = true))
    }
    const value = rolls.reduce((sum, v, i) => sum + (kept[i] ? v : 0), 0)
    if (t.sides === 20 && firstD20 && (t.keep ? t.keep.n === 1 : t.count === 1)) {
      const natural = rolls.find((_, i) => kept[i])!
      crit = natural === 20
      fumble = natural === 1
      firstD20 = false
    }
    total += t.sign * value
    return { kind: 'dice', label: label(t), sign: t.sign, rolls, kept, value }
  })
  return { expr: formatExpr(terms), total, terms: out, crit, fumble }
}

export function roll(input: string, mode: Mode = 'normal', rng: Rng = cryptoRng): RollResult {
  return rollTerms(applyMode(parseDice(input), mode), rng)
}

/** „[4, 2] + 3“ – gestrichene Würfel in Klammern */
export function describe(r: RollResult): string {
  return r.terms
    .map((t, i) => {
      const sign = t.sign < 0 ? '− ' : i > 0 ? '+ ' : ''
      if (t.kind === 'flat') return `${sign}${t.value}`
      return `${sign}[${t.rolls.map((v, j) => (t.kept[j] ? String(v) : `(${v})`)).join(', ')}]`
    })
    .join(' ')
}

/** Würfelausdruck aus einem Schadenstext: „7 (1W8 + 3) Stichschaden“ → „1W8+3“, sonst null. */
export function diceInText(text: string | null | undefined): string | null {
  if (!text) return null
  const m = /(?<![a-zäöüß])(\d*\s*[wd]\s*\d+(?:\s*[+-]\s*\d+(?!\d|\s*[wd]))?)/i.exec(text)
  if (!m) return null
  try {
    return formatExpr(parseDice(m[1]))
  } catch {
    return null
  }
}
