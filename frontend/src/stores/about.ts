import { create } from 'zustand'

/** Dialog „Über & Updates“ – auch aus dem Update-Hinweis (Toast) heraus zu öffnen. */
export const useAbout = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}))
