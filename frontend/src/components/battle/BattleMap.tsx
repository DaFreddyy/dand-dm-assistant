import { Crosshair, Grid3x3, Maximize, Minus, Plus, Ruler, Undo2 } from 'lucide-react'
import { type DragEvent, type PointerEvent, type ReactNode, type WheelEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { mediaUrl } from '@/api/client'
import type { Combat, Combatant } from '@/api/combat'
import type { GameMap } from '@/api/world'
import { Button, Kbd } from '@/components/ui'
import {
  type Cell,
  type Grid,
  type Size,
  cellAt,
  cellOrigin,
  clampCell,
  formatMeters,
  freeCellNear,
  meters,
  movementLabel,
  occupiedCells,
  parseSpeed,
  sameCell,
  squares,
  squaresBetween,
  tokenDistance,
} from '@/lib/battle'
import { cn } from '@/lib/utils'

export const DRAG_TYPE = 'application/x-dm-combatant'

type View = { x: number; y: number; scale: number }
type Drag = { id: number; start: Cell; cell: Cell; pointerId: number; moved: boolean }
type Pan = { pointerId: number; startX: number; startY: number; view: View }
type Measure = { from: Cell; to: Cell; pointerId: number }
type KeyMove = { id: number; start: Cell }

const MIN_SCALE = 0.05
const MAX_SCALE = 8

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el) return false
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
}

function placed(c: Combatant): c is Combatant & { col: number; row: number } {
  return c.col !== null && c.row !== null
}

function defeated(c: Combatant) {
  return (c.hp_max ?? 0) > 0 && (c.hp_current ?? c.hp_max ?? 0) <= 0
}

