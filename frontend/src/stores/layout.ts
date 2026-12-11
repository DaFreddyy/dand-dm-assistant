import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type SidebarGroup = 'table' | 'prep' | 'lookup' | 'archive'
/** Gruppen, von denen nur eine offen ist */
export const ACCORDION: SidebarGroup[] = ['prep', 'lookup', 'archive']
/** auto: auf breiten Bildschirmen offen, auf schmalen (Laptop) zu – nur mit Inhalt */
export type ContextMode = 'auto' | 'open' | 'closed'

interface LayoutState {
  /** eingeklappte Gruppen der Seitenleiste */
  collapsed: SidebarGroup[]
  toggleGroup: (g: SidebarGroup) => void
  /** Seite einer Gruppe geöffnet: diese auf, die anderen Akkordeon-Gruppen zu */
  focusGroup: (g: SidebarGroup) => void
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
        if (!c.includes(g)) return set({ collapsed: [...c, g] })
        // Vorbereitung, Nachschlagen, Archiv: immer nur eine offen, damit alles auf den Laptop passt
        const others = ACCORDION.includes(g) ? ACCORDION.filter((x) => x !== g) : []
        set({ collapsed: [...new Set([...c.filter((x) => x !== g), ...others])] })
      },
      focusGroup: (g) => {
        if (!ACCORDION.includes(g)) return
        const c = get().collapsed
        const next = [...c.filter((x) => !ACCORDION.includes(x)), ...ACCORDION.filter((x) => x !== g)]
        if (next.length !== c.length || next.some((x) => !c.includes(x))) set({ collapsed: next })
      },
      context: 'auto',
      setContext: (context) => set({ context }),
    }),
    { name: 'dm-assistant-layout' },
  ),
)

/** Ab dieser Fensterbreite ist das Kontextpanel im Modus „auto“ offen */
export const CONTEXT_AUTO_MIN_WIDTH = 1500
