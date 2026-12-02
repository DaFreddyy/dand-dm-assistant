import { Flag, Maximize2, Share2, Shield, Users, ZoomIn, ZoomOut } from 'lucide-react'
import { type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { mediaUrl } from '@/api/client'
import { type GraphEdge, type GraphEdgeKind, type GraphNode, type GraphNodeType, useRelationGraph } from '@/api/graph'
import { ATTITUDES } from '@/api/memory'
import { EmptyState } from '@/components/ListLayout'
import { Button } from '@/components/ui'
import { useTab } from '@/hooks/useTab'
import { forceLayout, initials, neighbours, type Point } from '@/lib/graph'
import { entityPath } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const WIDTH = 960
const HEIGHT = 640

const NODE_TYPES: Record<GraphNodeType, { label: string; icon: typeof Users; ring: string }> = {
  pc: { label: 'Spielercharaktere', icon: Shield, ring: 'stroke-sky-500' },
  npc: { label: 'NPCs', icon: Users, ring: 'stroke-muted' },
  faction: { label: 'Fraktionen', icon: Flag, ring: 'stroke-violet-500' },
}

const EDGE_KINDS: Record<GraphEdgeKind, { label: string; hint: string }> = {
  attitude: { label: 'Haltung', hint: 'aktuelle Haltung eines NPC zu einem Spielercharakter' },
  member: { label: 'Mitglied', hint: 'NPC gehört zur Fraktion' },
  met: { label: 'Begegnungen', hint: 'gemeinsam in einer Begegnung (dicker = öfter)' },
  mention: { label: 'Erwähnungen', hint: '@-Verweis im Text des einen auf den anderen' },
}

const EDGE_ORDER: Record<GraphEdgeKind, number> = { met: 0, mention: 1, member: 2, attitude: 3 }

const ATTITUDE_STROKE: Record<string, string> = {
  allied: 'stroke-emerald-500',
  friendly: 'stroke-lime-500',
  neutral: 'stroke-muted',
  suspicious: 'stroke-amber-500',
  hostile: 'stroke-danger',
}

function edgeClass(e: GraphEdge): string {
  switch (e.kind) {
    case 'attitude':
      return ATTITUDE_STROKE[e.attitude ?? 'neutral']
    case 'member':
      return 'stroke-violet-500'
    case 'met':
      return 'stroke-border'
    case 'mention':
      return 'stroke-sky-500/70'
  }
}

function edgeWidth(e: GraphEdge): number {
  if (e.kind === 'met') return Math.min(1 + e.count * 0.75, 6)
  if (e.kind === 'attitude') return 2.5
  return 1.5
}

/** Beziehungsgraph: SC, NPCs und Fraktionen mit Haltungen, Mitgliedschaften, Begegnungen, Erwähnungen. */
export function GraphPage() {
  useTab('Beziehungen')
  const cid = useApp((s) => s.campaignId)!
  const { data, isPending } = useRelationGraph(cid)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const focus = params.get('fokus')
  const [hiddenTypes, setHiddenTypes] = useState<GraphNodeType[]>([])
  const [hiddenKinds, setHiddenKinds] = useState<GraphEdgeKind[]>([])
  const [showInactive, setShowInactive] = useState(true)
  const [hover, setHover] = useState<string | null>(null)
  const [dragged, setDragged] = useState<Record<string, Point>>({})
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 })
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ key: string | null; startX: number; startY: number; moved: boolean } | null>(null)

  const nodes = useMemo(() => data?.nodes ?? [], [data])
  const edges = useMemo(() => data?.edges ?? [], [data])

  // Sichtbare Knoten/Kanten nach Filtern und Fokus
  const visible = useMemo(() => {
    let ns = nodes.filter((n) => !hiddenTypes.includes(n.type) && (showInactive || !n.inactive))
    let keys = new Set(ns.map((n) => n.key))
    let es = edges
      .filter((e) => !hiddenKinds.includes(e.kind) && keys.has(e.source) && keys.has(e.target))
      // Begegnungen zuunterst, Haltungen obenauf (sonst verdeckt die graue Linie die Farbe)
      .sort((a, b) => EDGE_ORDER[a.kind] - EDGE_ORDER[b.kind])
    if (focus && keys.has(focus)) {
      const near = neighbours(focus, es)
      ns = ns.filter((n) => near.has(n.key))
      keys = new Set(ns.map((n) => n.key))
      es = es.filter((e) => keys.has(e.source) && keys.has(e.target))
    }
    return { nodes: ns, edges: es }
  }, [nodes, edges, hiddenTypes, hiddenKinds, showInactive, focus])

  const layout = useMemo(
    () =>
      forceLayout(
        visible.nodes.map((n) => n.key),
        visible.edges.map((e) => ({ source: e.source, target: e.target, weight: e.count })),
        { width: WIDTH, height: HEIGHT },
      ),
    [visible],
  )
  const pos = (key: string): Point => dragged[key] ?? layout.get(key) ?? { x: WIDTH / 2, y: HEIGHT / 2 }

  const degree = useMemo(() => {
    const d = new Map<string, number>()
    for (const e of visible.edges) {
      d.set(e.source, (d.get(e.source) ?? 0) + 1)
      d.set(e.target, (d.get(e.target) ?? 0) + 1)
    }
    return d
  }, [visible.edges])

  const active = hover ?? focus
  const highlighted = active ? neighbours(active, visible.edges) : null
  const byKey = useMemo(() => new Map(nodes.map((n) => [n.key, n])), [nodes])
  const selected = focus ? byKey.get(focus) : undefined

  function svgPoint(clientX: number, clientY: number): Point {
    const rect = svgRef.current!.getBoundingClientRect()
    const sx = ((clientX - rect.left) / rect.width) * WIDTH
    const sy = ((clientY - rect.top) / rect.height) * HEIGHT
    return { x: (sx - view.x) / view.scale, y: (sy - view.y) / view.scale }
  }

  function onPointerDown(e: ReactPointerEvent, key: string | null) {
    e.stopPropagation()
    ;(e.target as Element).setPointerCapture?.(e.pointerId)
    drag.current = { key, startX: e.clientX, startY: e.clientY, moved: false }
  }

  function onPointerMove(e: ReactPointerEvent) {
    const d = drag.current
    if (!d) return
    if (Math.abs(e.clientX - d.startX) + Math.abs(e.clientY - d.startY) > 3) d.moved = true
    if (!d.moved) return
    if (d.key) {
      const key = d.key
      const p = svgPoint(e.clientX, e.clientY)
      setDragged((old) => ({ ...old, [key]: p }))
    } else {
      const rect = svgRef.current!.getBoundingClientRect()
      const fx = WIDTH / rect.width
      const fy = HEIGHT / rect.height
      setView((v) => ({ ...v, x: v.x + e.movementX * fx, y: v.y + e.movementY * fy }))
    }
  }

  function onPointerUp(key: string | null) {
    const d = drag.current
    drag.current = null
    if (d && !d.moved && key) selectNode(key)
    if (d && !d.moved && !key) selectNode(null)
  }

  function selectNode(key: string | null) {
    const next = new URLSearchParams(params)
    if (key) next.set('fokus', key)
    else next.delete('fokus')
    setParams(next, { replace: true })
  }

  function zoom(factor: number, center: Point = { x: WIDTH / 2, y: HEIGHT / 2 }) {
    setView((v) => {
      const scale = Math.min(4, Math.max(0.3, v.scale * factor))
      const f = scale / v.scale
      return { scale, x: center.x - (center.x - v.x) * f, y: center.y - (center.y - v.y) * f }
    })
  }

  function onWheel(e: WheelEvent) {
    const rect = svgRef.current!.getBoundingClientRect()
    zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, {
      x: ((e.clientX - rect.left) / rect.width) * WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * HEIGHT,
    })
  }

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value]
  }

  return (
    <div className="flex h-full flex-col gap-3 p-6">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-2xl font-semibold">Beziehungen</h1>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Knoten">
          {(Object.keys(NODE_TYPES) as GraphNodeType[]).map((t) => {
            const { label, icon: Icon } = NODE_TYPES[t]
            const on = !hiddenTypes.includes(t)
            return (
              <FilterButton key={t} on={on} onClick={() => setHiddenTypes((h) => toggle(h, t))}>
                <Icon className="size-3.5" /> {label}
              </FilterButton>
            )
          })}
          <FilterButton on={showInactive} onClick={() => setShowInactive((v) => !v)} title="Tote/verschwundene NPCs und ausgeschiedene SC">
            Ausgeschiedene
          </FilterButton>
        </div>
        <div className="flex flex-wrap gap-1" role="group" aria-label="Verbindungen">
          {(Object.keys(EDGE_KINDS) as GraphEdgeKind[]).map((k) => (
            <FilterButton key={k} on={!hiddenKinds.includes(k)} onClick={() => setHiddenKinds((h) => toggle(h, k))} title={EDGE_KINDS[k].hint}>
              {EDGE_KINDS[k].label}
            </FilterButton>
          ))}
        </div>
        <div className="flex gap-1" role="group" aria-label="Ansicht">
          <Button size="icon" onClick={() => zoom(1.25)} aria-label="Vergrößern" title="Vergrößern (Mausrad)">
            <ZoomIn className="size-4" />
          </Button>
          <Button size="icon" onClick={() => zoom(0.8)} aria-label="Verkleinern" title="Verkleinern (Mausrad)">
            <ZoomOut className="size-4" />
          </Button>
          <Button
            size="icon"
            onClick={() => {
              setView({ x: 0, y: 0, scale: 1 })
              setDragged({})
            }}
            aria-label="Ansicht zurücksetzen"
            title="Ansicht und verschobene Knoten zurücksetzen"
          >
            <Maximize2 className="size-4" />
          </Button>
        </div>
      </header>

      {!isPending && nodes.length === 0 ? (
        <EmptyState icon={<Share2 />} text="Noch keine Spielercharaktere, NPCs oder Fraktionen – hier entsteht das Beziehungsnetz." />
      ) : (
        <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-panel">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="size-full touch-none select-none"
            role="img"
            aria-label="Beziehungsgraph"
            onPointerDown={(e) => onPointerDown(e, null)}
            onPointerMove={onPointerMove}
            onPointerUp={() => onPointerUp(null)}
            onWheel={onWheel}
          >
            <defs>
              <clipPath id="graph-node-clip" clipPathUnits="objectBoundingBox">
                <circle cx="0.5" cy="0.5" r="0.5" />
              </clipPath>
              <marker id="graph-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" className="fill-sky-500/70" />
              </marker>
            </defs>
            <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
              {visible.edges.map((e, i) => {
                const a = pos(e.source)
                const b = pos(e.target)
                const dim = highlighted && !(highlighted.has(e.source) && highlighted.has(e.target) && (e.source === active || e.target === active))
                // Pfeilspitze nicht unter dem Knoten verstecken
                const r = radius(byKey.get(e.target), degree.get(e.target) ?? 0) + 3
                const len = Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1)
                const end = e.kind === 'mention' ? { x: b.x - ((b.x - a.x) / len) * r, y: b.y - ((b.y - a.y) / len) * r } : b
                return (
                  <line
                    key={`${e.kind}:${e.source}:${e.target}:${i}`}
                    x1={a.x}
                    y1={a.y}
                    x2={end.x}
                    y2={end.y}
                    strokeWidth={edgeWidth(e)}
                    strokeDasharray={e.kind === 'member' ? '6 4' : e.kind === 'mention' ? '2 4' : undefined}
                    markerEnd={e.kind === 'mention' ? 'url(#graph-arrow)' : undefined}
                    className={cn(edgeClass(e), 'transition-opacity', dim && 'opacity-15')}
                  >
                    <title>
                      {byKey.get(e.source)?.label} → {byKey.get(e.target)?.label}: {e.label ?? EDGE_KINDS[e.kind].label}
                    </title>
                  </line>
                )
              })}
              {visible.nodes.map((n) => {
                const p = pos(n.key)
                const r = radius(n, degree.get(n.key) ?? 0)
                const dim = highlighted && !highlighted.has(n.key)
                return (
                  <g
                    key={n.key}
                    transform={`translate(${p.x} ${p.y})`}
                    className={cn('cursor-pointer transition-opacity', dim && 'opacity-25', n.inactive && 'opacity-60')}
                    onPointerDown={(e) => onPointerDown(e, n.key)}
                    onPointerUp={(e) => {
                      e.stopPropagation()
                      onPointerUp(n.key)
                    }}
                    onPointerEnter={() => setHover(n.key)}
                    onPointerLeave={() => setHover(null)}
                    onDoubleClick={() => navigate(entityPath(n.type, n.id) ?? '/')}
                    role="button"
                    aria-label={n.label}
                  >
                    {n.group_attitude && (
                      <circle r={r + 5} className={cn('fill-none', ATTITUDE_STROKE[n.group_attitude])} strokeWidth={2} strokeDasharray="3 3">
                        <title>Haltung zur Gruppe: {ATTITUDES[n.group_attitude].label}</title>
                      </circle>
                    )}
                    <circle r={r} className={cn('fill-panel-2', NODE_TYPES[n.type].ring, n.key === focus && 'stroke-accent')} strokeWidth={n.key === focus ? 4 : 2.5} />
                    {n.portrait_media_id ? (
                      <image
                        href={mediaUrl(n.portrait_media_id, 'thumb')}
                        x={-r + 2}
                        y={-r + 2}
                        width={(r - 2) * 2}
                        height={(r - 2) * 2}
                        clipPath="url(#graph-node-clip)"
                        preserveAspectRatio="xMidYMid slice"
                      />
                    ) : (
                      <text textAnchor="middle" dominantBaseline="central" className="fill-fg text-[14px] font-semibold">
                        {initials(n.label)}
                      </text>
                    )}
                    <text y={r + 14} textAnchor="middle" className={cn('fill-fg text-[14px]', n.inactive && 'line-through')}>
                      {n.label}
                    </text>
                  </g>
                )
              })}
            </g>
          </svg>


          {selected && <NodeDetails node={selected} edges={visible.edges} byKey={byKey} onClose={() => selectNode(null)} />}
        </div>
      )}
      <Legend />
      <p className="text-xs text-muted">
        Klick zeigt nur die Nachbarschaft eines Knotens, Doppelklick öffnet ihn. Knoten lassen sich verschieben, Hintergrund ziehen
        verschiebt die Ansicht, Mausrad zoomt.
      </p>
    </div>
  )
}

