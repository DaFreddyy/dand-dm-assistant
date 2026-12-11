import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Sitzungsmodus: wo die Gruppe gerade ist – je Kampagne, bleibt nach dem Neuladen erhalten. */
type SessionPlace = {
  location: Record<number, number | null>
  setLocation: (campaignId: number, locationId: number | null) => void
}

export const useSessionPlace = create<SessionPlace>()(
  persist(
    (set) => ({
      location: {},
      setLocation: (campaignId, locationId) => set((s) => ({ location: { ...s.location, [campaignId]: locationId } })),
    }),
    { name: 'dm-assistant-session-place' },
  ),
)
