import { CloudSun, Crosshair, Flame, Swords, Grid3x3, Keyboard, Map as MapIcon, Maximize, Minus, Mountain, Plus, Ruler, Sun, Undo2 } from 'lucide-react'
import { MenuButton } from '@/components/MenuButton'
import { type DragEvent, Fragment, type PointerEvent, type ReactNode, type WheelEvent, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { mediaUrl } from '@/api/client'
import type { Combat, CombatArea, CombatAreaIn, Combatant } from '@/api/combat'
import type { Layout } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { LayoutLayer } from '@/components/mapkit/LayoutLayer'
import { addObject, addWall, edgeAt, eraseAt, paintCells, setWallKind, snapLine, wallMap } from '@/lib/mapkit/edit'
import { DEFAULT_TERRAIN_DRAFT, DOOR_TOAST, type TerrainDraft, toggledDoor } from '@/lib/mapkit/quick'
import { COVER_LABEL, coverBetween, coverCreatures, findPath, footprintCost, moveRules } from '@/lib/mapkit/rules'
import { levelLabel } from '@/lib/mapkit/floors'
import { effectReach, lightLevels, lightSources } from '@/lib/mapkit/vision'
import { OBJECT_BY_ID } from '@/lib/mapkit/catalog'
import { TerrainTools } from './TerrainTools'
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
  SQUARE_M,
  meters,
  movementLabel,
  occupiedCells,
  parseSpeed,
  sameCell,
  squares,
  squaresBetween,
  tokenDistance,
} from '@/lib/battle'
import {
  AREA_COLORS,
  AREA_SHAPES,
  type AreaGeometry,
  type AreaShape,
  affected,
  areaOutline,
  areaTitle,
  blockedCells,
  directionTo,
  isRound,
  snapHalf,
} from '@/lib/areas'
import { cn } from '@/lib/utils'
import { useActionDraft } from '@/stores/actionDraft'

export const DRAG_TYPE = 'application/x-dm-combatant'

type View = { x: number; y: number; scale: number }
type Drag = { id: number; start: Cell; cell: Cell; pointerId: number; moved: boolean }
type Pan = { pointerId: number; startX: number; startY: number; view: View }
type Measure = { from: Cell; to: Cell; pointerId: number }
type KeyMove = { id: number; start: Cell }
type Tool = 'select' | 'ruler' | 'area' | 'reveal' | 'terrain'

const AMBIENT_LABEL = { bright: 'hell', dim: 'dämmrig', dark: 'dunkel' } as const

