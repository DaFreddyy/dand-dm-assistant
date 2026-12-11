import { type PointerEvent, type ReactNode, type WheelEvent, forwardRef, useCallback, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { Layout } from '@/api/mapkit'
import { OBJECT_BY_ID, type WallKind } from '@/lib/mapkit/catalog'
import {
  type Cell,
  type Point,
  addObject,
  addLabel,
  addRoom,
  addWall,
  brushCells,
  edgeAt,
  eraseAt,
  floodFill,
  labelAt,
  normRegion,
  pasteRegion,
  type Region,
  moveObjects,
  objectAt,
  paintCells,
  rectCells,
  setDoor,
  snapLine,
  wallContaining,
} from '@/lib/mapkit/edit'
import { cn } from '@/lib/utils'
import { LayoutLayer } from './LayoutLayer'

export type BuilderTool = 'select' | 'brush' | 'rect' | 'fill' | 'room' | 'wall' | 'door' | 'object' | 'label' | 'erase' | 'region' | 'stamp'

export type BuilderCanvasHandle = { fit: () => void; zoom: (factor: number) => void }

type View = { x: number; y: number; scale: number }
type Gesture =
  | { kind: 'pan'; pointerId: number; startX: number; startY: number; view: View; moved: boolean }
  | { kind: 'paint'; pointerId: number }
  | { kind: 'erase'; pointerId: number }
  | { kind: 'rect'; pointerId: number; from: Cell; to: Cell; room: boolean }
  | { kind: 'region'; pointerId: number; from: Cell; to: Cell }
  | { kind: 'wall'; pointerId: number; from: Point; to: Point }
  | { kind: 'move'; pointerId: number; base: Layout; ids: Set<string>; start: Cell; delta: Cell }

const MIN_SCALE = 0.05
const MAX_SCALE = 6

type Props = {
  layout: Layout
  cell: number
  tool: BuilderTool
  brushSize: number
  terrain: string | null
  wallKind: WallKind
  objectType: string | null
  objectRot: number
  selection: ReadonlySet<string>
  onSelect: (ids: Set<string>) => void
  apply: (fn: (l: Layout) => Layout) => void
  beginStroke: () => void
  endStroke: () => void
  /** nach dem Anlegen einer Beschriftung (Text im Seitenfeld bearbeiten) */
  onLabelCreated?: (id: string) => void
  /** gewählter Ausschnitt (Werkzeug Ausschnitt) */
  region?: Region | null
  onRegion?: (r: Region | null) => void
  /** einzusetzender Baustein (Werkzeug Baustein) */
  stamp?: Layout | null
  /** Stockwerk darunter, halbtransparent zum Abpausen */
  underlay?: Layout | null
  /** Bild einer Bildkarte unter dem Layout (in Zeichenflächen-Einheiten) */
  backdrop?: { href: string; x: number; y: number; width: number; height: number } | null
}

/** Zeichenfläche des Kartenbaus: Pan/Zoom, Werkzeuge, Vorschau. */
export const BuilderCanvas = forwardRef<BuilderCanvasHandle, Props>(function BuilderCanvas(props, ref) {
  const { layout, cell, tool, brushSize, terrain, wallKind, objectType, objectRot, selection, onSelect, apply, beginStroke, endStroke, onLabelCreated, region, onRegion, stamp, underlay, backdrop } = props
  const boxRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [hover, setHover] = useState<Point | null>(null)
  const [space, setSpace] = useState(false)
  const width = layout.cols * cell
  const height = layout.rows * cell

  const fit = useCallback(() => {
    const box = boxRef.current
    const w = box?.clientWidth || 800
    const h = box?.clientHeight || 600
    const scale = Math.min(w / width, h / height) * 0.94
    setView({ scale, x: (w - width * scale) / 2, y: (h - height * scale) / 2 })
  }, [width, height])

  const zoom = useCallback((factor: number, at?: { x: number; y: number }) => {
    const box = boxRef.current
    const cx = at?.x ?? (box?.clientWidth ?? 800) / 2
    const cy = at?.y ?? (box?.clientHeight ?? 600) / 2
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor))
      const k = scale / v.scale
      return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
    })
  }, [])

  useImperativeHandle(ref, () => ({ fit, zoom }), [fit, zoom])
  // nur beim ersten Anzeigen einpassen – Größenänderungen sollen die Ansicht nicht springen lassen
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => fit(), [])

  // Leertaste gedrückt halten = verschieben
  useLayoutEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable]')) {
        e.preventDefault()
        setSpace(true)
      }
    }
    const up = (e: KeyboardEvent) => e.code === 'Space' && setSpace(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  function toGrid(clientX: number, clientY: number): Point {
    const rect = boxRef.current!.getBoundingClientRect()
    return { x: (clientX - rect.left - view.x) / view.scale / cell, y: (clientY - rect.top - view.y) / view.scale / cell }
  }
  const cellOf = (p: Point): Cell => ({ col: Math.floor(p.x), row: Math.floor(p.y) })
  const clampCell = (c: Cell): Cell => ({ col: Math.max(0, Math.min(layout.cols - 1, c.col)), row: Math.max(0, Math.min(layout.rows - 1, c.row)) })
  const nearestPoint = (p: Point): Point => ({ x: Math.max(0, Math.min(layout.cols, Math.round(p.x))), y: Math.max(0, Math.min(layout.rows, Math.round(p.y))) })

  function objectSize() {
    const def = objectType ? OBJECT_BY_ID.get(objectType) : null
    const turned = objectRot === 90 || objectRot === 270
    return { w: turned ? (def?.h ?? 1) : (def?.w ?? 1), h: turned ? (def?.w ?? 1) : (def?.h ?? 1) }
  }
  function objectOrigin(p: Point): Cell {
    const { w, h } = objectSize()
    return { col: Math.round(p.x - w / 2), row: Math.round(p.y - h / 2) }
  }

  function startPan(e: PointerEvent<SVGSVGElement>) {
    setGesture({ kind: 'pan', pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, view, moved: false })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (e.button === 1 || e.button === 2 || space) return startPan(e)
    if (e.button !== 0) return
    const p = toGrid(e.clientX, e.clientY)
    const c = cellOf(p)
    const inMap = c.col >= 0 && c.row >= 0 && c.col < layout.cols && c.row < layout.rows
    const capture = () => e.currentTarget.setPointerCapture?.(e.pointerId)
    switch (tool) {
      case 'select': {
        const edge = edgeAt(layout, p, 0.18)
        const wall = edge ? wallContaining(layout, edge) : null
        const label = inMap ? labelAt(layout, c) : null
        const obj = inMap ? objectAt(layout, c) : null
        const hit = wall?.id ?? label?.id ?? obj?.id ?? null
        if (!hit) {
          if (!e.shiftKey) onSelect(new Set())
          return startPan(e)
        }
        const next = new Set(e.shiftKey ? selection : [])
        if (e.shiftKey && selection.has(hit)) next.delete(hit)
        else next.add(hit)
        if (!e.shiftKey && selection.has(hit)) for (const id of selection) next.add(id)
        onSelect(next)
        if (obj && !wall && !label) {
          beginStroke()
          setGesture({ kind: 'move', pointerId: e.pointerId, base: layout, ids: next, start: c, delta: { col: 0, row: 0 } })
          capture()
        }
        return
      }
      case 'brush':
        if (!inMap) return
        beginStroke()
        apply((l) => paintCells(l, brushCells(c, brushSize), terrain))
        setGesture({ kind: 'paint', pointerId: e.pointerId })
        return capture()
      case 'erase':
        beginStroke()
        apply((l) => eraseAt(l, p))
        setGesture({ kind: 'erase', pointerId: e.pointerId })
        return capture()
      case 'fill':
        if (inMap) apply((l) => floodFill(l, c, terrain))
        return
      case 'rect':
      case 'room': {
        const from = clampCell(c)
        setGesture({ kind: 'rect', pointerId: e.pointerId, from, to: from, room: tool === 'room' })
        return capture()
      }
      case 'wall': {
        const from = nearestPoint(p)
        setGesture({ kind: 'wall', pointerId: e.pointerId, from, to: from })
        return capture()
      }
      case 'door': {
        const edge = edgeAt(layout, p, 0.35)
        if (edge) apply((l) => setDoor(l, edge, wallKind))
        return
      }
      case 'object': {
        if (!objectType) return
        const r = addObject(layout, objectType, objectOrigin(p), objectRot)
        apply(() => r.layout)
        onSelect(new Set([r.id]))
        return
      }
      case 'region': {
        const from = clampCell(c)
        setGesture({ kind: 'region', pointerId: e.pointerId, from, to: from })
        onRegion?.(normRegion(from, from))
        return capture()
      }
      case 'stamp': {
        if (!stamp) return
        const at = { col: Math.round(p.x - stamp.cols / 2), row: Math.round(p.y - stamp.rows / 2) }
        apply((l) => pasteRegion(l, stamp, at))
        return
      }
      case 'label': {
        if (!inMap) return
        const r = addLabel(layout, c, 'Beschriftung')
        apply(() => r.layout)
        onSelect(new Set([r.id]))
        onLabelCreated?.(r.id)
        return
      }
    }
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const p = toGrid(e.clientX, e.clientY)
    setHover(p)
    const g = gesture
    if (!g || g.pointerId !== e.pointerId) return
    const c = cellOf(p)
    switch (g.kind) {
      case 'pan': {
        const moved = g.moved || Math.abs(e.clientX - g.startX) + Math.abs(e.clientY - g.startY) > 3
        setView({ ...g.view, x: g.view.x + e.clientX - g.startX, y: g.view.y + e.clientY - g.startY })
        if (moved !== g.moved) setGesture({ ...g, moved })
        return
      }
      case 'paint':
        apply((l) => paintCells(l, brushCells(c, brushSize), terrain))
        return
      case 'erase':
        apply((l) => eraseAt(l, p))
        return
      case 'rect': {
        const to = clampCell(c)
        if (to.col !== g.to.col || to.row !== g.to.row) setGesture({ ...g, to })
        return
      }
      case 'wall': {
        const to = nearestPoint(p)
        if (to.x !== g.to.x || to.y !== g.to.y) setGesture({ ...g, to })
        return
      }
      case 'region': {
        const to = clampCell(c)
        if (to.col !== g.to.col || to.row !== g.to.row) {
          setGesture({ ...g, to })
          onRegion?.(normRegion(g.from, to))
        }
        return
      }
      case 'move': {
        const delta = { col: c.col - g.start.col, row: c.row - g.start.row }
        if (delta.col !== g.delta.col || delta.row !== g.delta.row) {
          apply(() => moveObjects(g.base, g.ids, delta.col, delta.row))
          setGesture({ ...g, delta })
        }
        return
      }
    }
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    const g = gesture
    if (!g || g.pointerId !== e.pointerId) return
    if (g.kind === 'rect') {
      if (g.room) apply((l) => addRoom(l, g.from, g.to, terrain))
      else apply((l) => paintCells(l, rectCells(g.from, g.to), terrain))
    } else if (g.kind === 'wall') {
      apply((l) => addWall(l, g.from, g.to, 'wall'))
    }
    endStroke()
    setGesture(null)
  }

  function onWheel(e: WheelEvent) {
    const rect = boxRef.current!.getBoundingClientRect()
    zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, { x: e.clientX - rect.left, y: e.clientY - rect.top })
  }

  // ------------------------------------------------------------ Vorschau
  const hc = hover ? cellOf(hover) : null
  let preview: ReactNode = null
  if (gesture?.kind === 'rect') {
    const x = Math.min(gesture.from.col, gesture.to.col)
    const y = Math.min(gesture.from.row, gesture.to.row)
    const w = Math.abs(gesture.to.col - gesture.from.col) + 1
    const h = Math.abs(gesture.to.row - gesture.from.row) + 1
    preview = (
      <g>
        <rect x={x * cell} y={y * cell} width={w * cell} height={h * cell} fill="rgba(250,204,21,0.18)" stroke={gesture.room ? '#2b2723' : 'rgb(250,204,21)'} strokeWidth={gesture.room ? cell * 0.22 : cell / 20} strokeDasharray={gesture.room ? undefined : `${cell / 6} ${cell / 10}`} />
        <PreviewLabel x={(x + w / 2) * cell} y={y * cell} cell={cell} text={`${w} × ${h} Felder · ${fmt(w * 1.5)} × ${fmt(h * 1.5)} m`} />
      </g>
    )
  } else if (gesture?.kind === 'wall') {
    const end = snapLine(gesture.from, gesture.to)
    const n = Math.max(Math.abs(end.x - gesture.from.x), Math.abs(end.y - gesture.from.y))
    preview = (
      <g>
        <line x1={gesture.from.x * cell} y1={gesture.from.y * cell} x2={end.x * cell} y2={end.y * cell} stroke="rgb(250,204,21)" strokeWidth={cell * 0.2} strokeLinecap="round" opacity={0.8} />
        {n > 0 && <PreviewLabel x={end.x * cell} y={end.y * cell} cell={cell} text={`${n} Felder · ${fmt(n * 1.5)} m`} />}
      </g>
    )
  } else if (hover && (tool === 'wall' || tool === 'door')) {
    if (tool === 'wall') {
      const pt = nearestPoint(hover)
      preview = <circle cx={pt.x * cell} cy={pt.y * cell} r={cell * 0.12} fill="rgb(250,204,21)" />
    } else {
      const edge = edgeAt(layout, hover, 0.35)
      if (edge) {
        const [x1, y1, x2, y2] = edge.split(',').map(Number)
        preview = <line x1={x1 * cell} y1={y1 * cell} x2={x2 * cell} y2={y2 * cell} stroke="rgb(250,204,21)" strokeWidth={cell * 0.24} strokeLinecap="round" opacity={0.7} />
      }
    }
  } else if (hover && tool === 'stamp' && stamp) {
    const at = { col: Math.round(hover.x - stamp.cols / 2), row: Math.round(hover.y - stamp.rows / 2) }
    preview = (
      <g opacity={0.65} transform={`translate(${at.col * cell} ${at.row * cell})`}>
        <LayoutLayer layout={stamp} cell={cell} dm />
        <rect width={stamp.cols * cell} height={stamp.rows * cell} fill="none" stroke="rgb(250,204,21)" strokeWidth={cell / 20} strokeDasharray={`${cell / 6} ${cell / 10}`} />
      </g>
    )
  } else if (hover && hc && tool === 'object' && objectType) {
    const o = objectOrigin(hover)
    const { w, h } = objectSize()
    const ghost: Layout = { cols: layout.cols, rows: layout.rows, data: { objects: [{ id: 'ghost', type: objectType, col: o.col, row: o.row, w, h, rot: objectRot }] } }
    preview = (
      <g opacity={0.6}>
        <LayoutLayer layout={ghost} cell={cell} dm />
      </g>
    )
  } else if (hc && (tool === 'brush' || tool === 'fill' || tool === 'erase' || tool === 'rect' || tool === 'room' || tool === 'label')) {
    const size = tool === 'brush' ? brushSize : 1
    const r = Math.floor(size / 2)
    preview = <rect x={(hc.col - r) * cell} y={(hc.row - r) * cell} width={size * cell} height={size * cell} fill={tool === 'erase' ? 'rgba(248,113,113,0.25)' : 'rgba(255,255,255,0.15)'} stroke="white" strokeOpacity={0.6} strokeWidth={cell / 30} />
  }

  const cursor = gesture?.kind === 'pan' ? 'cursor-grabbing' : space ? 'cursor-grab' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'

  return (
    <div ref={boxRef} className="relative size-full overflow-hidden bg-[rgb(14,13,12)]">
      <svg
        role="application"
        aria-label="Kartenbau"
        data-testid="builder-canvas"
        className={cn('size-full touch-none select-none', cursor)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <pattern id="builder-empty" width={cell} height={cell} patternUnits="userSpaceOnUse">
            <rect width={cell} height={cell} fill="rgb(38,36,34)" />
            <rect width={cell / 2} height={cell / 2} fill="rgb(46,44,41)" />
            <rect x={cell / 2} y={cell / 2} width={cell / 2} height={cell / 2} fill="rgb(46,44,41)" />
          </pattern>
          <pattern id="builder-grid" width={cell} height={cell} patternUnits="userSpaceOnUse">
            <path d={`M ${cell} 0 L 0 0 0 ${cell}`} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={Math.max(1, cell / 50)} />
          </pattern>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
          <rect width={width} height={height} fill="url(#builder-empty)" />
          {backdrop && <image href={backdrop.href} x={backdrop.x} y={backdrop.y} width={backdrop.width} height={backdrop.height} preserveAspectRatio="none" pointerEvents="none" data-testid="builder-backdrop" />}
          <LayoutLayer layout={layout} cell={cell} dm selected={selection} />
          {underlay && (
            <g opacity={0.3} pointerEvents="none" data-testid="floor-underlay">
              <LayoutLayer layout={underlay} cell={cell} dm />
            </g>
          )}
          <rect width={width} height={height} fill="url(#builder-grid)" stroke="rgba(255,255,255,0.45)" strokeWidth={cell / 30} pointerEvents="none" />
          {region && (tool === 'region' || tool === 'select') && (
            <rect
              x={region.c1 * cell}
              y={region.r1 * cell}
              width={(region.c2 - region.c1 + 1) * cell}
              height={(region.r2 - region.r1 + 1) * cell}
              fill="rgba(56,189,248,0.12)"
              stroke="rgb(56,189,248)"
              strokeWidth={cell / 18}
              strokeDasharray={`${cell / 6} ${cell / 10}`}
              pointerEvents="none"
              data-testid="region"
            />
          )}
          <g pointerEvents="none">{preview}</g>
        </g>
      </svg>
      {hc && hc.col >= 0 && hc.row >= 0 && hc.col < layout.cols && hc.row < layout.rows && (
        <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/70 px-2 py-0.5 text-[11px] text-white tabular-nums">
          Feld {hc.col + 1} / {hc.row + 1}
        </div>
      )}
    </div>
  )
})

function fmt(m: number) {
  return m.toLocaleString('de-DE', { maximumFractionDigits: 1 })
}

function PreviewLabel({ x, y, cell, text }: { x: number; y: number; cell: number; text: string }) {
  const size = Math.max(12, cell * 0.28)
  return (
    <text x={x} y={y - size * 0.6} textAnchor="middle" fontSize={size} fontWeight={700} fill="white" stroke="black" strokeWidth={size * 0.22} paintOrder="stroke">
      {text}
    </text>
  )
}
