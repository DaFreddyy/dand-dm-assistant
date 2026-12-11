import type { components } from '@/api/schema'
import { LayoutLayer } from '@/components/mapkit/LayoutLayer'
import { gridOf, squares } from '@/lib/battle'
import { AreaShapeView } from './BattleMap'

type PlayerBattle = components['schemas']['PlayerBattle']
type PlayerToken = components['schemas']['PlayerToken']

/**
 * Kampfkarte für die Spieler (F9 / Präsentationsfenster). Daten ausschließlich von /api/player/state:
 * nur sichtbare Figuren, keine TP-Zahlen, verdeckte Kartenteile sind im Bild bereits geschwärzt.
 */
export function PlayerBattleView({ battle }: { battle: PlayerBattle }) {
  const m = battle.map
  if (!m) {
    return (
      <div className="text-center font-serif text-4xl font-semibold text-white/80" aria-label="Kampf">
        Kampf · Runde {battle.round}
      </div>
    )
  }
  const grid = gridOf(m)
  return (
    <div
      className="relative"
      aria-label="Kampfkarte"
      style={{
        aspectRatio: `${m.width} / ${m.height}`,
        width: `min(100vw, calc(100vh * ${m.width} / ${m.height}))`,
      }}
    >
      <img src={`/api/player/map-image?v=${m.image_version}`} alt={m.name} draggable={false} className="absolute inset-0 size-full" />
      <svg viewBox={`0 0 ${m.width} ${m.height}`} className="absolute inset-0 size-full" preserveAspectRatio="none">
        {grid && (
          <>
            <defs>
              <pattern id="player-grid" width={grid.size} height={grid.size} patternUnits="userSpaceOnUse" x={grid.offsetX} y={grid.offsetY}>
                <path d={`M ${grid.size} 0 L 0 0 0 ${grid.size}`} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={Math.max(1, grid.size / 40)} />
              </pattern>
            </defs>
            {m.layout && <LayoutLayer layout={m.layout} cell={grid.size} offsetX={grid.offsetX} offsetY={grid.offsetY} />}
            <rect x={grid.offsetX} y={grid.offsetY} width={grid.cols * grid.size} height={grid.rows * grid.size} fill="url(#player-grid)" />
            {(battle.areas ?? []).map((a, i) => (
              <AreaShapeView key={i} area={a} grid={grid} layout={m.layout} />
            ))}
            {battle.tokens.map((t) => (
              <Token key={t.id} t={t} size={grid.size} x={grid.offsetX + t.col * grid.size} y={grid.offsetY + t.row * grid.size} />
            ))}
          </>
        )}
      </svg>
    </div>
  )
}

function Token({ t, size, x, y }: { t: PlayerToken; size: number; x: number; y: number }) {
  const s = squares(t.size) * size
  const cx = x + s / 2
  const cy = y + s / 2
  const ring = Math.max(2, s * 0.06)
  const r = s / 2 - ring * 1.6
  const clip = `player-token-${t.id}`
  const initials = t.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'
  const font = Math.max(10, size * 0.26)
  return (
    <g data-testid={`player-token-${t.id}`} opacity={t.defeated ? 0.45 : t.level_label ? 0.6 : 1} strokeDasharray={t.level_label ? `${ring * 1.5} ${ring}` : undefined}>
      <title>{t.level_label ? `${t.name} (${t.level_label})` : t.name}</title>
      {t.current && <circle cx={cx} cy={cy} r={s / 2} fill="none" stroke="rgb(251,191,36)" strokeWidth={ring * 1.3} />}
      <clipPath id={clip}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <circle cx={cx} cy={cy} r={r} fill="rgb(30,30,36)" />
      {t.has_portrait ? (
        <image href={`/api/player/token-image/${t.id}`} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" />
      ) : (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fill="white" fontSize={r * 0.8} fontWeight={700}>
          {initials}
        </text>
      )}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={t.is_pc ? 'rgb(56,189,248)' : 'rgb(239,68,68)'} strokeWidth={ring} />
      {t.conditions.slice(0, 4).map((id, i) => (
        <circle key={id} cx={x + s - ring * 2 - i * ring * 2.4} cy={y + ring * 2} r={ring} fill="rgb(168,85,247)" stroke="white" strokeWidth={ring * 0.3} />
      ))}
      {t.defeated && !t.is_pc && (
        <path d={`M ${cx - r * 0.6} ${cy - r * 0.6} L ${cx + r * 0.6} ${cy + r * 0.6} M ${cx + r * 0.6} ${cy - r * 0.6} L ${cx - r * 0.6} ${cy + r * 0.6}`} stroke="rgb(239,68,68)" strokeWidth={ring} />
      )}
      <text x={cx} y={y + s + font * 0.9} textAnchor="middle" fill="white" stroke="black" strokeWidth={font * 0.18} paintOrder="stroke" fontSize={font} fontWeight={600}>
        {t.name}
      </text>
      {t.level_label && (
        <text data-testid={`player-token-level-${t.id}`} x={cx} y={y - font * 0.3} textAnchor="middle" fill="rgb(186,230,253)" stroke="black" strokeWidth={font * 0.16} paintOrder="stroke" fontSize={font * 0.8} fontWeight={700} strokeDasharray="none">
          {t.level_label}
        </text>
      )}
      {t.defeated && t.is_pc && (
        <text x={cx} y={y + s + font * 1.9} textAnchor="middle" fill="rgb(252,165,165)" stroke="black" strokeWidth={font * 0.16} paintOrder="stroke" fontSize={font * 0.8} fontWeight={600}>
          bewusstlos
        </text>
      )}
      {t.badly_hurt && (
        <text x={cx} y={y + s + font * 1.9} textAnchor="middle" fill="rgb(252,165,165)" stroke="black" strokeWidth={font * 0.16} paintOrder="stroke" fontSize={font * 0.8} fontWeight={600}>
          schwer verletzt
        </text>
      )}
    </g>
  )
}