/** Schatten für dämmrige (leicht) und dunkle Felder (kräftig) – zeilenweise zu Streifen zusammengefasst */
function LightShade({ levels, cols, cell, offsetX, offsetY }: { levels: Uint8Array; cols: number; cell: number; offsetX: number; offsetY: number }) {
  const paths = useMemo(() => {
    const out: [string, string] = ['', '']
    const rows = levels.length / cols
    for (let r = 0; r < rows; r++) {
      let c = 0
      while (c < cols) {
        const l = levels[r * cols + c]
        let end = c + 1
        while (end < cols && levels[r * cols + end] === l) end++
        if (l < 2) out[l] += `M${offsetX + c * cell} ${offsetY + r * cell}h${(end - c) * cell}v${cell}h${-(end - c) * cell}z`
        c = end
      }
    }
    return out
  }, [levels, cols, cell, offsetX, offsetY])
  return (
    <g pointerEvents="none" data-testid="light-shade">
      {paths[0] && <path d={paths[0]} fill="rgb(5,5,15)" opacity={0.6} />}
      {paths[1] && <path d={paths[1]} fill="rgb(5,5,15)" opacity={0.3} />}
    </g>
  )
}
type HistoryEntry = { id: number; from: Cell | null } | { layout: Layout }
type Point = { x: number; y: number }
type TerrainGesture = { kind: 'paint'; pointerId: number } | { kind: 'wall'; pointerId: number; from: Point; to: Point }
type AreaDraft = { shape: AreaShape; size_m: number; width_m: number; color: string; label: string; hidden: boolean }
type Placing = { origin_x: number; origin_y: number; direction: number; pointerId: number }
type RevealDrag = { from: Cell; to: Cell; pointerId: number }
export type RevealRect = { x1: number; y1: number; x2: number; y2: number }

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
  onShowLevel,
  tools,
  mapMenu,
  onAreaCreate,
  onAreaDelete,
  onReveal,
  layout,
  onLayoutChange,
  across = [],
}: {
  combat: Combat
  /** Figuren auf dem Stockwerk darüber/darunter, die man durch eine Öffnung (Galerie) sieht */
  across?: { c: Combatant; label: string }[]
  map: GameMap
  /** gebaute Karte (Kartenbau) statt Bild */
  layout?: Layout | null
  grid: Grid
  selectedId: number | null
  onSelect: (id: number | null) => void
  onMove: (id: number, cell: Cell | null) => void
  /** Stockwerk wechseln (Figur auf einer anderen Ebene angeklickt) */
  onShowLevel?: (level: number) => void
  /** weitere Knöpfe in der Werkzeugleiste (z. B. Nebel) */
  tools?: ReactNode
  /** zusätzliche Einträge im Menü „Karte“ (z. B. Kartenbau, alles verdecken) */
  mapMenu?: ReactNode
  onAreaCreate?: (area: CombatAreaIn) => void
  onAreaDelete?: (area: CombatArea) => void
  /** Rechteck aufdecken (normierte Bildkoordinaten 0..1) */
  onReveal?: (rect: RevealRect) => void
  /** gebaute Karte ändern (Tür öffnen, Gelände); message = kurze Rückmeldung */
  onLayoutChange?: (next: Layout, message?: string) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })
  const [drag, setDrag] = useState<Drag | null>(null)
  const [pan, setPan] = useState<Pan | null>(null)
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [tool, setToolState] = useState<Tool>('select')
  const rulerTool = tool === 'ruler'
  const [areaDraft, setAreaDraft] = useState<AreaDraft>({ shape: 'cone', size_m: 4.5, width_m: 1.5, color: AREA_COLORS[0].value, label: '', hidden: false })
  const [placing, setPlacing] = useState<Placing | null>(null)
  const [revealDrag, setRevealDrag] = useState<RevealDrag | null>(null)
  const [selectedAreaId, setSelectedAreaId] = useState<number | null>(null)
  const [hover, setHover] = useState<Cell | null>(null)
  const [showGrid, setShowGrid] = useState(true)
  const [keyMove, setKeyMove] = useState<KeyMove | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [terrainDraft, setTerrainDraft] = useState<TerrainDraft>(DEFAULT_TERRAIN_DRAFT)
  const [terrainGesture, setTerrainGesture] = useState<TerrainGesture | null>(null)
  const [hoverPoint, setHoverPoint] = useState<Point | null>(null)
  const rules = useMemo(() => (layout ? moveRules(layout) : null), [layout])
  const canEditLayout = !!layout && !!onLayoutChange
  const width = map.width ?? 1
  const height = map.height ?? 1
  // Stockwerke: nur Figuren und Bereiche der Ebene dieser Karte
  const mapLevel = map.level ?? 0
  const placedElsewhere = combat.combatants.filter((c) => c.col !== null && c.row !== null && (c.level ?? 0) !== mapLevel)
  const tokens = combat.combatants.filter((c) => c.col === null || c.row === null || (c.level ?? 0) === mapLevel)
  const selected = tokens.find((c) => c.id === selectedId) ?? null
  const unplaced = tokens.filter((c) => c.col === null || c.row === null)
  const areas = (combat.areas ?? []).filter((a) => (a.level ?? 0) === mapLevel)
  // Laufende Aktion (Tracker): Klick auf eine Figur = Ziel an/aus, Bereich wählt Betroffene vor
  const draft = useActionDraft((s) => s.draft)
  const actionDraft = draft?.combatId === combat.id && draft.actionId ? draft : null
  const toggleTarget = useActionDraft((s) => s.toggleTarget)
  const setActionTargets = useActionDraft((s) => s.setTargets)
  const [areaForAction, setAreaForAction] = useState(false)
  // Licht (gebaute Karte, dämmrig/dunkel): Lichtquellen der Karte und getragenes Licht
  const lightKey = tokens.filter((t) => t.light_m && t.col !== null).map((t) => `${t.col},${t.row},${t.size},${t.light_m}`).join(';')
  const lighting = useMemo(() => {
    if (!layout || (layout.data.ambient ?? 'bright') === 'bright') return null
    const carried = tokens
      .filter((t) => t.light_m && t.col !== null && t.row !== null)
      .map((t) => ({ col: t.col!, row: t.row!, size: squares(t.size), bright: t.light_m! / 1.5 }))
    return lightLevels(layout, lightSources(layout, carried))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, lightKey])
  /** Mausposition (Rastereinheiten) beim Platzieren eines Bereichs – Vorschau folgt der Maus */
  const [areaHover, setAreaHover] = useState<Point | null>(null)
  const actionActor = actionDraft ? (tokens.find((t) => t.id === actionDraft.actorId && t.col !== null && t.row !== null) ?? null) : null
  const actorCenter = actionActor ? { x: actionActor.col! + squares(actionActor.size) / 2, y: actionActor.row! + squares(actionActor.size) / 2 } : null
  const preset = areaForAction ? (actionDraft?.area ?? null) : null
  /** Ursprung und Richtung für den Bereich der Aktion: frei (Feuerball) oder vom Handelnden aus (Kegel „Selbst“) */
  function aimAt(g: Point): { origin_x: number; origin_y: number; direction: number } {
    if (preset?.self && actorCenter && !isRound(areaDraft.shape)) {
      const direction = directionTo(actorCenter.x, actorCenter.y, g.x, g.y)
      const r = squares(actionActor!.size) / 2
      const rad = (direction * Math.PI) / 180
      return { origin_x: snapHalf(actorCenter.x + Math.cos(rad) * r), origin_y: snapHalf(actorCenter.y + Math.sin(rad) * r), direction }
    }
    return { origin_x: snapHalf(g.x), origin_y: snapHalf(g.y), direction: 0 }
  }
  /** Ursprung außerhalb der Reichweite des Zaubers? (Abstand zum Rand des Handelnden) */
  const outOfRange = (o: { origin_x: number; origin_y: number }) =>
    !!preset?.range_m && !!actorCenter && meters(Math.max(0, Math.hypot(o.origin_x - actorCenter.x, o.origin_y - actorCenter.y) - squares(actionActor!.size) / 2)) > preset.range_m + 0.01

  function startActionArea() {
    const p = actionDraft?.area
    if (!p) return
    const shape = (AREA_SHAPES.some((x) => x.value === p.shape) ? p.shape : 'sphere') as AreaShape
    setAreaDraft((d) => ({ ...d, shape, size_m: p.size_m, color: p.color ?? d.color, label: p.label }))
    setToolState('area')
    setAreaForAction(true)
    setPlacing(null)
  }
  // Flächenzauber gewählt → gleich zielen: Bereich folgt der Maus, Klick setzt ihn
  const areaKey = actionDraft?.area && onAreaCreate ? `${actionDraft.actorId}:${actionDraft.actionId}` : null
  const [seenAreaKey, setSeenAreaKey] = useState<string | null>(null)
  if (areaKey !== seenAreaKey) {
    setSeenAreaKey(areaKey)
    if (areaKey) startActionArea()
    else if (areaForAction) {
      setAreaForAction(false)
      setToolState('select')
    }
  }

  function setTool(next: Tool) {
    setToolState((t) => (t === next ? 'select' : next))
    setAreaForAction(false)
    setMeasure(null)
    setPlacing(null)
    setRevealDrag(null)
    setTerrainGesture(null)
  }

  /** Kartenänderung mit Eintrag im Verlauf (Strg+Z) */
  function changeLayout(next: Layout, message?: string, record = true) {
    if (!layout || !onLayoutChange || next === layout) return
    if (record) setHistory((h) => [...h.slice(-49), { layout }])
    onLayoutChange(next, message)
  }

  function gridUnits(p: { x: number; y: number }) {
    return { x: (p.x - grid.offsetX) / grid.size, y: (p.y - grid.offsetY) / grid.size }
  }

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
    if ('layout' in last) onLayoutChange?.(last.layout, 'Kartenänderung zurückgenommen')
    else onMove(last.id, last.from)
    setKeyMove(null)
  }

  function onWheel(e: WheelEvent) {
    const rect = boxRef.current!.getBoundingClientRect()
    zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, { x: e.clientX - rect.left, y: e.clientY - rect.top })
  }

  function onBackgroundDown(e: PointerEvent<SVGSVGElement>) {
    const p = toImage(e.clientX, e.clientY)
    if (e.button === 0 && tool === 'terrain' && layout) {
      const g = gridUnits(p)
      const c = { col: Math.floor(g.x), row: Math.floor(g.y) }
      const inMap = c.col >= 0 && c.row >= 0 && c.col < layout.cols && c.row < layout.rows
      if (terrainDraft.mode === 'object' && inMap) {
        const def = OBJECT_BY_ID.get(terrainDraft.object)
        const at = { col: Math.round(g.x - (def?.w ?? 1) / 2), row: Math.round(g.y - (def?.h ?? 1) / 2) }
        changeLayout(addObject(layout, terrainDraft.object, at).layout, `${def?.label ?? 'Hindernis'} gesetzt`)
      } else if (terrainDraft.mode === 'erase') {
        changeLayout(eraseAt(layout, g))
      } else if (terrainDraft.mode === 'paint' && inMap) {
        changeLayout(paintCells(layout, [c], terrainDraft.terrain))
        setTerrainGesture({ kind: 'paint', pointerId: e.pointerId })
        e.currentTarget.setPointerCapture?.(e.pointerId)
      } else if (terrainDraft.mode === 'wall') {
        const from = { x: Math.max(0, Math.min(layout.cols, Math.round(g.x))), y: Math.max(0, Math.min(layout.rows, Math.round(g.y))) }
        setTerrainGesture({ kind: 'wall', pointerId: e.pointerId, from, to: from })
        e.currentTarget.setPointerCapture?.(e.pointerId)
      }
      return
    }
    if (e.button === 0 && tool === 'select' && hoverDoor) {
      const next = toggledDoor(hoverDoor.kind)
      if (next && layout) {
        changeLayout(setWallKind(layout, hoverDoor.key, next), DOOR_TOAST[hoverDoor.kind])
        return
      }
    }
    if (e.button === 0 && tool === 'area') {
      const g = gridUnits(p)
      const aim = aimAt(g)
      // Kegel/Linie vom Handelnden: Richtung steht schon, ein Klick genügt
      if (preset?.self && actorCenter && !isRound(areaDraft.shape)) {
        finishPlacing(aim)
        return
      }
      setPlacing({ ...aim, pointerId: e.pointerId })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
    if (e.button === 0 && tool === 'reveal') {
      const cell = cellAt(grid, p.x, p.y)
      setRevealDrag({ from: cell, to: cell, pointerId: e.pointerId })
      e.currentTarget.setPointerCapture?.(e.pointerId)
      return
    }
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
    if (e.button !== 0 || tool !== 'select') return
    e.stopPropagation()
    setSelectedAreaId(null)
    onSelect(c.id)
    const start = { col: c.col, row: c.row }
    setDrag({ id: c.id, start, cell: start, pointerId: e.pointerId, moved: false })
    ;(e.currentTarget.ownerSVGElement ?? e.currentTarget).setPointerCapture?.(e.pointerId)
  }

  function onPointerMove(e: PointerEvent<SVGSVGElement>) {
    const p = toImage(e.clientX, e.clientY)
    setHover(cellAt(grid, p.x, p.y))
    if (layout) setHoverPoint(gridUnits(p))
    if (tool === 'area') setAreaHover(gridUnits(p))
    if (terrainGesture && e.pointerId === terrainGesture.pointerId && layout) {
      const g = gridUnits(p)
      if (terrainGesture.kind === 'paint') {
        const c = { col: Math.floor(g.x), row: Math.floor(g.y) }
        // ein Strich = ein Schritt im Verlauf
        changeLayout(paintCells(layout, [c], terrainDraft.terrain), undefined, false)
      } else {
        const to = { x: Math.max(0, Math.min(layout.cols, Math.round(g.x))), y: Math.max(0, Math.min(layout.rows, Math.round(g.y))) }
        if (to.x !== terrainGesture.to.x || to.y !== terrainGesture.to.y) setTerrainGesture({ ...terrainGesture, to })
      }
      return
    }
    if (placing && e.pointerId === placing.pointerId) {
      const g = gridUnits(p)
      const direction = directionTo(placing.origin_x, placing.origin_y, g.x, g.y)
      if (direction !== placing.direction) setPlacing({ ...placing, direction })
    } else if (revealDrag && e.pointerId === revealDrag.pointerId) {
      const to = cellAt(grid, p.x, p.y)
      if (!sameCell(to, revealDrag.to)) setRevealDrag({ ...revealDrag, to })
    } else if (drag && e.pointerId === drag.pointerId) {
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

  /** Bereich setzen; bei einer laufenden Aktion werden alle Figuren darin Ziele (abwählbar) */
  function finishPlacing(geometry: { origin_x: number; origin_y: number; direction: number }) {
    if (areaForAction && actionDraft && tool === 'area') {
      const hit = affected(
        { ...geometry, shape: areaDraft.shape, size_m: areaDraft.size_m, width_m: areaDraft.width_m },
        tokens.map((t) => ({ ...t, size: t.size as Size })),
        layout ? effectReach(layout, geometry.origin_x, geometry.origin_y) : undefined,
      )
      setActionTargets([...hit])
      setAreaForAction(false)
    }
    onAreaCreate?.({
      ...geometry,
      shape: areaDraft.shape,
      size_m: areaDraft.size_m,
      width_m: areaDraft.width_m,
      color: areaDraft.color,
      label: areaDraft.label.trim() || null,
      hidden: areaDraft.hidden,
    })
    setPlacing(null)
    setAreaHover(null)
    setToolState('select')
  }

  function onPointerUp(e: PointerEvent<SVGSVGElement>) {
    if (terrainGesture && e.pointerId === terrainGesture.pointerId) {
      if (terrainGesture.kind === 'wall' && layout) changeLayout(addWall(layout, terrainGesture.from, terrainGesture.to), 'Wand gezogen')
      setTerrainGesture(null)
      return
    }
    if (placing && e.pointerId === placing.pointerId) {
      const { pointerId: _, ...geometry } = placing
      finishPlacing(geometry)
      return
    }
    if (revealDrag && e.pointerId === revealDrag.pointerId) {
      onReveal?.(revealRect(revealDrag.from, revealDrag.to))
      setRevealDrag(null)
      return
    }
    if (drag && e.pointerId === drag.pointerId) {
      if (drag.moved) {
        move(drag.id, drag.start, drag.cell)
        setKeyMove(null)
      } else if (actionDraft) toggleTarget(drag.id)
      setDrag(null)
    }
    if (measure && e.pointerId === measure.pointerId && !rulerTool) setMeasure(null)
    if (measure && e.pointerId === measure.pointerId && rulerTool) setMeasure({ ...measure, pointerId: -1 })
    if (pan && e.pointerId === pan.pointerId) {
      const still = Math.abs(e.clientX - pan.startX) + Math.abs(e.clientY - pan.startY) < 4
      if (still) {
        onSelect(null)
        setSelectedAreaId(null)
      }
      setPan(null)
    }
  }

  function revealRect(a: Cell, b: Cell): RevealRect {
    const tl = cellOrigin(grid, { col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) })
    const br = cellOrigin(grid, { col: Math.max(a.col, b.col) + 1, row: Math.max(a.row, b.row) + 1 })
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    return { x1: clamp(tl.x / width), y1: clamp(tl.y / height), x2: clamp(br.x / width), y2: clamp(br.y / height) }
  }

  function placeAt(id: number, cell: Cell) {
    const c = tokens.find((t) => t.id === id)
    if (!c) return
    const n = squares(c.size)
    const occupied = occupiedCells(tokens.filter((t) => t.id !== id))
    if (rules) for (let i = 0; i < rules.cost.length; i++) if (rules.cost[i] === Infinity) occupied.add(`${i % rules.cols}:${Math.floor(i / rules.cols)}`)
    const target = freeCellNear(grid, clampCell(grid, cell, n), occupied, n)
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

  /** Belegte Felder plus nicht betretbare Felder der gebauten Karte (Fels, Säulen …) */
  function blockedCells() {
    const occupied = occupiedCells(tokens)
    if (rules) for (let i = 0; i < rules.cost.length; i++) if (rules.cost[i] === Infinity) occupied.add(`${i % rules.cols}:${Math.floor(i / rules.cols)}`)
    return occupied
  }

  function placeAll() {
    const occupied = blockedCells()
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
      const s = { selected, drag, measure, tool, keyMove, history, placing, revealDrag, selectedAreaId }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!s.history.length) return
        e.preventDefault()
        undo()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        if (s.drag) setDrag(null)
        else if (terrainGesture) setTerrainGesture(null)
        else if (s.placing || s.revealDrag) {
          setPlacing(null)
          setRevealDrag(null)
        } else if (s.measure || s.tool !== 'select') {
          setMeasure(null)
          setToolState('select')
          setAreaForAction(false)
        } else if (s.selectedAreaId !== null) setSelectedAreaId(null)
        else onSelect(null)
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && s.selectedAreaId !== null) {
        const area = areas.find((a) => a.id === s.selectedAreaId)
        if (area) {
          e.preventDefault()
          onAreaDelete?.(area)
          setSelectedAreaId(null)
        }
        return
      }
      const letter = e.key.toLowerCase()
      if (letter === 'm' || (letter === 'b' && onAreaCreate) || (letter === 'n' && onReveal) || (letter === 'g' && canEditLayout)) {
        e.preventDefault()
        setTool(letter === 'm' ? 'ruler' : letter === 'b' ? 'area' : letter === 'g' ? 'terrain' : 'reveal')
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
  let hud: { x: number; y: number; text: string; warn?: boolean } | null = null
  let route: Cell[] | null = null
  let routeSize = 1
  /** Bewegung von a nach b – auf gebauten Karten über den günstigsten Weg (schwieriges Gelände, Wände) */
  const moveInfo = (c: Combatant, a: Cell, b: Cell) => {
    const n = squares(c.size)
    const speed = parseSpeed(c.speed)
    if (!rules) return { text: movementLabel(squaresBetween(a, b), speed), warn: false, path: null }
    if (footprintCost(rules, b, n) === Infinity) return { text: 'nicht betretbar', warn: true, path: null }
    const path = findPath(rules, a, b, n)
    if (!path) return { text: `kein Weg (Wand) · ${movementLabel(squaresBetween(a, b), speed)}`, warn: true, path: null }
    const over = speed !== null && meters(path.cost) > speed
    return { text: `${movementLabel(path.cost, speed)}${path.difficult ? ' · schwieriges Gelände' : ''}`, warn: over, path }
  }
  if (drag && dragToken && drag.moved) {
    const n = squares(dragToken.size)
    const p = toScreen(cellCenter(drag.cell, n).x, cellOrigin(grid, drag.cell).y)
    const info = moveInfo(dragToken, drag.start, drag.cell)
    hud = { ...p, text: info.text, warn: info.warn }
    route = info.path?.cells ?? null
    routeSize = n
  } else if (keyMove && selected && placed(selected) && selected.id === keyMove.id) {
    const cell = { col: selected.col, row: selected.row }
    const p = toScreen(cellCenter(cell, squares(selected.size)).x, cellOrigin(grid, cell).y)
    const info = moveInfo(selected, keyMove.start, cell)
    hud = { ...p, text: info.text, warn: info.warn }
  } else if (!measure && hover && selected && placed(selected) && !pan && tool === 'select') {
    const target = tokens.find((t) => t.id !== selected.id && placed(t) && hover.col >= t.col! && hover.col < t.col! + squares(t.size) && hover.row >= t.row! && hover.row < t.row! + squares(t.size))
    const d = target
      ? tokenDistance({ col: selected.col, row: selected.row }, squares(selected.size), { col: target.col!, row: target.row! }, squares(target.size))
      : tokenDistance({ col: selected.col, row: selected.row }, squares(selected.size), hover, 1)
    if (d > 0) {
      const o = cellOrigin(grid, hover)
      const p = toScreen(o.x + grid.size / 2, o.y)
      let text = formatMeters(meters(d))
      if (target && layout) {
        const cov = coverBetween(layout, { col: selected.col, row: selected.row }, squares(selected.size), { col: target.col!, row: target.row! }, squares(target.size), coverCreatures(tokens, selected, target))
        if (cov.cover !== 'none') text += ` · ${COVER_LABEL[cov.cover]}${cov.source && cov.source !== 'Wand' ? ` (${cov.source})` : ''}`
      }
      hud = { ...p, text }
    }
  }
  // Tür unter dem Mauszeiger (Auswahl-Werkzeug: Klick öffnet/schließt)
  const hoverEdge = layout && onLayoutChange && hoverPoint && tool === 'select' && !drag && !pan ? edgeAt(layout, hoverPoint, 0.22) : null
  const hoverDoorKind = hoverEdge ? wallMap(layout?.data.walls ?? []).get(hoverEdge) : undefined
  const hoverDoor = hoverEdge && toggledDoor(hoverDoorKind) ? { key: hoverEdge, kind: hoverDoorKind! } : null

  const placingArea: (AreaGeometry & { color: string }) | null = placing
    ? { shape: areaDraft.shape, origin_x: placing.origin_x, origin_y: placing.origin_y, direction: placing.direction, size_m: areaDraft.size_m, width_m: areaDraft.width_m, color: areaDraft.color }
    : null
  // Vorschau vor dem Klick (Bereich der Aktion folgt der Maus)
  const ghostArea: (AreaGeometry & { color: string }) | null =
    !placing && tool === 'area' && areaForAction && areaHover
      ? { shape: areaDraft.shape, ...aimAt(areaHover), size_m: areaDraft.size_m, width_m: areaDraft.width_m, color: areaDraft.color }
      : null
  const focusArea = placingArea ?? ghostArea ?? areas.find((a) => a.id === selectedAreaId) ?? null
  const focusOutOfRange = !!focusArea && (focusArea === placingArea || focusArea === ghostArea) && outOfRange(focusArea)
  const affectedIds = focusArea
    ? affected(
        focusArea,
        tokens.map((t) => ({ ...t, size: t.size as Size })),
        layout ? effectReach(layout, focusArea.origin_x, focusArea.origin_y) : undefined,
      )
    : new Set<number>()
  const revealPreview = revealDrag ? revealRect(revealDrag.from, revealDrag.to) : null

  const gridW = grid.cols * grid.size
  const gridH = grid.rows * grid.size
  const order = [...tokens].filter(placed).sort((a, b) => squares(b.size) - squares(a.size))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <Button size="sm" variant={rulerTool ? 'primary' : 'secondary'} onClick={() => setTool('ruler')} title="Lineal (M) – auch mit rechter Maustaste ziehen">
          <Ruler className="size-4" /> Lineal <Kbd>M</Kbd>
        </Button>
        {onAreaCreate && (
          <Button size="sm" variant={tool === 'area' ? 'primary' : 'secondary'} onClick={() => setTool('area')} title="Wirkungsbereich platzieren (B): klicken = Ursprung, ziehen = Richtung">
            <Flame className="size-4" /> Bereich <Kbd>B</Kbd>
          </Button>
        )}
        {onReveal && map.fog_enabled && (
          <Button size="sm" variant={tool === 'reveal' ? 'primary' : 'secondary'} onClick={() => setTool('reveal')} title="Nebel aufdecken (N): Rechteck über Felder ziehen">
            <CloudSun className="size-4" /> Aufdecken <Kbd>N</Kbd>
          </Button>
        )}
        {tools}
        {/* Seltenes zur Karte im Menü (Nutzbarkeit Phase 5) */}
        <MenuButton label="Karte" icon={<MapIcon className="size-4" />} align="left" title="Gelände, Licht, Raster, Kartenbau">
          {canEditLayout && (
            <Button variant={tool === 'terrain' ? 'primary' : 'ghost'} onClick={() => setTool('terrain')} title="Gelände ändern (G): Hindernisse, Wände, Untergrund">
              <Mountain className="size-4" /> Gelände ändern <Kbd>G</Kbd>
            </Button>
          )}
          {canEditLayout && layout && (
            <label data-keep-open className="flex items-center gap-2 px-3 py-1.5 text-sm" title="Umgebungslicht (Regeln 2024). Lichtquellen und Dunkelsicht zählen für „Sicht der SC“.">
              <Sun className="size-4" /> Licht
              <select
                aria-label="Umgebungslicht"
                value={layout.data.ambient ?? 'bright'}
                onChange={(e) =>
                  changeLayout({ ...layout, data: { ...layout.data, ambient: e.target.value as 'bright' | 'dim' | 'dark' } }, `Licht: ${AMBIENT_LABEL[e.target.value as 'bright']}`)
                }
                className="ml-auto h-8 rounded-md border border-border bg-panel px-1 text-xs text-fg"
              >
                {(['bright', 'dim', 'dark'] as const).map((a) => (
                  <option key={a} value={a}>
                    {AMBIENT_LABEL[a]}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button variant="ghost" onClick={() => setShowGrid((g) => !g)} aria-pressed={showGrid} title="Raster ein/aus">
            <Grid3x3 className="size-4" /> {showGrid ? 'Raster ausblenden' : 'Raster einblenden'}
          </Button>
          {mapMenu}
        </MenuButton>
        <Button size="sm" onClick={undo} disabled={!history.length} title="Letzte Bewegung oder Kartenänderung zurück (Strg+Z)">
          <Undo2 className="size-4" /> Zurück
        </Button>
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
          <MenuButton label="" icon={<Keyboard className="size-4" />} title="Tastenkürzel">
            <ShortcutHelp />
          </MenuButton>
        </div>
      </div>

      {actionDraft && (
        <div className="flex flex-wrap items-center gap-2 border-b border-danger/40 bg-danger/10 px-3 py-1.5 text-xs" data-testid="action-banner">
          <Swords className="size-3.5 text-danger" />
          <span>
            Aktion läuft{actionDraft.area ? `: ${actionDraft.area.label}` : ''} – Figur anklicken = Ziel an/aus ({actionDraft.targetIds.length} gewählt). Würfe im Tracker eintragen.
          </span>
          {actionDraft.area && onAreaCreate && (
            <Button
              size="sm"
              variant={areaForAction ? 'primary' : 'secondary'}
              onClick={startActionArea}
              title="Bereich der Aktion setzen: klicken = Ursprung, ziehen = Richtung. Alle Figuren darin werden Ziele (abwählbar)."
            >
              <Flame className="size-4" /> Bereich platzieren ({areaTitle({ shape: actionDraft.area.shape, size_m: actionDraft.area.size_m, origin_x: 0, origin_y: 0, direction: 0, width_m: 1.5 })})
            </Button>
          )}
        </div>
      )}
      {tool === 'area' && !areaForAction && <AreaOptions draft={areaDraft} onChange={setAreaDraft} />}
      {tool === 'terrain' && <TerrainTools draft={terrainDraft} onChange={setTerrainDraft} />}

      {placedElsewhere.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-1.5 text-xs" aria-label="Auf anderen Stockwerken">
          <span className="text-muted">Auf anderen Stockwerken:</span>
          {placedElsewhere.map((c) => (
            <button
              key={c.id}
              onClick={() => onShowLevel?.(c.level ?? 0)}
              title={`Stockwerk ${levelLabel(c.level ?? 0)} zeigen`}
              className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5', c.kind === 'pc' ? 'border-sky-500/60' : 'border-red-500/60', c.hidden && 'border-dashed opacity-70')}
            >
              {c.name} <span className="text-muted">{levelLabel(c.level ?? 0)}</span>
            </button>
          ))}
        </div>
      )}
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
          className={cn('size-full touch-none select-none', tool !== 'select' ? 'cursor-crosshair' : hoverDoor ? 'cursor-pointer' : pan ? 'cursor-grabbing' : 'cursor-grab')}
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
            {map.media_id ? (
              <image href={mediaUrl(map.media_id, 'original')} width={width} height={height} preserveAspectRatio="none" />
            ) : (
              <rect width={width} height={height} fill="rgb(20,18,16)" />
            )}
            {layout && <LayoutLayer layout={layout} cell={grid.size} offsetX={grid.offsetX} offsetY={grid.offsetY} dm />}
            {lighting && <LightShade levels={lighting} cols={layout!.cols} cell={grid.size} offsetX={grid.offsetX} offsetY={grid.offsetY} />}
            {showGrid && (
              <rect x={grid.offsetX} y={grid.offsetY} width={gridW} height={gridH} fill="url(#battle-grid)" stroke="rgba(255,255,255,0.35)" strokeWidth={Math.max(1, grid.size / 40)} pointerEvents="none" />
            )}
            {map.fog_enabled && <FogShade id={`fog-${map.id}`} width={width} height={height} reveals={map.reveals ?? []} />}
            {revealPreview && (
              <rect
                x={revealPreview.x1 * width}
                y={revealPreview.y1 * height}
                width={(revealPreview.x2 - revealPreview.x1) * width}
                height={(revealPreview.y2 - revealPreview.y1) * height}
                fill="rgba(253,224,71,0.15)"
                stroke="rgb(253,224,71)"
                strokeWidth={grid.size / 20}
                strokeDasharray={`${grid.size / 6} ${grid.size / 8}`}
                pointerEvents="none"
              />
            )}
            {areas.map((a) => (
              <AreaShapeView
                key={a.id}
                area={a}
                grid={grid}
                layout={layout}
                selected={a.id === selectedAreaId}
                onPointerDown={(e) => {
                  if (e.button !== 0 || tool !== 'select') return
                  e.stopPropagation()
                  setSelectedAreaId(a.id)
                }}
              />
            ))}
            {preset?.range_m && actorCenter && (placingArea || ghostArea) && (
              <circle
                data-testid="range-ring"
                cx={grid.offsetX + actorCenter.x * grid.size}
                cy={grid.offsetY + actorCenter.y * grid.size}
                r={(preset.range_m / SQUARE_M + squares(actionActor!.size) / 2) * grid.size}
                fill="none"
                stroke="var(--accent)"
                strokeDasharray="6 6"
                strokeWidth={2}
                pointerEvents="none"
              />
            )}
            {(placingArea ?? ghostArea) && <AreaShapeView area={(placingArea ?? ghostArea)!} grid={grid} layout={layout} selected preview />}
            {hover && (rulerTool || drag || tool === 'reveal') && (
              <rect {...cellOrigin(grid, hover)} width={grid.size} height={grid.size} fill="rgba(255,255,255,0.12)" pointerEvents="none" />
            )}
            {route && route.length > 1 && (
              <polyline
                points={route.map((c) => { const q = cellCenter(c, routeSize); return `${q.x},${q.y}` }).join(' ')}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={grid.size / 12}
                strokeLinejoin="round"
                strokeDasharray={`${grid.size / 5} ${grid.size / 8}`}
                pointerEvents="none"
                data-testid="move-path"
              />
            )}
            {drag && dragToken && drag.moved && !route && (
              <line
                x1={cellCenter(drag.start, squares(dragToken.size)).x}
                y1={cellCenter(drag.start, squares(dragToken.size)).y}
                x2={cellCenter(drag.cell, squares(dragToken.size)).x}
                y2={cellCenter(drag.cell, squares(dragToken.size)).y}
                stroke={hud?.warn ? 'rgb(248,113,113)' : 'var(--accent)'}
                strokeWidth={grid.size / 12}
                strokeDasharray={`${grid.size / 5} ${grid.size / 8}`}
                pointerEvents="none"
              />
            )}
            {hoverDoor && (
              <line
                {...(() => { const [x1, y1, x2, y2] = hoverDoor.key.split(',').map(Number); return { x1: grid.offsetX + x1 * grid.size, y1: grid.offsetY + y1 * grid.size, x2: grid.offsetX + x2 * grid.size, y2: grid.offsetY + y2 * grid.size } })()}
                stroke="rgb(250,204,21)"
                strokeWidth={grid.size * 0.26}
                strokeOpacity={0.55}
                strokeLinecap="round"
                pointerEvents="none"
              />
            )}
            {tool === 'terrain' && layout && <TerrainPreview draft={terrainDraft} gesture={terrainGesture} hover={hoverPoint} grid={grid} />}
            {across.map(({ c, label }) =>
              c.col !== null && c.row !== null ? (
                <Token
                  key={`across-${c.id}`}
                  c={c}
                  cell={{ col: c.col, row: c.row }}
                  grid={grid}
                  current={combat.current_id === c.id}
                  selected={c.id === selectedId}
                  targeted={!!actionDraft?.targetIds.includes(c.id)}
                  levelBadge={label}
                  onPointerDown={(e) => {
                    if (e.button !== 0 || tool !== 'select') return
                    e.stopPropagation()
                    if (actionDraft) toggleTarget(c.id)
                    else onSelect(c.id)
                  }}
                />
              ) : null,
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
                    hit={affectedIds.has(c.id)}
                    targeted={!!actionDraft?.targetIds.includes(c.id)}
                    acting={actionDraft?.actorId === c.id}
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
          {hud && !measure && !focusArea && <HudLabel {...hud} text={hud.text} warn={hud.warn} />}
          {hoverDoor && hoverPoint && !hud && (
            <HudLabel {...toScreen(grid.offsetX + hoverPoint.x * grid.size, grid.offsetY + hoverPoint.y * grid.size)} text={hoverDoor.kind === 'door_open' ? 'Klick: Tür schließen' : 'Klick: Tür öffnen'} />
          )}
          {focusArea && (
            <HudLabel
              {...toScreen(grid.offsetX + focusArea.origin_x * grid.size, grid.offsetY + focusArea.origin_y * grid.size)}
              warn={focusOutOfRange}
              text={`${areaTitle(focusArea)} · ${affectedIds.size} betroffen${focusOutOfRange ? ` · außer Reichweite (${formatMeters(preset!.range_m!)})` : ''}`}
            />
          )}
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

function HudLabel({ x, y, text, warn }: { x: number; y: number; text: string; warn?: boolean }) {
  const w = text.length * 7.5 + 14
  return (
    <g transform={`translate(${x} ${y - 12})`} pointerEvents="none" aria-live="polite">
      <rect x={-w / 2} y={-20} width={w} height={22} rx={5} fill={warn ? 'rgba(153,27,27,0.92)' : 'rgba(0,0,0,0.8)'} />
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
  hit,
  targeted,
  acting,
  levelBadge,
  onPointerDown,
}: {
  /** steht auf einem anderen Stockwerk, durch eine Öffnung sichtbar („↓ EG“) */
  levelBadge?: string
  /** Ziel der laufenden Aktion */
  targeted?: boolean
  /** handelt gerade (laufende Aktion) */
  acting?: boolean
  c: Combatant
  cell: Cell
  grid: Grid
  current: boolean
  selected: boolean
  faded?: boolean
  /** im gewählten Wirkungsbereich */
  hit?: boolean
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
      data-testid={faded ? undefined : levelBadge ? `across-${c.id}` : `token-${c.id}`}
      data-col={cell.col}
      data-row={cell.row}
      opacity={faded ? 0.3 : levelBadge ? 0.7 : c.hidden ? 0.55 : down ? 0.5 : 1}
      onPointerDown={onPointerDown}
      className={onPointerDown ? (levelBadge ? 'cursor-pointer' : 'cursor-move') : undefined}
      pointerEvents={faded ? 'none' : undefined}
    >
      <title>{`${c.name}${levelBadge ? ` (${levelBadge}, durch die Öffnung sichtbar)` : ''}${c.hidden ? ' (verborgen)' : ''}${ratio !== null ? ` · ${cur}/${max} TP` : ''}`}</title>
      {current && <circle cx={cx} cy={cy} r={s / 2} fill="none" stroke="var(--accent)" strokeWidth={ring * 1.2} opacity={0.9} />}
      {acting && <circle cx={cx} cy={cy} r={s / 2 + ring} fill="none" stroke="var(--accent)" strokeWidth={ring * 0.8} strokeDasharray={`${ring * 2} ${ring}`} data-testid={`acting-${c.id}`} />}
      {targeted && (
        <g pointerEvents="none" data-testid={`target-${c.id}`}>
          <circle cx={cx} cy={cy} r={s / 2 - ring * 0.2} fill="rgba(220,38,38,0.18)" stroke="rgb(220,38,38)" strokeWidth={ring * 1.1} />
          {[0, 90, 180, 270].map((deg) => {
            const rad = (deg * Math.PI) / 180
            const r1 = s / 2 - ring * 2.2
            const r2 = s / 2 + ring * 1.2
            return <line key={deg} x1={cx + Math.cos(rad) * r1} y1={cy + Math.sin(rad) * r1} x2={cx + Math.cos(rad) * r2} y2={cy + Math.sin(rad) * r2} stroke="rgb(220,38,38)" strokeWidth={ring * 0.9} strokeLinecap="round" />
          })}
        </g>
      )}
      {hit && <circle cx={cx} cy={cy} r={s / 2 - ring * 0.2} fill="rgba(250,204,21,0.25)" stroke="rgb(250,204,21)" strokeWidth={ring} data-testid={`hit-${c.id}`} />}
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
      {levelBadge && (
        <g pointerEvents="none">
          <rect x={o.x + s / 2 - grid.size * 0.36} y={o.y - grid.size * 0.12} width={grid.size * 0.72} height={grid.size * 0.3} rx={grid.size * 0.08} fill="rgba(15,23,42,0.9)" stroke="rgb(148,163,184)" strokeWidth={1} />
          <text x={o.x + s / 2} y={o.y + grid.size * 0.03} textAnchor="middle" dominantBaseline="central" fill="white" fontSize={Math.max(9, grid.size * 0.2)} fontWeight={700}>
            {levelBadge}
          </text>
        </g>
      )}
      {(selected || current) && !faded && (
        <text x={cx} y={o.y + s + grid.size * 0.18} textAnchor="middle" fill="white" stroke="black" strokeWidth={grid.size * 0.05} paintOrder="stroke" fontSize={Math.max(10, grid.size * 0.26)} fontWeight={600} pointerEvents="none">
          {c.name}
        </text>
      )}
    </g>
  )
}

function AreaOptions({ draft, onChange }: { draft: AreaDraft; onChange: (d: AreaDraft) => void }) {
  const info = AREA_SHAPES.find((s) => s.value === draft.shape)!
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 text-xs" aria-label="Wirkungsbereich">
      <div className="flex rounded-md border border-border" role="radiogroup" aria-label="Form">
        {AREA_SHAPES.map((s) => (
          <button
            key={s.value}
            role="radio"
            aria-checked={draft.shape === s.value}
            onClick={() => onChange({ ...draft, shape: s.value, size_m: s.defaultM })}
            className={cn('px-2 py-1 first:rounded-l-md last:rounded-r-md', draft.shape === s.value ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}
          >
            {s.label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-1 text-muted">
        {info.sizeLabel}
        <input
          type="number"
          aria-label={`${info.sizeLabel} in Metern`}
          min={1.5}
          step={1.5}
          value={draft.size_m}
          onChange={(e) => {
            const v = Number.parseFloat(e.target.value)
            if (v > 0) onChange({ ...draft, size_m: v })
          }}
          className="h-7 w-16 rounded border border-border bg-panel px-1 text-fg"
        />
        m
      </label>
      {draft.shape === 'line' && (
        <label className="flex items-center gap-1 text-muted">
          Breite
          <input
            type="number"
            aria-label="Breite in Metern"
            min={1.5}
            step={1.5}
            value={draft.width_m}
            onChange={(e) => {
              const v = Number.parseFloat(e.target.value)
              if (v > 0) onChange({ ...draft, width_m: v })
            }}
            className="h-7 w-14 rounded border border-border bg-panel px-1 text-fg"
          />
          m
        </label>
      )}
      <div className="flex gap-1" role="radiogroup" aria-label="Farbe">
        {AREA_COLORS.map((c) => (
          <button
            key={c.value}
            role="radio"
            aria-checked={draft.color === c.value}
            aria-label={c.label}
            title={c.label}
            onClick={() => onChange({ ...draft, color: c.value })}
            className={cn('size-5 rounded-full border-2', draft.color === c.value ? 'border-white' : 'border-transparent')}
            style={{ background: c.value }}
          />
        ))}
      </div>
      <input
        aria-label="Name des Bereichs"
        placeholder="Name (optional)"
        value={draft.label}
        maxLength={100}
        onChange={(e) => onChange({ ...draft, label: e.target.value })}
        className="h-7 w-36 rounded border border-border bg-panel px-1.5 text-fg"
      />
      <label className="flex items-center gap-1 text-muted">
        <input type="checkbox" checked={draft.hidden} onChange={(e) => onChange({ ...draft, hidden: e.target.checked })} />
        nur für mich
      </label>
      <span className="text-muted">Klicken = Ursprung{isRound(draft.shape) ? '' : ', ziehen = Richtung'} · Esc bricht ab</span>
    </div>
  )
}

export function AreaShapeView({
  area,
  grid,
  layout,
  selected,
  preview,
  onPointerDown,
}: {
  area: AreaGeometry & { color?: string | null; hidden?: boolean; label?: string | null }
  grid: Pick<Grid, 'size' | 'offsetX' | 'offsetY'>
  /** gebaute Karte: Felder hinter Wänden werden ausgespart */
  layout?: Layout | null
  selected?: boolean
  preview?: boolean
  onPointerDown?: (e: PointerEvent<SVGElement>) => void
}) {
  const color = area.color || AREA_COLORS[0].value
  const outline = areaOutline(area, grid)
  const maskId = `area-mask-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const blocked = layout ? blockedCells(area, effectReach(layout, area.origin_x, area.origin_y), layout.cols, layout.rows) : []
  const common = {
    fill: color,
    fillOpacity: preview ? 0.3 : 0.22,
    stroke: color,
    strokeWidth: Math.max(1.5, grid.size / (selected ? 14 : 24)),
    strokeDasharray: area.hidden ? `${grid.size / 6} ${grid.size / 8}` : undefined,
    onPointerDown,
    pointerEvents: preview ? ('none' as const) : undefined,
    className: onPointerDown ? 'cursor-pointer' : undefined,
    'data-testid': preview ? 'area-preview' : 'area',
    mask: blocked.length ? `url(#${maskId})` : undefined,
  }
  return (
    <g>
      {blocked.length > 0 && (
        <mask id={maskId} maskUnits="userSpaceOnUse" data-testid="area-mask">
          <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="white" />
          {blocked.map((b) => (
            <rect key={`${b.col},${b.row}`} x={grid.offsetX + b.col * grid.size} y={grid.offsetY + b.row * grid.size} width={grid.size} height={grid.size} fill="black" />
          ))}
        </mask>
      )}
      <title>{areaTitle(area)}{area.hidden ? ' (nur für dich)' : ''}</title>
      {outline.kind === 'circle' ? <circle cx={outline.cx} cy={outline.cy} r={outline.r} {...common} /> : <polygon points={outline.points} {...common} />}
      <circle cx={grid.offsetX + area.origin_x * grid.size} cy={grid.offsetY + area.origin_y * grid.size} r={grid.size / 12} fill={color} pointerEvents="none" />
    </g>
  )
}

/** DM-Ansicht des Nebels: alles außer den aufgedeckten Rechtecken leicht abdunkeln. */
function FogShade({ id, width, height, reveals }: { id: string; width: number; height: number; reveals: RevealRect[] }) {
  return (
    <g pointerEvents="none" data-testid="fog-shade">
      <mask id={id}>
        <rect width={width} height={height} fill="white" />
        {reveals.map((r, i) => (
          <rect key={i} x={r.x1 * width} y={r.y1 * height} width={(r.x2 - r.x1) * width} height={(r.y2 - r.y1) * height} fill="black" />
        ))}
      </mask>
      <rect width={width} height={height} fill="black" opacity={0.45} mask={`url(#${id})`} />
    </g>
  )
}

function TerrainPreview({ draft, gesture, hover, grid }: { draft: TerrainDraft; gesture: TerrainGesture | null; hover: Point | null; grid: Grid }) {
  const px = (v: number) => v * grid.size
  if (gesture?.kind === 'wall') {
    const end = snapLine(gesture.from, gesture.to)
    return <line x1={grid.offsetX + px(gesture.from.x)} y1={grid.offsetY + px(gesture.from.y)} x2={grid.offsetX + px(end.x)} y2={grid.offsetY + px(end.y)} stroke="rgb(250,204,21)" strokeWidth={grid.size * 0.2} strokeLinecap="round" opacity={0.8} pointerEvents="none" />
  }
  if (!hover) return null
  if (draft.mode === 'wall') return <circle cx={grid.offsetX + px(Math.round(hover.x))} cy={grid.offsetY + px(Math.round(hover.y))} r={grid.size * 0.12} fill="rgb(250,204,21)" pointerEvents="none" />
  if (draft.mode === 'object') {
    const def = OBJECT_BY_ID.get(draft.object)
    const w = def?.w ?? 1
    const h = def?.h ?? 1
    const col = Math.round(hover.x - w / 2)
    const row = Math.round(hover.y - h / 2)
    const ghost: Layout = { cols: grid.cols, rows: grid.rows, data: { objects: [{ id: 'ghost', type: draft.object, col, row, w, h, rot: 0 }] } }
    return (
      <g opacity={0.6} pointerEvents="none">
        <LayoutLayer layout={ghost} cell={grid.size} offsetX={grid.offsetX} offsetY={grid.offsetY} dm />
      </g>
    )
  }
  const c = { col: Math.floor(hover.x), row: Math.floor(hover.y) }
  return <rect x={grid.offsetX + px(c.col)} y={grid.offsetY + px(c.row)} width={grid.size} height={grid.size} fill={draft.mode === 'erase' ? 'rgba(248,113,113,0.3)' : 'rgba(255,255,255,0.18)'} stroke="white" strokeOpacity={0.6} strokeWidth={grid.size / 30} pointerEvents="none" />
}

const SHORTCUTS: [string, string][] = [
  ['M', 'Lineal (auch rechte Maustaste ziehen)'],
  ['B', 'Wirkungsbereich'],
  ['N', 'Nebel aufdecken'],
  ['G', 'Gelände ändern'],
  ['Pfeiltasten', 'Figur bewegen (Umschalt = 2 Felder)'],
  ['Strg+Z', 'Zurück'],
  ['Mausrad', 'Zoomen'],
  ['Alt+→ / Alt+←', 'Nächster / voriger Zug'],
  ['Alt+K', 'Zum Spieltisch'],
  ['Alt+B', 'Schwarzbild'],
  ['F9', 'Spieleransicht'],
]

/** Tastenkürzel der Kampfkarte auf einen Blick */
function ShortcutHelp() {
  return (
    <div data-keep-open className="w-72 p-2 text-sm" data-testid="shortcut-help">
      <div className="mb-1 text-[11px] font-semibold tracking-wide text-muted uppercase">Tastenkürzel</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        {SHORTCUTS.map(([k, v]) => (
          <Fragment key={k}>
            <dt>
              <Kbd>{k}</Kbd>
            </dt>
            <dd className="text-muted">{v}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  )
}
