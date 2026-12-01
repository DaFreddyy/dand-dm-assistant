import { create } from 'zustand'
import type { SearchHit } from '@/api/memory'

/** Zustand des @-Vorschlagsmenüs (eins für die ganze App, gerendert von <MentionMenu/>). */
interface MentionMenuState {
  open: boolean
  items: SearchHit[]
  index: number
  rect: DOMRect | null
  query: string
  select: ((item: SearchHit) => void) | null
  show: (p: { items: SearchHit[]; rect: DOMRect | null; query: string; select: (item: SearchHit) => void }) => void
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
  select: null,
  show: ({ items, rect, query, select }) =>
    set((s) => ({ open: true, items, rect, query, select, index: s.query === query ? s.index : 0 })),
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
