import { create } from 'zustand'

/**
 * Laufende Aktion im Kampf: wer handelt, welche Aktion, welche Ziele.
 * Tracker (rechts) und Kampfkarte teilen sich diesen Zustand – Ziele lassen sich an beiden Stellen
 * an- und abwählen.
 */
export type ActionDraft = {
  combatId: number
  actorId: number
  actionId: string | null
  targetIds: number[]
}

type State = {
  draft: ActionDraft | null
  open: (combatId: number, actorId: number) => void
  close: () => void
  setAction: (actionId: string | null) => void
  toggleTarget: (id: number) => void
  setTargets: (ids: number[]) => void
}

export const useActionDraft = create<State>()((set, get) => ({
  draft: null,
  open: (combatId, actorId) => set({ draft: { combatId, actorId, actionId: null, targetIds: [] } }),
  close: () => set({ draft: null }),
  setAction: (actionId) => {
    const d = get().draft
    if (d) set({ draft: { ...d, actionId } })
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
