import { create } from 'zustand'

/** Offene Konzentrationsproben nach Schaden – der Tracker zeigt sie mit „gehalten/verloren“. */
export type ConcentrationNotice = { id: number; combatantId: number; name: string; dc: number }

let nextId = 1

/** Wiederholter Rettungswurf am Ende des Zugs gegen einen Effekt („Person festhalten“). */
export type SaveNotice = { id: number; combatantId: number; name: string; effectId: string; label: string; condition: string | null; ability: string; dc: number }

export const useCombatNotices = create<{
  notices: ConcentrationNotice[]
  saves: SaveNotice[]
  add: (n: Omit<ConcentrationNotice, 'id'>) => void
  dismiss: (id: number) => void
  addSave: (n: Omit<SaveNotice, 'id'>) => void
  dismissSave: (id: number) => void
}>()((set, get) => ({
  notices: [],
  saves: [],
  add: (n) => set({ notices: [...get().notices, { ...n, id: nextId++ }] }),
  dismiss: (id) => set({ notices: get().notices.filter((x) => x.id !== id) }),
  addSave: (n) => set({ saves: [...get().saves, { ...n, id: nextId++ }] }),
  dismissSave: (id) => set({ saves: get().saves.filter((x) => x.id !== id) }),
}))
