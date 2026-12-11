import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type SidebarGroup = 'table' | 'prep' | 'lookup' | 'archive'
/** auto: auf breiten Bildschirmen offen, auf schmalen (Laptop) zu – nur mit Inhalt */
export type ContextMode = 'auto' | 'open' | 'closed'

interface LayoutState {
  /** eingeklappte Gruppen der Seitenleiste */
  collapsed: SidebarGroup[]
  toggleGroup: (g: SidebarGroup) => void
  context: ContextMode
  setContext: (m: ContextMode) => void
}

/** Layout-Komfort (Seitenleiste, Kontextpanel), lokal im Browser gespeichert. */
export const useLayout = create<LayoutState>()(
  persist(
    (set, get) => ({
      collapsed: ['lookup', 'archive'],
      toggleGroup: (g) => {
        const c = get().collapsed
        set({ collapsed: c.includes(g) ? c.filter((x) => x !== g) : [...c, g] })
      },
      context: 'auto',
      setContext: (context) => set({ context }),
    }),
    { name: 'dm-assistant-layout' },
  ),
)

/** Ab dieser Fensterbreite ist das Kontextpanel im Modus „auto“ offen */
export const CONTEXT_AUTO_MIN_WIDTH = 1500
