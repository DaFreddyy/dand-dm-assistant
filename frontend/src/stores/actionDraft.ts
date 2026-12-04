import { create } from 'zustand'

/**
 * Laufende Aktion im Kampf: wer handelt, welche Aktion, welche Ziele.
 * Tracker (rechts) und Kampfkarte teilen sich diesen Zustand – Ziele lassen sich an beiden Stellen
 * an- und abwählen.
 */
/** Wirkungsbereich der gewählten Aktion, damit die Karte ihn vorbelegen kann */
export type ActionAreaPreset = { shape: string; size_m: number; label: string; color: string | null }

export type ActionDraft = {
  combatId: number
  actorId: number
  actionId: string | null
  targetIds: number[]
  area: ActionAreaPreset | null
}

type State = {
  draft: ActionDraft | null
  open: (combatId: number, actorId: number) => void
  close: () => void
  setAction: (actionId: string | null, area?: ActionAreaPreset | null) => void
  toggleTarget: (id: number) => void
  setTargets: (ids: number[]) => void
}

export const useActionDraft = create<State>()((set, get) => ({
  draft: null,
  open: (combatId, actorId) => set({ draft: { combatId, actorId, actionId: null, targetIds: [], area: null } }),
  close: () => set({ draft: null }),
  setAction: (actionId, area = null) => {
    const d = get().draft
    if (d) set({ draft: { ...d, actionId, area } })
  },
  toggleTarget: (id) => {
    const d = get().draft
    if (!d) return
    const has = d.targetIds.includes(id)
    set({ draft: { ...d, targetIds: has ? d.targetIds.filter((x) => x !== id) : [...d.targetIds, id] } })
  },
  setTargets: (ids) => {
    const d = get().draft
    if (d) set({ draft: { ...d, targetIds: [...new Set(ids)] } })
  },
}))
