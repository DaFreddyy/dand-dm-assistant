import { type ReactNode, memo, useId, useMemo } from 'react'
import type { Layout, LayoutObject, LayoutWall } from '@/api/mapkit'
import { OBJECT_BY_ID, TERRAIN_BY_ID } from '@/lib/mapkit/catalog'
import { meshTerrain } from '@/lib/mapkit/mesh'
import { OBJECT_ART } from '@/lib/mapkit/objectArt'

/** Kachelgröße der Texturen in Feldern (256-px-Textur auf 3 Felder). */
const TEXTURE_CELLS = 3

type Props = {
  layout: Layout
  /** Pixel je Feld (Raster der Karte) */
  cell: number
  offsetX?: number
  offsetY?: number
  /** DM-Ansicht: Verborgenes halbtransparent, Geheimtüren/Schlösser sichtbar */
  dm?: boolean
  /** Ausgewählte Elemente (Editor) */
  selected?: ReadonlySet<string>
}

/** Zeichnet eine gebaute Karte als SVG-Gruppe: Untergrund, Objekte, Wände/Türen, Beschriftungen. */
export const LayoutLayer = memo(function LayoutLayer({ layout, cell, offsetX = 0, offsetY = 0, dm = false, selected }: Props) {
  const uid = useId().replace(/:/g, '')
  const { cols, rows, data } = layout
  const palette = data.palette ?? []
  const rects = useMemo(() => meshTerrain(data.terrain ?? [], cols, rows), [data.terrain, cols, rows])
  const tex = TEXTURE_CELLS * cell

  return (
    <g data-testid="layout-layer" pointerEvents="none" transform={offsetX || offsetY ? `translate(${offsetX} ${offsetY})` : undefined}>
      <defs>
        {palette.map((id, i) => {
          const t = TERRAIN_BY_ID.get(id)
          return (
            <pattern key={id} id={`${uid}-t${i}`} patternUnits="userSpaceOnUse" width={tex} height={tex}>
              <rect width={tex} height={tex} fill={t?.color ?? '#555'} />
              {t && <image href={t.texture} width={tex} height={tex} preserveAspectRatio="none" />}
            </pattern>
          )
        })}
      </defs>
      {rects.map((r) => (
        <rect
          key={`${r.x}:${r.y}`}
          x={r.x * cell}
          y={r.y * cell}
          width={r.w * cell}
          height={r.h * cell}
          fill={`url(#${uid}-t${r.t})`}
          shapeRendering="crispEdges"
          data-terrain={palette[r.t]}
        />
      ))}
      {/* weiche Schatten unter Wänden geben Tiefe */}
      {(data.walls ?? []).map((w) => (
        <line key={`s-${w.id}`} {...px(w, cell)} stroke="#000" strokeOpacity={0.35} strokeWidth={cell * 0.34} strokeLinecap="round" transform={`translate(${cell * 0.04} ${cell * 0.06})`} />
      ))}
      {(data.objects ?? []).map((o) => (
        <ObjectShape key={o.id} o={o} cell={cell} dm={dm} selected={selected?.has(o.id)} />
      ))}
      {(data.walls ?? []).map((w) => (
        <WallShape key={w.id} w={w} cell={cell} dm={dm} selected={selected?.has(w.id)} />
      ))}
      {(data.labels ?? []).map((l) => {
        const size = Math.max(10, cell * 0.32)
        return (
          <text
            key={l.id}
            x={(l.col + 0.5) * cell}
            y={(l.row + 0.5) * cell}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={size}
            fontWeight={700}
            fontStyle={dm && l.dm_only ? 'italic' : undefined}
            fill={dm && l.dm_only ? 'rgb(252,211,77)' : 'white'}
            stroke="black"
            strokeWidth={size * 0.2}
            paintOrder="stroke"
            data-testid={`label-${l.id}`}
          >
            {l.text}
          </text>
        )
      })}
    </g>
  )
})

function px(w: LayoutWall, cell: number) {
  return { x1: w.x1 * cell, y1: w.y1 * cell, x2: w.x2 * cell, y2: w.y2 * cell }
}

function ObjectShape({ o, cell, dm, selected }: { o: LayoutObject; cell: number; dm: boolean; selected?: boolean }) {
  const def = OBJECT_BY_ID.get(o.type)
  const art = OBJECT_ART[o.type]
  const w = (o.w ?? 1) * cell
  const h = (o.h ?? 1) * cell
  const x = o.col * cell
  const y = o.row * cell
  const rot = o.rot ?? 0
  const turned = rot === 90 || rot === 270
  // Grafik in ihrem Grundformat zeichnen und um die Mitte drehen; bei 90°/270° sind Breite und Höhe getauscht
  const bw = turned ? h : w
  const bh = turned ? w : h
  const cx = x + w / 2
  const cy = y + h / 2
  const vw = (def?.w ?? 1) * 100
  const vh = (def?.h ?? 1) * 100
  return (
    <g data-testid={`object-${o.id}`} data-type={o.type} opacity={o.hidden ? (dm ? 0.6 : 0) : 1}>
      <g transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}>
        {art ? (
          <svg x={cx - bw / 2} y={cy - bh / 2} width={bw} height={bh} viewBox={`0 0 ${vw} ${vh}`} preserveAspectRatio="none" overflow="visible" dangerouslySetInnerHTML={{ __html: art }} />
        ) : (
          <rect x={cx - bw / 2 + 4} y={cy - bh / 2 + 4} width={bw - 8} height={bh - 8} rx={6} fill="#8a6a4a" stroke="#2e1a0a" strokeWidth={3} />
        )}
      </g>
      {dm && o.hidden && <rect x={x + 2} y={y + 2} width={w - 4} height={h - 4} fill="none" stroke="rgb(248,113,113)" strokeWidth={Math.max(1.5, cell / 30)} strokeDasharray={`${cell / 8} ${cell / 10}`} />}
      {selected && <rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} fill="none" stroke="rgb(250,204,21)" strokeWidth={Math.max(2, cell / 22)} strokeDasharray={`${cell / 6} ${cell / 10}`} />}
      {dm && o.label && (
        <text x={cx} y={y + h + cell * 0.2} textAnchor="middle" fontSize={Math.max(9, cell * 0.22)} fill="rgb(252,211,77)" stroke="black" strokeWidth={cell * 0.04} paintOrder="stroke">
          {o.label}
        </text>
      )}
    </g>
  )
}

