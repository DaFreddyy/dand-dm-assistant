import { create } from 'zustand'

/** Offene Konzentrationsproben nach Schaden – der Tracker zeigt sie mit „gehalten/verloren“. */
export type ConcentrationNotice = { id: number; combatantId: number; name: string; dc: number }

let nextId = 1

export const useCombatNotices = create<{
  notices: ConcentrationNotice[]
  add: (n: Omit<ConcentrationNotice, 'id'>) => void
  dismiss: (id: number) => void
}>()((set, get) => ({
  notices: [],
  add: (n) => set({ notices: [...get().notices, { ...n, id: nextId++ }] }),
  dismiss: (id) => set({ notices: get().notices.filter((x) => x.id !== id) }),
}))