function radius(node: GraphNode | undefined, degree: number): number {
  const base = node?.type === 'faction' ? 22 : node?.type === 'pc' ? 20 : 16
  return base + Math.min(degree, 10) * 1.2
}

function FilterButton({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: ReactNode; title?: string }) {
  return (
    <button
      aria-pressed={on}
      onClick={onClick}
      title={title}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs',
        on ? 'border-accent/60 bg-accent/10 text-fg' : 'border-border text-muted line-through',
      )}
    >
      {children}
    </button>
  )
}

function Legend() {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted" aria-label="Legende">
      <div className="flex items-center gap-2">
        <svg width="28" height="6">
          <line x1="0" y1="3" x2="28" y2="3" strokeWidth="2.5" className="stroke-emerald-500" />
        </svg>
        Haltung (grün verbündet … rot feindselig)
      </div>
      <div className="flex items-center gap-2">
        <svg width="28" height="6">
          <line x1="0" y1="3" x2="28" y2="3" strokeWidth="1.5" strokeDasharray="6 4" className="stroke-violet-500" />
        </svg>
        Mitglied einer Fraktion
      </div>
      <div className="flex items-center gap-2">
        <svg width="28" height="6">
          <line x1="0" y1="3" x2="28" y2="3" strokeWidth="3" className="stroke-border" />
        </svg>
        Begegnungen (dicker = öfter)
      </div>
      <div className="flex items-center gap-2">
        <svg width="28" height="6">
          <line x1="0" y1="3" x2="28" y2="3" strokeWidth="1.5" strokeDasharray="2 4" className="stroke-sky-500/70" />
        </svg>
        Erwähnung im Text
      </div>
    </div>
  )
}

