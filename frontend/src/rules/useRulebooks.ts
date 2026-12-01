import { useSyncExternalStore } from 'react'
import { loadRulebooks, resolveRuleRef, type HouseRules, type Rulebooks } from './rulebook'

// Regelwerke einmal laden; ändern sich die Hausregeln der Kampagne, wird neu aufgebaut.
let cached: Rulebooks | null = null
let houseKey = ''
const listeners = new Set<() => void>()

export function getRulebooks(): Rulebooks {
  cached ??= loadRulebooks()
  return cached
}

/** Hausregeln der aktiven Kampagne setzen (HouseRulesSync). Gleicher Stand → nichts zu tun. */
export function setHouseRules(house: HouseRules): void {
  const key = JSON.stringify(house)
  if (key === houseKey && cached) return
  houseKey = key
  cached = loadRulebooks(house)
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Regel-ID zu einem gespeicherten Verweis (stabile ID oder alter Slug wie „zustand/liegend“) */
export function resolveRef(ref: string): string | null {
  return resolveRuleRef(ref, getRulebooks())
}

export function useRulebooks(): Rulebooks {
  return useSyncExternalStore(subscribe, getRulebooks)
}
/** Suchindizes im Leerlauf vorbereiten – die erste Regelsuche antwortet dann sofort. */
export function prepareRuleSearchWhenIdle(): () => void {
  const idle = (fn: () => void) =>
    typeof window.requestIdleCallback === 'function'
      ? window.requestIdleCallback(fn, { timeout: 3000 })
      : globalThis.setTimeout(fn, 500)
  let cancelled = false
  idle(() => {
    if (cancelled) return
    getRulebooks().de.search.prepare()
    idle(() => !cancelled && getRulebooks().en.search.prepare())
  })
  return () => {
    cancelled = true
  }
}
