import { useNavigate } from 'react-router'
import { SCENE_TYPE, type Scene } from '@/api/adventures'
import { layoutFlow } from '@/lib/flow'

const BOX_W = 180
const BOX_H = 54
const GAP_X = 70
const GAP_Y = 22

/** Ablauf der Szenen mit „Was-wäre-wenn“-Verzweigungen als Diagramm (Spalten nach Tiefe). */
export function SceneFlow({ scenes }: { scenes: Scene[] }) {
  const navigate = useNavigate()
  if (scenes.length === 0) return null
  const { positions, columns } = layoutFlow(
    scenes.map((s) => ({ id: s.id, targets: (s.branches ?? []).map((b) => b.to_scene_id).filter((t): t is number => t != null) })),
  )
  const maxRows = Math.max(...columns.map((c) => c.length))
  const width = columns.length * (BOX_W + GAP_X) - GAP_X + 20
  const height = maxRows * (BOX_H + GAP_Y) - GAP_Y + 20
  const xy = (id: number) => {
    const p = positions.get(id)!
    return { x: 10 + p.col * (BOX_W + GAP_X), y: 10 + p.row * (BOX_H + GAP_Y) }
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-panel p-2">
      <svg width={width} height={height} role="img" aria-label="Szenenablauf">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--muted)" />
          </marker>
        </defs>
        {scenes.flatMap((s) =>
          (s.branches ?? []).map((b, i) => {
            if (b.to_scene_id == null || !positions.has(b.to_scene_id)) return null
            const a = xy(s.id)
            const t = xy(b.to_scene_id)
            const x1 = a.x + BOX_W
            const y1 = a.y + BOX_H / 2
            const x2 = t.x
            const y2 = t.y + BOX_H / 2
            const back = x2 <= x1
            const d = back
              ? `M ${a.x + BOX_W / 2} ${a.y + BOX_H} C ${a.x + BOX_W / 2} ${a.y + BOX_H + 40}, ${t.x + BOX_W / 2} ${t.y + BOX_H + 40}, ${t.x + BOX_W / 2} ${t.y + BOX_H}`
              : `M ${x1} ${y1} C ${x1 + GAP_X / 2} ${y1}, ${x2 - GAP_X / 2} ${y2}, ${x2} ${y2}`
            return (
              <path key={`${s.id}-${i}`} d={d} fill="none" stroke="var(--muted)" strokeWidth={1.5} markerEnd="url(#arrow)">
                <title>{b.condition}</title>
              </path>
            )
          }),
        )}
        {scenes.map((s) => {
          const { x, y } = xy(s.id)
          const played = s.status === 'played'
          const skipped = s.status === 'skipped'
          return (
            <g key={s.id} transform={`translate(${x},${y})`} onClick={() => navigate(`/szenen/${s.id}`)} className="cursor-pointer">
              <rect
                width={BOX_W}
                height={BOX_H}
                rx={8}
                fill="var(--panel-2)"
                stroke={played ? 'var(--success)' : 'var(--border)'}
                strokeWidth={played ? 2 : 1}
                strokeDasharray={skipped ? '4 3' : undefined}
              />
              <text x={10} y={22} fontSize={13} fontWeight={600} fill="var(--fg)">
                {s.title.length > 22 ? `${s.title.slice(0, 21)}…` : s.title}
              </text>
              <text x={10} y={40} fontSize={11} fill="var(--muted)">
                {SCENE_TYPE[s.type ?? 'combat']}
                {played ? ' · gespielt' : skipped ? ' · übersprungen' : ''}
                {(s.branches?.length ?? 0) > 0 ? ` · ${s.branches!.length} Zweige` : ''}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
