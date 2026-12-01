import { create } from 'zustand'
import type { Interaction } from '@/api/memory'

export interface CaptureDefaults {
  session_id?: number | null
  npc_ids?: number[]
  pc_ids?: number[]
  location_id?: number | null
}

/** Schnellerfassung einer Begegnung (Alt+I) – von überall aus aufrufbar. */
interface CaptureState {
  open: boolean
  defaults: CaptureDefaults
  editing: Interaction | null
  openCapture: (defaults?: CaptureDefaults) => void
  openEdit: (interaction: Interaction) => void
  close: () => void
}

export const useCapture = create<CaptureState>()((set) => ({
  open: false,
  defaults: {},
  editing: null,
  openCapture: (defaults = {}) => set({ open: true, defaults, editing: null }),
  openEdit: (editing) => set({ open: true, editing, defaults: {} }),
  close: () => set({ open: false, editing: null }),
}))
