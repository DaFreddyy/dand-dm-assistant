import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Lang } from '@/rules/types'

interface RulesState {
  /** Sprache des Regelwerks (DE/EN), unabhängig von der Oberfläche */
  lang: Lang
  /** andere Sprachfassung auf der Karte einblenden (Alt+L) */
  showOther: boolean
  overlayOpen: boolean
  /** in der Schnellsuche geöffnete Regel */
  overlayRuleId: string | null
  /** am Spieltisch angeheftete Regeln (zusätzlich zu den #-Verweisen der aktiven Szene) */
  pins: string[]
  /** geöffnete Hausregel im Editor (DB-ID) */
  editing: number | null
  editHouseRule: (id: number | null) => void
  togglePin: (id: string) => void
  clearPins: () => void
  setLang: (lang: Lang) => void
  toggleLang: () => void
  toggleOther: () => void
  /** Schnellsuche öffnen – optional direkt mit einer Regel */
  openRule: (id?: string | null) => void
  closeOverlay: () => void
}

export const MAX_PINS = 8

export const useRules = create<RulesState>()(
  persist(
    (set, get) => ({
      lang: 'de',
      showOther: false,
      overlayOpen: false,
      overlayRuleId: null,
      pins: [],
      editing: null,
      editHouseRule: (editing) => set({ editing }),
      togglePin: (id) => {
        const pins = get().pins
        set({ pins: pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id].slice(-MAX_PINS) })
      },
      clearPins: () => set({ pins: [] }),
      setLang: (lang) => set({ lang }),
      toggleLang: () => set({ lang: get().lang === 'de' ? 'en' : 'de' }),
      toggleOther: () => set({ showOther: !get().showOther }),
      openRule: (id = null) => set({ overlayOpen: true, overlayRuleId: id }),
      closeOverlay: () => set({ overlayOpen: false }),
    }),
    { name: 'dm-assistant-rules', partialize: (s) => ({ lang: s.lang, showOther: s.showOther, pins: s.pins }) },
  ),
)