/** Kampfkarte für den DM: Figuren platzieren und ziehen (rastet ein), Lineal, Abstände. */
export function BattleMap({
  combat,
  map,
  grid,
  selectedId,
  onSelect,
  onMove,
  tools,
}: {
  combat: Combat
  map: GameMap
  grid: Grid
  selectedId: number | null
  onSelect: (id: number | null) => void
  onMove: (id: number, cell: Cell | null) => void
  /** weitere Knöpfe in der Werkzeugleiste (z. B. Nebel) */
  tools?: ReactNode
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const [pan, setPan] = useState<Pan | null>(null)
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [rulerTool, setRulerTool] = useState(false)
  const [hover, setHover] = useState<Cell | null>(null)
  const [showGrid, setShowGrid] = useState(true)
  const [keyMove, setKeyMove] = useState<KeyMove | null>(null)
  const [history, setHistory] = useState<{ id: number; from: Cell | null }[]>([])
  const width = map.width ?? 1
  const height = map.height ?? 1
  const tokens = combat.combatants
  const selected = tokens.find((c) => c.id === selectedId) ?? null
  const unplaced = tokens.filter((c) => c.col === null || c.row === null)

  const fit = useCallback(() => {
    const box = boxRef.current
    const w = box?.clientWidth || 800
    const h = box?.clientHeight || 600
    const scale = Math.min(w / width, h / height) * 0.98
    setView({ scale, x: (w - width * scale) / 2, y: (h - height * scale) / 2 })
  }, [width, height])

  useLayoutEffect(() => fit(), [fit, map.id])

  function toImage(clientX: number, clientY: number) {
    const rect = boxRef.current!.getBoundingClientRect()
    return { x: (clientX - rect.left - view.x) / view.scale, y: (clientY - rect.top - view.y) / view.scale }
  }

  function toScreen(x: number, y: number) {
    return { x: x * view.scale + view.x, y: y * view.scale + view.y }
  }

  function cellCenter(cell: Cell, size = 1) {
    const o = cellOrigin(grid, cell)
    return { x: o.x + (grid.size * size) / 2, y: o.y + (grid.size * size) / 2 }
  }

  function zoom(factor: number, at?: { x: number; y: number }) {
    const box = boxRef.current
    const cx = at?.x ?? (box?.clientWidth ?? 800) / 2
    const cy = at?.y ?? (box?.clientHeight ?? 600) / 2
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor))
      const k = scale / v.scale
      return { scale, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
    })
  }

  function boxSize() {
    return { w: boxRef.current?.clientWidth || 800, h: boxRef.current?.clientHeight || 600 }
  }

  function centerOn(c: Combatant, onlyIfHidden = false) {
    if (!placed(c)) return
    const p = cellCenter({ col: c.col, row: c.row }, squares(c.size))
    const { w, h } = boxSize()
    if (onlyIfHidden) {
      const sx = p.x * view.scale + view.x
      const sy = p.y * view.scale + view.y
      if (sx > 40 && sx < w - 40 && sy > 40 && sy < h - 40) return
    }
    setView((v) => ({ ...v, x: w / 2 - p.x * v.scale, y: h / 2 - p.y * v.scale }))
  }

  // Auswahl aus dem Tracker → Karte zentrieren, Tastenbewegung neu zählen
  const [prevSelected, setPrevSelected] = useState(selectedId)
  if (prevSelected !== selectedId) {
    setPrevSelected(selectedId)
    setKeyMove(null) // Strecke je Auswahl neu zählen
  }
  const lastSelected = useRef<number | null>(null)
  useEffect(() => {
    if (selectedId === lastSelected.current) return
    lastSelected.current = selectedId
    const c = tokens.find((t) => t.id === selectedId)
    if (!c) return
    // nach dem Zeichnen: Kartengröße ist dann bekannt
    const frame = requestAnimationFrame(() => centerOn(c, true))
    return () => cancelAnimationFrame(frame)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])

  function move(id: number, from: Cell | null, to: Cell | null) {
    if (sameCell(from, to) || (from === null && to === null)) return
    setHistory((h) => [...h.slice(-49), { id, from }])
    onMove(id, to)
  }

  function undo() {
    const last = history.at(-1)
    if (!last) return
    setHistory((h) => h.slice(0, -1))
    onMove(last.id, last.from)
    setKeyMove(null)
  }

  function onWheel(e: WheelEvent) {
    const rect = boxRef.current!.getBoundingClientRect()
    zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, { x: e.clientX - rect.left, y: e.clientY - rect.top })
  }

  function onBackgroundDown(e: PointerEvent<SVGSVGElement>) {
    const p = toImage(e.clientX, e.clientY)
    if (e.button === 2 || (e.button === 0 && rulerTool)) {
      const cell = cellAt(grid, p.x, p.y)
      setMeasure({ from: cell, to: cell, pointerId: e.pointerId })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (e.button !== 0) return
    setPan({ pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, view })
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  function onTokenDown(e: PointerEvent<SVGGElement>, c: Combatant & { col: number; row: number }) {
    if (e.button !== 0 || rulerTool) return
    e.stopPropagation()
    onSelect(c.id)
    const start = { col: c.col, row: c.row }
    setDrag({ id: c.id, start, cell: start, pointerId: e.pointerId, moved: false })
    ;(e.currentTarget.ownerSVGElement ?? e.currentTarget).setPointerCapture?.(e.pointerId)
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const p = toImage(e.clientX, e.clientY)
    setHover(cellAt(grid, p.x, p.y))
    if (drag && e.pointerId === drag.pointerId) {
      const c = tokens.find((t) => t.id === drag.id)
      const n = squares(c?.size)
      // Figur am Mittelpunkt greifen: linke obere Ecke = Feld unter dem Zeiger minus halbe Größe
      const cell = clampCell(grid, cellAt(grid, p.x - ((n - 1) * grid.size) / 2, p.y - ((n - 1) * grid.size) / 2), n)
      if (!sameCell(cell, drag.cell)) setDrag({ ...drag, cell, moved: true })
    } else if (measure && e.pointerId === measure.pointerId) {
      const to = cellAt(grid, p.x, p.y)
      if (!sameCell(to, measure.to)) setMeasure({ ...measure, to })
    } else if (pan && e.pointerId === pan.pointerId) {
      setView({ ...pan.view, x: pan.view.x + e.clientX - pan.startX, y: pan.view.y + e.clientY - pan.startY })
    }
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    if (drag && e.pointerId === drag.pointerId) {
      if (drag.moved) {
        move(drag.id, drag.start, drag.cell)
        setKeyMove(null)
      }
      setDrag(null)
    }
    if (measure && e.pointerId === measure.pointerId && !rulerTool) setMeasure(null)
    if (measure && e.pointerId === measure.pointerId && rulerTool) setMeasure({ ...measure, pointerId: -1 })
    if (pan && e.pointerId === pan.pointerId) {
      const still = Math.abs(e.clientX - pan.startX) + Math.abs(e.clientY - pan.startY) < 4
      if (still) onSelect(null)
      setPan(null)
    }
  }

  function placeAt(id: number, cell: Cell) {
    const c = tokens.find((t) => t.id === id)
    if (!c) return
    const n = squares(c.size)
    const target = freeCellNear(grid, clampCell(grid, cell, n), occupiedCells(tokens.filter((t) => t.id !== id)), n)
    move(id, placed(c) ? { col: c.col, row: c.row } : null, target)
    onSelect(id)
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    const id = Number(e.dataTransfer.getData(DRAG_TYPE))
    if (!id) return
    e.preventDefault()
    const p = toImage(e.clientX, e.clientY)
    const c = tokens.find((t) => t.id === id)
    const n = squares(c?.size)
    placeAt(id, cellAt(grid, p.x - ((n - 1) * grid.size) / 2, p.y - ((n - 1) * grid.size) / 2, n))
  }

  function visibleCenterCell(): Cell {
    const box = boxRef.current
    const x = ((box?.clientWidth ?? 800) / 2 - view.x) / view.scale
    const y = ((box?.clientHeight ?? 600) / 2 - view.y) / view.scale
    return cellAt(grid, x, y)
  }

  function placeAll() {
    const occupied = occupiedCells(tokens)
    const start = visibleCenterCell()
    for (const c of unplaced) {
      const n = squares(c.size)
      const cell = freeCellNear(grid, start, occupied, n)
      for (let dc = 0; dc < n; dc++) for (let dr = 0; dr < n; dr++) occupied.add(`${cell.col + dc}:${cell.row + dr}`)
      move(c.id, null, cell)
    }
  }

  // Tastatur: Pfeile bewegen, M = Lineal, Esc = abbrechen, Strg+Z = letzte Bewegung zurück
  // (ohne Abhängigkeitsliste: der Handler sieht immer den aktuellen Stand)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('dialog[open]')) return
      const s = { selected, drag, measure, rulerTool, keyMove, history }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!s.history.length) return
        e.preventDefault()
        undo()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        if (s.drag) setDrag(null)
        else if (s.measure || s.rulerTool) {
          setMeasure(null)
          setRulerTool(false)
        } else onSelect(null)
        return
      }
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault()
        setRulerTool((t) => !t)
        setMeasure(null)
        return
      }
      const dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]
      const c = s.selected
      if (!dir || !c || !placed(c) || s.drag) return
      e.preventDefault()
      const step = e.shiftKey ? 2 : 1
      const from = { col: c.col, row: c.row }
      const to = clampCell(grid, { col: c.col + dir[0] * step, row: c.row + dir[1] * step }, squares(c.size))
      if (sameCell(from, to)) return
      setKeyMove(s.keyMove?.id === c.id ? s.keyMove : { id: c.id, start: from })
      move(c.id, from, to)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ------------------------------------------------------------ Anzeige

  const dragToken = drag ? tokens.find((t) => t.id === drag.id) : null
  let hud: { x: number; y: number; text: string } | null = null
  if (drag && dragToken && drag.moved) {
    const n = squares(dragToken.size)
    const p = toScreen(cellCenter(drag.cell, n).x, cellOrigin(grid, drag.cell).y)
    hud = { ...p, text: movementLabel(squaresBetween(drag.start, drag.cell), parseSpeed(dragToken.speed)) }
  } else if (keyMove && selected && placed(selected) && selected.id === keyMove.id) {
    const cell = { col: selected.col, row: selected.row }
    const p = toScreen(cellCenter(cell, squares(selected.size)).x, cellOrigin(grid, cell).y)
    hud = { ...p, text: movementLabel(squaresBetween(keyMove.start, cell), parseSpeed(selected.speed)) }
  } else if (!measure && hover && selected && placed(selected) && !pan) {
    const d = tokenDistance({ col: selected.col, row: selected.row }, squares(selected.size), hover, 1)
    if (d > 0) {
      const o = cellOrigin(grid, hover)
      const p = toScreen(o.x + grid.size / 2, o.y)
      hud = { ...p, text: formatMeters(meters(d)) }
    }
  }

  const gridW = grid.cols * grid.size
  const gridH = grid.rows * grid.size
  const order = [...tokens].filter(placed).sort((a, b) => squares(b.size) - squares(a.size))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <Button size="sm" variant={rulerTool ? 'primary' : 'secondary'} onClick={() => { setRulerTool((t) => !t); setMeasure(null) }} title="Lineal (M) – auch mit rechter Maustaste ziehen">
          <Ruler className="size-4" /> Lineal <Kbd>M</Kbd>
        </Button>
        <Button size="sm" variant={showGrid ? 'primary' : 'secondary'} onClick={() => setShowGrid((g) => !g)} aria-pressed={showGrid} title="Raster ein/aus">
          <Grid3x3 className="size-4" /> Raster
        </Button>
        <Button size="sm" onClick={undo} disabled={!history.length} title="Letzte Bewegung zurück (Strg+Z)">
          <Undo2 className="size-4" /> Zurück
        </Button>
        {tools}
        <div className="ml-auto flex items-center gap-1">
          <Button size="icon" onClick={() => zoom(1.25)} aria-label="Vergrößern" title="Vergrößern (Mausrad)">
            <Plus className="size-4" />
          </Button>
          <Button size="icon" onClick={() => zoom(0.8)} aria-label="Verkleinern" title="Verkleinern (Mausrad)">
            <Minus className="size-4" />
          </Button>
          <Button size="icon" onClick={fit} aria-label="Ganze Karte" title="Ganze Karte">
            <Maximize className="size-4" />
          </Button>
          {selected && placed(selected) && (
            <Button size="icon" onClick={() => centerOn(selected)} aria-label="Zur Auswahl" title="Zur ausgewählten Figur">
              <Crosshair className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {unplaced.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2 text-xs" aria-label="Nicht platziert">
          <span className="text-muted">Nicht auf der Karte:</span>
          {unplaced.map((c) => (
            <button
              key={c.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_TYPE, String(c.id))
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDoubleClick={() => placeAt(c.id, visibleCenterCell())}
              onClick={() => onSelect(c.id)}
              title="Auf die Karte ziehen (Doppelklick: in die Mitte)"
              className={cn(
                'inline-flex cursor-grab items-center gap-1.5 rounded-full border px-2 py-0.5',
                c.kind === 'pc' ? 'border-sky-500/60' : 'border-red-500/60',
                c.id === selectedId && 'bg-accent/15 ring-1 ring-accent',
                c.hidden && 'border-dashed opacity-70',
              )}
            >
              {c.name}
            </button>
          ))}
          <Button size="sm" variant="ghost" onClick={placeAll}>
            Alle platzieren
          </Button>
        </div>
      )}

      <div
        ref={boxRef}
        className="relative min-h-0 flex-1 overflow-hidden bg-black/40"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault()
        }}
        onDrop={onDrop}
      >
        <svg
          role="application"
          aria-label="Kampfkarte"
          className={cn('size-full touch-none select-none', rulerTool ? 'cursor-crosshair' : pan ? 'cursor-grabbing' : 'cursor-grab')}
          onPointerDown={onBackgroundDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setHover(null)}
          onWheel={onWheel}
          onContextMenu={(e) => e.preventDefault()}
        >
          <defs>
            <pattern id="battle-grid" width={grid.size} height={grid.size} patternUnits="userSpaceOnUse" x={grid.offsetX} y={grid.offsetY}>
              <path d={`M ${grid.size} 0 L 0 0 0 ${grid.size}`} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={Math.max(1, grid.size / 40)} />
            </pattern>
          </defs>
          <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
            <image href={mediaUrl(map.media_id, 'original')} width={width} height={height} preserveAspectRatio="none" />
            {showGrid && (
              <rect x={grid.offsetX} y={grid.offsetY} width={gridW} height={gridH} fill="url(#battle-grid)" stroke="rgba(255,255,255,0.35)" strokeWidth={Math.max(1, grid.size / 40)} pointerEvents="none" />
            )}
            {hover && (rulerTool || drag) && (
              <rect {...cellOrigin(grid, hover)} width={grid.size} height={grid.size} fill="rgba(255,255,255,0.12)" pointerEvents="none" />
            )}
            {drag && dragToken && drag.moved && (
              <line
                x1={cellCenter(drag.start, squares(dragToken.size)).x}
                y1={cellCenter(drag.start, squares(dragToken.size)).y}
                x2={cellCenter(drag.cell, squares(dragToken.size)).x}
                y2={cellCenter(drag.cell, squares(dragToken.size)).y}
                stroke="var(--accent)"
                strokeWidth={grid.size / 12}
                strokeDasharray={`${grid.size / 5} ${grid.size / 8}`}
                pointerEvents="none"
              />
            )}
            {order.map((c) => {
              const ghost = drag?.id === c.id && drag.moved
              return (
                <g key={c.id}>
                  {ghost && <Token c={c} cell={{ col: c.col, row: c.row }} grid={grid} current={false} selected={false} faded />}
                  <Token
                    c={c}
                    cell={ghost ? drag.cell : { col: c.col, row: c.row }}
                    grid={grid}
                    current={combat.current_id === c.id}
                    selected={c.id === selectedId}
                    onPointerDown={(e) => onTokenDown(e, c)}
                  />
                </g>
              )
            })}
            {measure && (
              <MeasureLine grid={grid} from={measure.from} to={measure.to} />
            )}
          </g>
          {measure && !sameCell(measure.from, measure.to) && (
            <HudLabel
              {...toScreen(cellCenter(measure.to).x, cellOrigin(grid, measure.to).y)}
              text={formatMeters(meters(squaresBetween(measure.from, measure.to)))}
            />
          )}
          {hud && !measure && <HudLabel {...hud} text={hud.text} />}
        </svg>
        {rulerTool && (
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-black/70 px-2 py-1 text-xs text-white">
            Lineal: von Feld zu Feld ziehen · Esc beendet
          </div>
        )}
      </div>
    </div>
  )
}

