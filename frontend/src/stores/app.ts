import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { closeTab, openTab, type Tab } from '@/lib/tabs'

interface AppState {
  campaignId: number | null
  theme: 'dark' | 'light'
  tabs: Tab[]
  contextPanelOpen: boolean
  setCampaign: (id: number | null) => void
  toggleTheme: () => void
  toggleContextPanel: () => void
  openTab: (tab: Tab) => void
  closeTab: (path: string, activePath: string) => string | null
}

/** UI-Zustand, lokal im Browser gespeichert (nur Komfort – echte Daten liegen in SQLite). */
export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      campaignId: null,
      theme: 'dark',
      tabs: [],
      contextPanelOpen: true,
      setCampaign: (campaignId) => {
        if (campaignId === get().campaignId) return
        set({ campaignId, tabs: [] })
      },
      toggleTheme: () => set({ theme: get().theme === 'dark' ? 'light' : 'dark' }),
      toggleContextPanel: () => set({ contextPanelOpen: !get().contextPanelOpen }),
      openTab: (tab) => set({ tabs: openTab(get().tabs, tab) }),
      closeTab: (path, activePath) => {
        const result = closeTab(get().tabs, path, activePath)
        set({ tabs: result.tabs })
        return result.navigateTo
      },
    }),
    { name: 'dm-assistant-ui' },
  ),
)

/** Nicht gespeichert: Spieleransicht im Hauptfenster (F9). Nach Neustart immer aus. */
export const usePlayerMode = create<{ on: boolean; toggle: () => void; set: (on: boolean) => void }>()((set, get) => ({
  on: false,
  toggle: () => set({ on: !get().on }),
  set: (on) => set({ on }),
}))
