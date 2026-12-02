import { create } from 'zustand'
import { type Mode, type RollResult, critTerms, describe, parseDice, roll, rollTerms } from '@/lib/dice'

export type RollEntry = {
  id: number
  at: number
  label: string | null
  expr: string
  total: number
  detail: string
  crit: boolean
  fumble: boolean
  mode: Mode
  /** Schaden – lässt sich auf eine Figur anwenden */
  damage: boolean
}

/** Ziel für „Schaden anwenden“ (die Kampfkarte meldet die Teilnehmer hier an). */
export type DamageTarget = { id: number; name: string }

const STORAGE_KEY = 'dm-dice-history'
const MAX_HISTORY = 30

function load(): RollEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const data = raw ? (JSON.parse(raw) as RollEntry[]) : []
    return Array.isArray(data) ? data.slice(0, MAX_HISTORY) : []
  } catch {
    return []
  }
}

function save(history: RollEntry[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history))
  } catch {
    // privater Modus o. Ä. – Verlauf bleibt dann nur im Speicher
  }
}

let nextId = Date.now()

function entry(result: RollResult, label: string | null, mode: Mode, damage: boolean): RollEntry {
  return {
    id: nextId++,
    at: Date.now(),
    label,
    expr: result.expr,
    total: result.total,
    detail: describe(result),
    crit: result.crit,
    fumble: result.fumble,
    mode,
    damage,
  }
}

interface DiceState {
  open: boolean
  mode: Mode
  history: RollEntry[]
  targets: DamageTarget[]
  applyDamage: ((targetId: number, amount: number) => void) | null
  setOpen: (open: boolean) => void
  toggle: () => void
  setMode: (mode: Mode) => void
  /** Freier Wurf; wirft DiceError bei Unsinn */
  roll: (expr: string, label?: string | null, opts?: { mode?: Mode; damage?: boolean }) => RollEntry
  /** Angriff mit Bonus: W20 (+ Vorteil/Nachteil aus dem Feld), danach optional Schaden (Krit doppelt) */
  attack: (toHit: number, damage: string | null, label: string) => RollEntry[]
  clear: () => void
  setTargets: (targets: DamageTarget[], apply: ((targetId: number, amount: number) => void) | null) => void
}

export const useDice = create<DiceState>()((set, get) => {
  function push(...entries: RollEntry[]) {
    const history = [...entries.reverse(), ...get().history].slice(0, MAX_HISTORY)
    set({ history })
    save(history)
  }
  return {
    open: false,
    mode: 'normal',
    history: load(),
    targets: [],
    applyDamage: null,
    setOpen: (open) => set({ open }),
    toggle: () => set({ open: !get().open }),
    setMode: (mode) => set({ mode }),
    roll: (expr, label = null, opts = {}) => {
      const mode = opts.mode ?? get().mode
      const e = entry(roll(expr, mode), label, mode, opts.damage ?? false)
      push(e)
      return e
    },
    attack: (toHit, damage, label) => {
      const mode = get().mode
      const hit = entry(roll(`1W20${toHit >= 0 ? '+' : ''}${toHit}`, mode), `${label} – Angriff`, mode, false)
      const out = [hit]
      if (damage && !hit.fumble) {
        try {
          const terms = parseDice(damage)
          const dmg = rollTerms(hit.crit ? critTerms(terms) : terms)
          out.push(entry(dmg, `${label} – Schaden${hit.crit ? ' (kritisch)' : ''}`, 'normal', true))
        } catch {
          // kein Würfelausdruck im Schaden – nur der Angriff
        }
      }
      push(...out)
      return out
    },
    clear: () => {
      set({ history: [] })
      save([])
    },
    setTargets: (targets, applyDamage) => set({ targets, applyDamage }),
  }
})