function MeasureLine({ grid, from, to }: { grid: Grid; from: Cell; to: Cell }) {
  const a = cellOrigin(grid, from)
  const b = cellOrigin(grid, to)
  const h = grid.size / 2
  return (
    <g pointerEvents="none">
      <rect x={a.x} y={a.y} width={grid.size} height={grid.size} fill="rgba(250,204,21,0.25)" />
      <rect x={b.x} y={b.y} width={grid.size} height={grid.size} fill="rgba(250,204,21,0.25)" />
      <line x1={a.x + h} y1={a.y + h} x2={b.x + h} y2={b.y + h} stroke="rgb(250,204,21)" strokeWidth={grid.size / 14} strokeLinecap="round" />
    </g>
  )
}

function HudLabel({ x, y, text }: { x: number; y: number; text: string }) {
  const w = text.length * 7.5 + 14
  return (
    <g transform={`translate(${x} ${y - 12})`} pointerEvents="none" aria-live="polite">
      <rect x={-w / 2} y={-20} width={w} height={22} rx={5} fill="rgba(0,0,0,0.8)" />
      <text textAnchor="middle" y={-5} fill="white" fontSize={13} fontWeight={600} data-testid="battle-hud">
        {text}
      </text>
    </g>
  )
}

const KIND_COLOR: Record<string, string> = { pc: 'rgb(56,189,248)', npc: 'rgb(239,68,68)', other: 'rgb(245,158,11)' }

