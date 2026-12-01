import { create } from 'zustand'

/** Eintrag im Vorschlagsmenü: Kampagnen-Eintrag (@) oder Regel (#, type „regel“) */
export interface MenuItem {
  type: string
  id: string | number
  title: string
  subtitle?: string | null
}

/** Zustand des @/#-Vorschlagsmenüs (eins für die ganze App, gerendert von <MentionMenu/>). */
interface MentionMenuState {
  open: boolean
  items: MenuItem[]
  index: number
  rect: DOMRect | null
  query: string
  /** „@“ oder „#“ – bestimmt den Hinweistext bei leerer Liste */
  char: string
  select: ((item: MenuItem) => void) | null
  show: (p: { items: MenuItem[]; rect: DOMRect | null; query: string; char?: string; select: (item: MenuItem) => void }) => void
  hide: () => void
  move: (delta: number) => void
  choose: () => boolean
}

export const useMentionMenu = create<MentionMenuState>()((set, get) => ({
  open: false,
  items: [],
  index: 0,
  rect: null,
  query: '',
  char: '@',
  select: null,
  show: ({ items, rect, query, char = '@', select }) =>
    set((s) => ({ open: true, items, rect, query, char, select, index: s.query === query ? s.index : 0 })),
  hide: () => set({ open: false, items: [], select: null, query: '' }),
  move: (delta) => {
    const { items, index } = get()
    if (!items.length) return
    set({ index: (index + delta + items.length) % items.length })
  },
  choose: () => {
    const { items, index, select } = get()
    const item = items[index]
    if (!item || !select) return false
    select(item)
    return true
  },
}))