const WALL = '#2b2723'
const WALL_TOP = '#6a645b'

function WallShape({ w, cell, dm, selected }: { w: LayoutWall; cell: number; dm: boolean; selected?: boolean }) {
  const p = px(w, cell)
  const thick = cell * 0.22
  const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1)
  const ux = (p.x2 - p.x1) / (len || 1)
  const uy = (p.y2 - p.y1) / (len || 1)
  const inset = (k: number) => ({ x1: p.x1 + ux * len * k, y1: p.y1 + uy * len * k, x2: p.x2 - ux * len * k, y2: p.y2 - uy * len * k })
  const kind = w.kind ?? 'wall'
  const sel = selected && <line {...p} stroke="rgb(250,204,21)" strokeWidth={thick * 1.7} strokeOpacity={0.6} strokeLinecap="round" />
  const solid = (
    <>
      <line {...p} stroke={WALL} strokeWidth={thick} strokeLinecap="square" />
      <line {...p} stroke={WALL_TOP} strokeWidth={thick * 0.45} strokeLinecap="square" />
    </>
  )
  const posts = (
    <>
      <rect x={p.x1 - thick / 2} y={p.y1 - thick / 2} width={thick} height={thick} fill={WALL} />
      <rect x={p.x2 - thick / 2} y={p.y2 - thick / 2} width={thick} height={thick} fill={WALL} />
    </>
  )
  let body: ReactNode
  switch (kind) {
    case 'door':
    case 'door_locked': {
      const d = inset(0.1)
      body = (
        <>
          {posts}
          <line {...d} stroke="#3a2412" strokeWidth={thick * 0.9} />
          <line {...d} stroke="#8a5d34" strokeWidth={thick * 0.6} />
          {kind === 'door_locked' && dm && <circle cx={(p.x1 + p.x2) / 2} cy={(p.y1 + p.y2) / 2} r={thick * 0.45} fill="rgb(234,179,8)" stroke="#3a2a08" strokeWidth={thick * 0.12} />}
        </>
      )
      break
    }
    case 'door_open': {
      // Türblatt steht senkrecht an der ersten Angel
      const leaf = len * 0.85
      const nx = -uy
      const ny = ux
      body = (
        <>
          {posts}
          <line x1={p.x1} y1={p.y1} x2={p.x1 + nx * leaf} y2={p.y1 + ny * leaf} stroke="#3a2412" strokeWidth={thick * 0.7} />
          <line x1={p.x1} y1={p.y1} x2={p.x1 + nx * leaf} y2={p.y1 + ny * leaf} stroke="#8a5d34" strokeWidth={thick * 0.42} />
          <path d={`M ${p.x1 + nx * leaf} ${p.y1 + ny * leaf} A ${leaf} ${leaf} 0 0 0 ${p.x1 + ux * leaf} ${p.y1 + uy * leaf}`} fill="none" stroke="#8a5d34" strokeOpacity={0.5} strokeWidth={thick * 0.12} strokeDasharray={`${thick * 0.4} ${thick * 0.3}`} />
        </>
      )
      break
    }
    case 'secret_door':
      body = (
        <>
          {solid}
          {dm && <line {...inset(0.12)} stroke="rgb(252,211,77)" strokeWidth={thick * 0.35} strokeDasharray={`${thick * 0.6} ${thick * 0.4}`} />}
        </>
      )
      break
    case 'window':
      body = (
        <>
          <line {...p} stroke={WALL} strokeWidth={thick * 0.8} strokeLinecap="square" />
          <line {...inset(0.12)} stroke="#a9d6ef" strokeWidth={thick * 0.38} />
        </>
      )
      break
    case 'portcullis':
      body = (
        <>
          {posts}
          <line {...inset(0.05)} stroke="#4b4b52" strokeWidth={thick * 0.7} strokeDasharray={`${thick * 0.25} ${thick * 0.35}`} />
        </>
      )
      break
    case 'railing':
      // Geländer: Pfosten und ein schmaler Handlauf mit Sprossen
      body = (
        <>
          {posts}
          <line {...p} stroke="#3a2412" strokeWidth={thick * 0.42} strokeLinecap="square" />
          <line {...p} stroke="#a8784a" strokeWidth={thick * 0.22} strokeLinecap="square" />
          <line {...p} stroke="#3a2412" strokeWidth={thick * 0.7} strokeDasharray={`${thick * 0.14} ${cell * 0.25 - thick * 0.14}`} />
        </>
      )
      break
    case 'curtain':
      body = (
        <>
          {posts}
          <line {...inset(0.08)} stroke="#8a1f2a" strokeWidth={thick * 0.5} strokeDasharray={`${thick * 0.5} ${thick * 0.18}`} />
        </>
      )
      break
    default:
      body = solid
  }
  return (
    <g data-testid={`wall-${w.id}`} data-kind={kind}>
      {sel}
      {body}
    </g>
  )
}
