import { useCombat, useCombatActions } from '@/api/combat'
import { isPresented, type PresentIn, usePlayerState, usePresent, usePresentationTarget } from '@/api/world'
import { useApp, usePlayerMode } from '@/stores/app'

const MODE_LABEL: Record<string, string> = {
  map: 'Karte',
  portrait: 'Porträt',
  read_aloud: 'Vorlesetext',
  handout: 'Handout',
  quests: 'Quests',
}

const chip = 'rounded bg-white/10 px-2 py-1 text-white/50 hover:text-white'

/**
 * Kopfzeile der Spieleransicht im DM-Fenster (F9). Hier lassen sich Initiative und Quests direkt
 * ein- und ausblenden, und alles Gesendete (Karte, Porträt, Vorlesetext …) mit einem Klick ausblenden.
 */
export function PlayerModeBanner() {
  const playerMode = usePlayerMode()
  const cid = useApp((s) => s.campaignId)
  const { data: combat } = useCombat(cid)
  const actions = useCombatActions(cid, combat?.id ?? null)
  const { data: state } = usePlayerState(1000)
  const { data: target } = usePresentationTarget(1000)
  const present = usePresent()
  const questsBody: PresentIn | null = cid ? { mode: 'quests', campaign_id: cid } : null
  const questsShown = questsBody ? isPresented(target, questsBody) : false
  const shownMode = state && state.mode !== 'blank' ? state.mode : null

  return (
    <div className="fixed top-2 right-2 flex gap-2 text-[11px]">
      {combat && (
        <button onClick={() => actions.patch.mutate({ shown_to_players: !combat.shown_to_players })} className={chip}>
          {combat.shown_to_players ? 'Initiative ausblenden' : 'Initiative zeigen'}
        </button>
      )}
      {questsBody && (
        <button onClick={() => present.mutate(questsShown ? { mode: 'blank' } : questsBody)} className={chip}>
          {questsShown ? 'Quests ausblenden' : 'Quests zeigen'}
        </button>
      )}
      {shownMode && !questsShown && (
        <button onClick={() => present.mutate({ mode: 'blank' })} className={chip} title="Schwarzbild (Alt+B)">
          {MODE_LABEL[shownMode] ?? 'Inhalt'} ausblenden
        </button>
      )}
      <button onClick={() => playerMode.set(false)} className={chip}>
        SPIELERANSICHT · F9 zurück
      </button>
    </div>
  )
}
