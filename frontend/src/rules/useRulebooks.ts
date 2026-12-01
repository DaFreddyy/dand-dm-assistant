import { loadRulebooks, resolveRuleRef, type Rulebooks } from './rulebook'

// Regelwerke einmal pro Sitzung laden; Hausregeln kommen in einem späteren Schritt dazu.
let cached: Rulebooks | null = null

export function getRulebooks(): Rulebooks {
  cached ??= loadRulebooks()
  return cached
}

/** Regel-ID zu einem gespeicherten Verweis (stabile ID oder alter Slug wie „zustand/liegend“) */
export function resolveRef(ref: string): string | null {
  return resolveRuleRef(ref, getRulebooks())
}

export function useRulebooks(): Rulebooks {
  return getRulebooks()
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
