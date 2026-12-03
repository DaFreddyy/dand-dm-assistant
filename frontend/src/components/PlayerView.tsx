import { usePlayerInitiative } from '@/api/combat'
import { mediaUrl } from '@/api/client'
import { usePlayerState } from '@/api/world'
import { PlayerBattleView } from '@/components/battle/PlayerBattleView'
import { PlayerContent } from '@/components/PlayerContent'
import { LayoutLayer } from '@/components/mapkit/LayoutLayer'
import { cn } from '@/lib/utils'
import { otherLang } from '@/rules/rulebook'
import { useRulebooks } from '@/rules/useRulebooks'
import { useRules } from '@/stores/rules'

/**
 * Was die Spieler sehen. Bekommt ausschließlich Daten von /api/player/* –
 * verdeckte Kartenteile sind dort bereits serverseitig geschwärzt.
 */
export function PlayerView({ banner }: { banner?: React.ReactNode }) {
  const { data: state } = usePlayerState(1000)
  const { data: initiative } = usePlayerInitiative(1000)
  const m = state?.mode === 'map' ? state.map : null
  const battle = state?.mode === 'battle' ? state.battle : null
  // Porträt, Vorlesetext, Handout oder Quests (alles außer Karte, Kampfkarte und Schwarzbild)
  const other = state && !['map', 'battle', 'blank'].includes(state.mode) ? state : null

  return (
    <div className="player-stage fixed inset-0 z-[100] grid place-items-center overflow-hidden select-none">
      {m && (
        <div
          className="relative"
          style={{
            aspectRatio: `${m.width} / ${m.height}`,
            width: `min(100vw, calc(100vh * ${m.width} / ${m.height}))`,
          }}
        >
          <img
            src={`/api/player/map-image?v=${m.image_version}`}
            alt={m.name}
            draggable={false}
            className="absolute inset-0 size-full"
          />
          {m.layout && m.grid_size_px && (
            <svg viewBox={`0 0 ${m.width} ${m.height}`} className="absolute inset-0 size-full" preserveAspectRatio="none" aria-hidden>
              <LayoutLayer layout={m.layout} cell={m.grid_size_px} offsetX={m.grid_offset_x ?? 0} offsetY={m.grid_offset_y ?? 0} />
            </svg>
          )}
          {m.show_grid && m.grid_size_px && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,.3) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,.3) 1px, transparent 1px)',
                backgroundSize: `${(m.grid_size_px / m.width) * 100}% ${(m.grid_size_px / m.height) * 100}%`,
                backgroundPosition: `${((m.grid_offset_x ?? 0) / m.width) * 100}% ${((m.grid_offset_y ?? 0) / m.height) * 100}%`,
              }}
            />
          )}
          {m.pins.map((p, i) => (
            <div key={i} className="absolute" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>
              <div
                className="-translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
                style={{ width: 18, height: 18, background: p.color || '#d0453b' }}
              />
              {p.label && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 text-sm font-semibold whitespace-nowrap [text-shadow:0_1px_3px_#000,0_0_2px_#000]">
                  {p.label}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {battle && <PlayerBattleView battle={battle} />}
      {other && <PlayerContent state={other} />}
      {initiative && <InitiativeBoard initiative={initiative} fullscreen={!m && !other && !battle} />}
      {banner}
    </div>
  )
}

/**
 * Initiative-Reihenfolge für die Spieler. Die Daten kommen gefiltert von /api/player/initiative:
 * keine TP, keine verdeckten Teilnehmer, unbekannte NPCs ohne Namen.
 */
function InitiativeBoard({
  initiative,
  fullscreen,
}: {
  initiative: NonNullable<ReturnType<typeof usePlayerInitiative>['data']>
  fullscreen: boolean
}) {
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)
  const title = (id: string) => books[lang].rules.get(id)?.titel ?? books[otherLang(lang)].rules.get(id)?.titel ?? ''
  return (
    <aside
      aria-label="Initiative"
      className={cn(
        'player-board absolute flex flex-col gap-1.5 rounded-xl p-3 backdrop-blur',
        fullscreen ? 'inset-x-0 top-1/2 mx-auto w-[min(36rem,90vw)] -translate-y-1/2 text-xl' : 'top-3 right-3 w-72 text-base',
      )}
    >
      <div className="px-1 font-display text-sm font-semibold tracking-widest text-amber-200/80 uppercase">Runde {initiative.round}</div>
      {initiative.combatants.map((c) => (
        <div
          key={c.id}
          className={cn(
            'flex items-center gap-2 rounded-lg px-2 py-1.5',
            c.current ? 'bg-white/20 ring-2 ring-amber-400' : 'bg-white/5',
            c.defeated && 'opacity-40',
          )}
        >
          {c.portrait_media_id ? (
            <img src={mediaUrl(c.portrait_media_id)} alt="" className="size-8 rounded-full object-cover" />
          ) : (
            <div className={cn('size-8 rounded-full', c.is_pc ? 'bg-sky-700' : 'bg-red-900')} />
          )}
          <div className="min-w-0 flex-1">
            <div className={cn('truncate font-semibold', c.defeated && !c.is_pc && 'line-through')}>{c.name}</div>
            {c.defeated && c.is_pc && <div className="text-xs text-red-300">bewusstlos</div>}
            {c.conditions.length > 0 && (
              <div className="truncate text-xs text-amber-200">{c.conditions.map(title).filter(Boolean).join(' · ')}</div>
            )}
          </div>
          {c.current && <span className="text-xs font-semibold text-amber-300">am Zug</span>}
        </div>
      ))}
    </aside>
  )
}

/** Eigenständige Seite für das zweite Fenster (Beamer, TV, zweiter Monitor). */
export function PresentationPage() {
  return (
    <div onDoubleClick={() => void document.documentElement.requestFullscreen?.().catch(() => {})} title="Doppelklick: Vollbild">
      <PlayerView />
    </div>
  )
}