function NodeDetails({
  node,
  edges,
  byKey,
  onClose,
}: {
  node: GraphNode
  edges: GraphEdge[]
  byKey: Map<string, GraphNode>
  onClose: () => void
}) {
  const related = edges
    .filter((e) => e.source === node.key || e.target === node.key)
    .map((e) => ({ edge: e, other: byKey.get(e.source === node.key ? e.target : e.source)!, outgoing: e.source === node.key }))
    .filter((r) => r.other)
  return (
    <aside className="absolute top-3 right-3 max-h-[70%] w-72 overflow-y-auto rounded-lg border border-border bg-panel p-3 shadow-lg" aria-label="Details">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{node.label}</div>
          {node.subtitle && <div className="text-xs text-muted">{node.subtitle}</div>}
        </div>
        <button onClick={onClose} className="text-xs text-muted hover:text-fg" aria-label="Fokus aufheben">
          ✕
        </button>
      </div>
      {node.group_attitude && (
        <div className="mt-2 text-xs">
          Haltung zur Gruppe:{' '}
          <span className={cn('rounded-full border px-1.5 py-0.5', ATTITUDES[node.group_attitude].className)}>
            {ATTITUDES[node.group_attitude].label}
          </span>
        </div>
      )}
      <ul className="mt-3 space-y-1 text-sm">
        {related.map(({ edge, other, outgoing }, i) => (
          <li key={i} className="flex items-baseline justify-between gap-2">
            <Link to={entityPath(other.type, other.id) ?? '#'} className="truncate hover:text-accent">
              {other.label}
            </Link>
            <span className="shrink-0 text-xs text-muted">
              {edge.kind === 'mention' ? (outgoing ? 'erwähnt' : 'erwähnt von') : (edge.label ?? EDGE_KINDS[edge.kind].label)}
            </span>
          </li>
        ))}
        {related.length === 0 && <li className="text-xs text-muted">Keine Verbindungen.</li>}
      </ul>
      <Link to={entityPath(node.type, node.id) ?? '#'} className="mt-3 inline-block text-sm text-accent hover:underline">
        Öffnen →
      </Link>
    </aside>
  )
}
