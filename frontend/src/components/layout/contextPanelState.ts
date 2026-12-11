import { useLocation } from 'react-router'
import { type SearchHit, useBacklinks, useRuleRefs } from '@/api/memory'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useApp } from '@/stores/app'
import { CONTEXT_AUTO_MIN_WIDTH, useLayout } from '@/stores/layout'

const ROUTES: [RegExp, SearchHit['type']][] = [
  [/^\/spieler\/(\d+)/, 'pc'],
  [/^\/npcs\/(\d+)/, 'npc'],
  [/^\/fraktionen\/(\d+)/, 'faction'],
  [/^\/sitzungen\/(\d+)/, 'session'],
  [/^\/orte\/(\d+)/, 'location'],
  [/^\/karten\/(\d+)/, 'map'],
  [/^\/abenteuer\/(\d+)/, 'adventure'],
  [/^\/szenen\/(\d+)/, 'scene'],
  [/^\/quests\/(\d+)/, 'quest'],
  [/^\/handouts\/(\d+)/, 'handout'],
  [/^\/vorlagen\/(\d+)/, 'stat_template'],
  [/^\/tabellen\/(\d+)/, 'random_table'],
]

export function currentEntity(pathname: string): { type: SearchHit['type']; id: number } | null {
  for (const [re, type] of ROUTES) {
    const m = pathname.match(re)
    if (m) return { type, id: Number(m[1]) }
  }
  return null
}

/**
 * Wann das Kontextpanel zu sehen ist: nur bei einem geöffneten Eintrag (nicht am Spieltisch, auf
 * der Kampfkarte oder in der Kartenansicht). „auto“: offen ab {@link CONTEXT_AUTO_MIN_WIDTH} px
 * Fensterbreite, auf dem Laptop zu – dann zeigt der Knopf in der Tab-Leiste, wie viel drinsteht.
 */
export function useContextPanel() {
  const { pathname } = useLocation()
  const cid = useApp((s) => s.campaignId)
  const { context, setContext } = useLayout()
  const wide = useMediaQuery(`(min-width: ${CONTEXT_AUTO_MIN_WIDTH}px)`)
  const fullWidth = pathname === '/spieltisch' || pathname === '/kampf' || /^\/karten\/\d+/.test(pathname)
  const entity = fullWidth ? null : currentEntity(pathname)
  const { data: links = [] } = useBacklinks(cid, entity)
  const { data: rules = [] } = useRuleRefs(cid, entity)
  const visible = !!entity && (context === 'open' || (context === 'auto' && wide))
  return {
    entity,
    visible,
    count: links.length + rules.length,
    toggle: () => setContext(visible ? 'closed' : 'open'),
  }
}
