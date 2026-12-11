import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { TimeOfDay } from '@/lib/locationNpcs'

/** Sitzungsmodus: wo die Gruppe gerade ist – je Kampagne, bleibt nach dem Neuladen erhalten. */
type SessionPlace = {
  location: Record<number, number | null>
  setLocation: (campaignId: number, locationId: number | null) => void
  /** Tageszeit für „Hier anzutreffen“ (`all` = kein Filter) */
  time: Record<number, TimeOfDay | 'all'>
  setTime: (campaignId: number, time: TimeOfDay | 'all') => void
}

export const useSessionPlace = create<SessionPlace>()(
  persist(
    (set) => ({
      location: {},
      setLocation: (campaignId, locationId) => set((s) => ({ location: { ...s.location, [campaignId]: locationId } })),
      time: {},
      setTime: (campaignId, time) => set((s) => ({ time: { ...s.time, [campaignId]: time } })),
    }),
    { name: 'dm-assistant-session-place' },
  ),
)