function hpColor(ratio: number) {
  if (ratio > 0.5) return 'rgb(34,197,94)'
  if (ratio > 0.25) return 'rgb(245,158,11)'
  return 'rgb(239,68,68)'
}

function Token({
  c,
  cell,
  grid,
  current,
  selected,
  faded,
  onPointerDown,
}: {
  c: Combatant
  cell: Cell
  grid: Grid
  current: boolean
  selected: boolean
  faded?: boolean
  onPointerDown?: (e: PointerEvent<SVGGElement>) => void
}) {
  const n = squares(c.size as Size)
  const s = n * grid.size
  const o = cellOrigin(grid, cell)
  const cx = o.x + s / 2
  const cy = o.y + s / 2
  const ring = Math.max(2, s * 0.06)
  const r = s / 2 - ring * 1.6
  const clip = `token-clip-${c.id}-${faded ? 'g' : 't'}`
  const max = c.hp_max ?? 0
  const cur = c.hp_current ?? max
  const ratio = max ? Math.max(0, Math.min(1, cur / max)) : null
  const down = defeated(c)
  const hpR = r + ring * 1.1
  const circumference = 2 * Math.PI * hpR
  const initials = c.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?'

  return (
    <g
      data-testid={faded ? undefined : `token-${c.id}`}
      data-col={cell.col}
      data-row={cell.row}
      opacity={faded ? 0.3 : c.hidden ? 0.55 : down ? 0.5 : 1}
      onPointerDown={onPointerDown}
      className={onPointerDown ? 'cursor-move' : undefined}
      pointerEvents={faded ? 'none' : undefined}
    >
      <title>{`${c.name}${c.hidden ? ' (verborgen)' : ''}${ratio !== null ? ` · ${cur}/${max} TP` : ''}`}</title>
      {current && <circle cx={cx} cy={cy} r={s / 2} fill="none" stroke="var(--accent)" strokeWidth={ring * 1.2} opacity={0.9} />}
      {selected && (
        <rect x={o.x + 1} y={o.y + 1} width={s - 2} height={s - 2} rx={s * 0.12} fill="none" stroke="white" strokeWidth={Math.max(1.5, ring * 0.6)} strokeDasharray={`${s / 10} ${s / 14}`} />
      )}
      <clipPath id={clip}>
        <circle cx={cx} cy={cy} r={r} />
      </clipPath>
      <circle cx={cx} cy={cy} r={r} fill="rgb(30,30,36)" />
      {c.portrait_media_id ? (
        <image href={mediaUrl(c.portrait_media_id, 'thumb')} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clipPath={`url(#${clip})`} preserveAspectRatio="xMidYMid slice" />
      ) : (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fill="white" fontSize={r * 0.8} fontWeight={700}>
          {initials}
        </text>
      )}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={KIND_COLOR[c.kind] ?? KIND_COLOR.other} strokeWidth={ring} strokeDasharray={c.hidden ? `${ring * 2} ${ring * 1.5}` : undefined} />
      {ratio !== null && (
        <circle
          cx={cx}
          cy={cy}
          r={hpR}
          fill="none"
          stroke={hpColor(ratio)}
          strokeWidth={ring * 0.6}
          strokeDasharray={`${circumference * ratio} ${circumference}`}
          transform={`rotate(-90 ${cx} ${cy})`}
          data-testid={faded ? undefined : `hp-${c.id}`}
        />
      )}
      {(c.conditions ?? []).slice(0, 4).map((id, i) => (
        <circle key={id} cx={o.x + s - ring * 2 - i * ring * 2.4} cy={o.y + ring * 2} r={ring} fill="rgb(168,85,247)" stroke="white" strokeWidth={ring * 0.3} />
      ))}
      {down && (
        <path d={`M ${cx - r * 0.6} ${cy - r * 0.6} L ${cx + r * 0.6} ${cy + r * 0.6} M ${cx + r * 0.6} ${cy - r * 0.6} L ${cx - r * 0.6} ${cy + r * 0.6}`} stroke="rgb(239,68,68)" strokeWidth={ring} />
      )}
      {(selected || current) && !faded && (
        <text x={cx} y={o.y + s + grid.size * 0.18} textAnchor="middle" fill="white" stroke="black" strokeWidth={grid.size * 0.05} paintOrder="stroke" fontSize={Math.max(10, grid.size * 0.26)} fontWeight={600} pointerEvents="none">
          {c.name}
        </text>
      )}
    </g>
  )
}
