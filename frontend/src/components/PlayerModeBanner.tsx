import { useCombat, useCombatActions } from '@/api/combat'
import { useApp, usePlayerMode } from '@/stores/app'

/**
 * Kopfzeile der Spieleransicht im DM-Fenster (F9). Läuft ein Kampf, dessen Reihenfolge noch
 * nicht freigegeben ist, kann der DM sie hier direkt einblenden.
 */
export function PlayerModeBanner() {
  const playerMode = usePlayerMode()
  const cid = useApp((s) => s.campaignId)
  const { data: combat } = useCombat(cid)
  const actions = useCombatActions(cid, combat?.id ?? null)
  return (
    <div className="fixed top-2 right-2 flex gap-2 text-[11px]">
      {combat && (
        <button
          onClick={() => actions.patch.mutate({ shown_to_players: !combat.shown_to_players })}
          className="rounded bg-white/10 px-2 py-1 text-white/50 hover:text-white"
        >
          {combat.shown_to_players ? 'Initiative ausblenden' : 'Initiative zeigen'}
        </button>
      )}
      <button onClick={() => playerMode.set(false)} className="rounded bg-white/10 px-2 py-1 text-white/50 hover:text-white">
        SPIELERANSICHT · F9 zurück
      </button>
    </div>
  )
}
