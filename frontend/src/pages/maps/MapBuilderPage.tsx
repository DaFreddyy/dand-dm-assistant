import {
  ImageDown,
  ArrowLeft,
  BoxSelect,
  BrickWall,
  Copy,
  DoorOpen,
  Eraser,
  Hand,
  Maximize,
  Minus,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scaling,
  Search,
  Stamp,
  Square,
  SquareDashed,
  Swords,
  Trash2,
  Type,
  Undo2,
  Warehouse,
} from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { openAssetFolder, useAssetSettings, useAssets } from '@/api/assets'
import { api, mediaUrl, unwrap } from '@/api/client'
import { type Layout, type LayoutIO, useCreateStamp, useDeleteStamp, useDuplicateMap, useMapFloors, useMapLayout, useMapStamps, useRestoreStamp } from '@/api/mapkit'
import { type GameMap, useMap, useUpdateMap } from '@/api/world'
import { MapImageDialog } from '@/components/mapkit/MapImageDialog'
import { BuilderCanvas, type BuilderCanvasHandle, type BuilderTool } from '@/components/mapkit/BuilderCanvas'
import { Button, Input, Kbd, Label, Modal } from '@/components/ui'
import { type SaveStatus, useLayoutEditor } from '@/hooks/useLayoutEditor'
import { useTab } from '@/hooks/useTab'
import {
  OBJECTS,
  OBJECT_BY_ID,
  OBJECT_CATEGORIES,
  TERRAINS,
  TERRAIN_BY_ID,
  TERRAIN_CATEGORIES,
  WALL_KINDS,
  type WallKind,
  effectSummary,
} from '@/lib/mapkit/catalog'
import {
  MAX_CELLS,
  type Region,
  addObject,
  clearRegion,
  duplicateObjects,
  extractRegion,
  removeLabels,
  removeObjects,
  removeWalls,
  resize,
  rotateObjects,
  updateLabel,
  updateObjects,
} from '@/lib/mapkit/edit'
import { OBJECT_ART } from '@/lib/mapkit/objectArt'
import { BUILTIN_STAMPS } from '@/lib/mapkit/stamps'
import { MAP_TEMPLATES, TEMPLATE_CATEGORIES } from '@/lib/mapkit/templates'
import { FloorBar } from '@/components/mapkit/FloorBar'
import { FloorLinks } from '@/components/mapkit/FloorLinks'
import { levelLabel } from '@/lib/mapkit/floors'
import { LayoutLayer } from '@/components/mapkit/LayoutLayer'
import { useApp } from '@/stores/app'
import { cn } from '@/lib/utils'
import { useToasts } from '@/stores/toast'

const CELL = 70

const TOOLS: { key: BuilderTool; label: string; key_: string; icon: typeof Hand; hint: string }[] = [
  { key: 'select', label: 'Auswahl', key_: 'V', icon: MousePointer2, hint: 'Objekte, Wände, Beschriftungen wählen und ziehen · Umschalt = mehrere · leere Fläche ziehen = verschieben' },
  { key: 'brush', label: 'Pinsel', key_: 'P', icon: Paintbrush, hint: 'Untergrund malen · [ ] = Pinselgröße' },
  { key: 'rect', label: 'Fläche', key_: 'R', icon: Square, hint: 'Rechteck mit Untergrund füllen' },
  { key: 'fill', label: 'Füllen', key_: 'F', icon: PaintBucket, hint: 'Zusammenhängende Fläche füllen' },
  { key: 'room', label: 'Raum', key_: 'O', icon: Warehouse, hint: 'Rechteck ziehen: Boden + Wände rundum' },
  { key: 'wall', label: 'Wand', key_: 'W', icon: BrickWall, hint: 'Von Rasterpunkt zu Rasterpunkt ziehen (gerade oder 45°)' },
  { key: 'door', label: 'Tür', key_: 'D', icon: DoorOpen, hint: 'Auf eine Kante klicken · nochmal klicken = Art weiterschalten' },
  { key: 'object', label: 'Gegenstand', key_: 'G', icon: SquareDashed, hint: 'Klicken = platzieren · Q/E = drehen' },
  { key: 'label', label: 'Text', key_: 'T', icon: Type, hint: 'Beschriftung setzen (standardmäßig nur für dich)' },
  { key: 'erase', label: 'Radierer', key_: 'X', icon: Eraser, hint: 'Wand an der Kante, sonst Text, Gegenstand, Untergrund entfernen' },
  { key: 'region', label: 'Ausschnitt', key_: 'A', icon: BoxSelect, hint: 'Rechteck ziehen · Strg+C kopieren, Strg+X ausschneiden, Entf leeren, als Baustein speichern' },
  { key: 'stamp', label: 'Baustein', key_: 'B', icon: Stamp, hint: 'Baustein wählen und auf die Karte klicken · Strg+V setzt die Zwischenablage' },
]

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

export function MapBuilderPage() {
  const id = Number(useParams().id)
  const { data: map, isError } = useMap(id)
  const { data: layout, isError: layoutError } = useMapLayout(id, !!map?.has_layout)
  if (isError) return <div className="p-8 text-muted">Karte nicht gefunden.</div>
  if (map && !map.has_layout)
    return <div className="p-8 text-muted">Diese Karte ist ein hochgeladenes Bild. Um Wände und Gegenstände darüberzulegen, öffne die Karte und wähle „Layout anlegen und Kartenbau öffnen“.</div>
  if (layoutError) return <div className="p-8 text-muted">Karte konnte nicht geladen werden.</div>
  if (!map || !layout) return null
  return <Builder key={map.id} map={map} initial={layout} />
}

function Builder({ map, initial }: { map: GameMap; initial: LayoutIO }) {
  useTab(`${map.name} – Kartenbau`)
  const editor = useLayoutEditor(map.id, initial)
  const { layout, apply } = editor
  const canvas = useRef<BuilderCanvasHandle>(null)
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)
  const duplicate = useDuplicateMap()
  const [tool, setTool] = useState<BuilderTool>(initial.data.terrain?.some((t) => t >= 0) ? 'select' : 'room')
  const [brushSize, setBrushSize] = useState(1)
  const [terrain, setTerrain] = useState<string>(initial.data.palette?.[0] ?? 'stone_floor')
  const [wallKind, setWallKind] = useState<WallKind>('door')
  const [objectType, setObjectType] = useState<string>('crate')
  const [objectRot, setObjectRot] = useState(0)
  const [selection, setSelection] = useState<Set<string>>(new Set())
  const [imageOpen, setImageOpen] = useState(false)
  const [resizeOpen, setResizeOpen] = useState(false)
  // Stockwerk darunter zum Abpausen
  const { data: floors = [] } = useMapFloors(map.id)
  const below = floors.find((f) => f.level === (map.level ?? 0) - 1) ?? null
  const [underlayOn, setUnderlayOn] = useState(false)
  const { data: underlay } = useMapLayout(below?.id, underlayOn)
  const labelInput = useRef<HTMLInputElement>(null)
  const [region, setRegion] = useState<Region | null>(null)
  const [clipboard, setClipboard] = useState<Layout | null>(null)
  const [stamp, setStamp] = useState<{ key: string; layout: Layout } | null>(null)

  function copyRegion(cut = false) {
    if (!region) return
    const part = extractRegion(layout, region)
    setClipboard(part)
    setStamp({ key: 'clipboard', layout: part })
    if (cut) apply((l) => clearRegion(l, region))
    toast(cut ? 'Ausgeschnitten – mit dem Baustein-Werkzeug (B) einsetzen' : 'Kopiert – mit dem Baustein-Werkzeug (B) einsetzen')
  }

  const objects = layout.data.objects ?? []
  const labels = layout.data.labels ?? []
  const selObjects = objects.filter((o) => selection.has(o.id))
  const selLabel = labels.find((l) => selection.has(l.id)) ?? null
  const selWalls = (layout.data.walls ?? []).filter((w) => selection.has(w.id))

  function deleteSelection() {
    if (!selection.size) return
    apply((l) => removeLabels(removeWalls(removeObjects(l, selection), selection), selection))
    setSelection(new Set())
  }

  function rotate(dir: 1 | -1) {
    if (selObjects.length) apply((l) => rotateObjects(l, selection, dir))
    else if (tool === 'object') setObjectRot((r) => (((r + dir * 90) % 360) + 360) % 360)
  }

  // Tastatur
  const state = { tool, selection, selObjects, brushSize, region, clipboard }
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('dialog[open]')) return
      const s = stateRef.current
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (k === 'z' && !e.shiftKey) editor.undo()
        else if (k === 'y' || (k === 'z' && e.shiftKey)) editor.redo()
        else if (k === 'd' && s.selObjects.length) {
          const r = duplicateObjects(layout, s.selection)
          apply(() => r.layout)
          setSelection(r.ids)
        } else if (k === 's') void editor.save()
        else if ((k === 'c' || k === 'x') && s.region) copyRegion(k === 'x')
        else if (k === 'v' && s.clipboard) {
          setStamp({ key: 'clipboard', layout: s.clipboard })
          setTool('stamp')
        } else return
        e.preventDefault()
        return
      }
      if (e.altKey) return
      if (k === 'delete' || k === 'backspace') {
        e.preventDefault()
        if (s.tool === 'region' && s.region) {
          const r = s.region
          apply((l) => clearRegion(l, r))
        } else deleteSelection()
        return
      }
      if (k === 'escape') {
        setSelection(new Set())
        setRegion(null)
        setTool('select')
        return
      }
      if (k === 'q' || k === 'e') {
        e.preventDefault()
        rotate(k === 'e' ? 1 : -1)
        return
      }
      if (k === '[' || k === ']') {
        setBrushSize((b) => Math.max(1, Math.min(9, b + (k === ']' ? 2 : -2))))
        return
      }
      const t = TOOLS.find((x) => x.key_.toLowerCase() === k)
      if (t) {
        e.preventDefault()
        setTool(t.key)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function copyMap() {
    await editor.save()
    const copy = await duplicate.mutateAsync(map.id)
    toast(`Kopie „${copy.name}“ angelegt`)
    navigate(`/karten/${copy.id}/bauen`)
  }

  async function reloadAfterConflict() {
    const fresh = unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: map.id } } }))
    editor.reload(fresh)
  }

  const activeTool = TOOLS.find((t) => t.key === tool)!

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <Link to={`/karten/${map.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg" title="Zur Kartenansicht">
          <ArrowLeft className="size-4" />
        </Link>
        <MapName map={map} />
        <SaveBadge status={editor.status} />
        <div className="ml-2 flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={editor.undo} disabled={!editor.canUndo} aria-label="Rückgängig" title="Rückgängig (Strg+Z)">
            <Undo2 className="size-4" />
          </Button>
          <Button size="icon" variant="ghost" onClick={editor.redo} disabled={!editor.canRedo} aria-label="Wiederholen" title="Wiederholen (Strg+Y)">
            <Redo2 className="size-4" />
          </Button>
        </div>
        <Button size="sm" onClick={() => setResizeOpen(true)} title="Kartengröße ändern">
          <Scaling className="size-4" /> {layout.cols} × {layout.rows} Felder
        </Button>
        <span className="text-xs text-muted">
          {(layout.cols * 1.5).toLocaleString('de-DE')} × {(layout.rows * 1.5).toLocaleString('de-DE')} m
        </span>
        <FloorBar className="ml-2" mapId={map.id} currentLayout={layout} canCreate onSelect={(f) => navigate(`/karten/${f.id}/bauen`)} onCreated={(f) => navigate(`/karten/${f.id}/bauen`)} />
        {below && (
          <label className="flex items-center gap-1 text-xs text-muted" title="Stockwerk darunter halbtransparent einblenden – zum Abpausen von Wänden und Treppen">
            <input type="checkbox" checked={underlayOn} onChange={(e) => setUnderlayOn(e.target.checked)} />
            {levelLabel(below.level)} durchscheinen
          </label>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={() => void copyMap()} title="Karte kopieren (z. B. als Vorlage)">
            <Copy className="size-4" /> Kopieren
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setImageOpen(true)} title="Karte als PNG speichern (Spieler- oder DM-Version, Druckgröße)">
            <ImageDown className="size-4" /> Als Bild
          </Button>
          <MapImageDialog map={map} open={imageOpen} onClose={() => setImageOpen(false)} />
          <Link to="/kampf" className="inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm hover:bg-panel-2" title="Zur Kampfkarte">
            <Swords className="size-4" /> Kampfkarte
          </Link>
          <Button size="icon" onClick={() => canvas.current?.zoom(1.25)} aria-label="Vergrößern">
            <Plus className="size-4" />
          </Button>
          <Button size="icon" onClick={() => canvas.current?.zoom(0.8)} aria-label="Verkleinern">
            <Minus className="size-4" />
          </Button>
          <Button size="icon" onClick={() => canvas.current?.fit()} aria-label="Ganze Karte" title="Ganze Karte">
            <Maximize className="size-4" />
          </Button>
        </div>
      </header>
      <FloorLinks layout={layout} level={map.level ?? 0} floors={floors} onPlaceHere={(type, col, row) => apply((l) => addObject(l, type, { col, row }).layout)} />

      {editor.status === 'conflict' && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          Die Karte wurde inzwischen in einem anderen Fenster gespeichert.
          <Button size="sm" onClick={() => void reloadAfterConflict()}>
            Gespeicherten Stand laden
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void editor.overwrite()}>
            Meinen Stand speichern
          </Button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border py-2" aria-label="Werkzeuge">
          {TOOLS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTool(t.key)}
              aria-pressed={tool === t.key}
              aria-label={t.label}
              title={`${t.label} (${t.key_}) – ${t.hint}`}
              className={cn('flex w-12 flex-col items-center gap-0.5 rounded-md py-1.5 text-[10px]', tool === t.key ? 'bg-accent text-accent-fg' : 'text-muted hover:bg-panel-2 hover:text-fg')}
            >
              <t.icon className="size-5" />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="relative min-w-0 flex-1">
          <BuilderCanvas
            ref={canvas}
            layout={layout}
            cell={CELL}
            tool={tool}
            brushSize={brushSize}
            terrain={terrain}
            wallKind={wallKind}
            objectType={objectType}
            objectRot={objectRot}
            selection={selection}
            onSelect={setSelection}
            apply={apply}
            beginStroke={editor.beginStroke}
            endStroke={editor.endStroke}
            onLabelCreated={() => requestAnimationFrame(() => labelInput.current?.select())}
            region={region}
            onRegion={setRegion}
            stamp={stamp?.layout ?? null}
            underlay={underlayOn && underlay ? underlay : null}
            backdrop={backdropOf(map, CELL)}
          />
          <div className="pointer-events-none absolute bottom-2 left-1/2 max-w-[70%] -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-center text-xs text-white" data-testid="tool-hint">
            <b>{activeTool.label}</b> · {activeTool.hint}
            <span className="opacity-70"> · Mausrad = Zoom · Leertaste oder rechte Maustaste ziehen = verschieben</span>
          </div>
        </div>

        <aside className="w-72 shrink-0 space-y-4 overflow-y-auto border-l border-border bg-panel p-3">
          {selObjects.length > 0 && (
            <SelectedObjects
              count={selObjects.length}
              first={selObjects[0]}
              onRotate={rotate}
              onDelete={deleteSelection}
              onChange={(patch) => apply((l) => updateObjects(l, selection, (o) => ({ ...o, ...patch })))}
              onTypingStart={editor.beginStroke}
              onTypingEnd={editor.endStroke}
            />
          )}
          {selLabel && (
            <section className="space-y-2 rounded-lg border border-accent/40 p-3">
              <h3 className="text-sm font-semibold">Beschriftung</h3>
              <input ref={labelInput} className="h-9 w-full rounded-md border border-border bg-panel px-3 text-sm focus:border-accent focus:outline-none" aria-label="Text der Beschriftung" onFocus={editor.beginStroke} onBlur={editor.endStroke} value={selLabel.text} maxLength={200} onChange={(e) => apply((l) => updateLabel(l, selLabel.id, { text: e.target.value || ' ' }))} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={selLabel.dm_only ?? true} onChange={(e) => apply((l) => updateLabel(l, selLabel.id, { dm_only: e.target.checked }))} />
                nur für mich (Spieler sehen sie nicht)
              </label>
              <Button size="sm" variant="ghost" onClick={deleteSelection}>
                <Trash2 className="size-4" /> Entfernen
              </Button>
            </section>
          )}
          {selWalls.length > 0 && !selObjects.length && !selLabel && (
            <section className="space-y-2 rounded-lg border border-accent/40 p-3 text-sm">
              <h3 className="font-semibold">{selWalls.length === 1 ? (WALL_KINDS.find((k) => k.value === selWalls[0].kind)?.label ?? 'Wand') : `${selWalls.length} Wände`}</h3>
              <Button size="sm" variant="ghost" onClick={deleteSelection}>
                <Trash2 className="size-4" /> Entfernen <Kbd>Entf</Kbd>
              </Button>
            </section>
          )}

          {(tool === 'brush' || tool === 'rect' || tool === 'fill' || tool === 'room') && (
            <>
              {tool === 'brush' && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted">Pinsel</span>
                  {[1, 3, 5, 7].map((s) => (
                    <button key={s} onClick={() => setBrushSize(s)} aria-pressed={brushSize === s} className={cn('rounded px-2 py-0.5', brushSize === s ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}>
                      {s}×{s}
                    </button>
                  ))}
                </div>
              )}
              <TerrainPalette value={terrain} onChange={setTerrain} />
            </>
          )}
          {tool === 'wall' && <p className="text-xs text-muted">Wände blockieren Bewegung (auf der Kampfkarte als Warnung). Türen setzt du danach mit dem Tür-Werkzeug (D) in eine Wand.</p>}
          {tool === 'door' && <WallKindPalette value={wallKind} onChange={setWallKind} />}
          {tool === 'object' && <ObjectPalette value={objectType} onChange={setObjectType} rot={objectRot} onRotate={(d) => setObjectRot((r) => (((r + d * 90) % 360) + 360) % 360)} />}
          {tool === 'select' && !selection.size && (
            <p className="text-xs text-muted">
              Klicke einen Gegenstand, eine Wand oder eine Beschriftung an. <Kbd>Entf</Kbd> löscht, <Kbd>Q</Kbd>/<Kbd>E</Kbd> dreht, <Kbd>Strg D</Kbd> verdoppelt.
            </p>
          )}
          {tool === 'region' && (
            <RegionPanel
              region={region}
              onCopy={() => copyRegion(false)}
              onCut={() => copyRegion(true)}
              onClear={() => region && apply((l) => clearRegion(l, region))}
              extract={() => (region ? extractRegion(layout, region) : null)}
            />
          )}
          {tool === 'stamp' && <StampPalette value={stamp?.key ?? null} clipboard={clipboard} onChange={setStamp} />}
          {tool === 'erase' && <p className="text-xs text-muted">Nah an einer Kante entfernt der Radierer die Wand, sonst Text, Gegenstand und zuletzt den Untergrund.</p>}
        </aside>
      </div>

      <ResizeDialog
        open={resizeOpen}
        onClose={() => setResizeOpen(false)}
        cols={layout.cols}
        rows={layout.rows}
        onApply={(cols, rows, dx, dy) => {
          apply((l) => resize(l, cols, rows, dx, dy))
          setResizeOpen(false)
          requestAnimationFrame(() => canvas.current?.fit())
        }}
      />
    </div>
  )
}

function MapName({ map }: { map: GameMap }) {
  const update = useUpdateMap(map.id)
  const [name, setName] = useState(map.name)
  return (
    <input
      aria-label="Name der Karte"
      value={name}
      maxLength={200}
      onChange={(e) => setName(e.target.value)}
      onBlur={() => name.trim() && name !== map.name && update.mutate({ name: name.trim() })}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      className="min-w-0 rounded border border-transparent bg-transparent px-1.5 py-0.5 font-serif text-lg font-semibold hover:border-border focus:border-accent focus:outline-none"
    />
  )
}

function SaveBadge({ status }: { status: SaveStatus }) {
  const text: Record<SaveStatus, string> = { saved: 'gespeichert', pending: 'ungespeichert …', saving: 'speichert …', error: 'Speichern fehlgeschlagen', conflict: 'Konflikt' }
  return (
    <span
      className={cn('rounded-full px-2 py-0.5 text-[11px]', status === 'saved' ? 'bg-success/15 text-success' : status === 'error' || status === 'conflict' ? 'bg-red-500/15 text-red-700 dark:text-red-400' : 'bg-panel-2 text-muted')}
      data-testid="save-status"
    >
      {text[status]}
    </span>
  )
}

function Swatch({ active, onClick, title, children }: { active: boolean; onClick: () => void; title: string; children: ReactNode }) {
  return (
    <button onClick={onClick} aria-pressed={active} title={title} className={cn('group flex flex-col items-center gap-1 rounded-md p-1 text-[10px] leading-tight', active ? 'bg-accent/20 ring-2 ring-accent' : 'hover:bg-panel-2')}>
      {children}
    </button>
  )
}

function TerrainPalette({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const current = TERRAIN_BY_ID.get(value)
  return (
    <div className="space-y-3">
      {TERRAIN_CATEGORIES.map((cat) => (
        <section key={cat.value}>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{cat.label}</h4>
          <div className="grid grid-cols-4 gap-1">
            {TERRAINS.filter((t) => t.category === cat.value).map((t) => (
              <Swatch key={t.id} active={value === t.id} onClick={() => onChange(t.id)} title={`${t.label}${effectSummary(t) ? ` – ${effectSummary(t)}` : ''}`}>
                <span className="block size-12 rounded border border-black/40" style={{ backgroundImage: `url(${t.texture})`, backgroundSize: '72px', backgroundColor: t.color }} />
                <span className="line-clamp-2 text-center">{t.label}</span>
              </Swatch>
            ))}
          </div>
        </section>
      ))}
      {current && effectSummary(current) && <p className="text-xs text-muted">Regel: {effectSummary(current)}</p>}
    </div>
  )
}

function WallKindPalette({ value, onChange }: { value: WallKind; onChange: (k: WallKind) => void }) {
  return (
    <section className="space-y-1">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">Art</h4>
      {WALL_KINDS.map((k) => (
        <button key={k.value} onClick={() => onChange(k.value)} aria-pressed={value === k.value} className={cn('flex w-full items-center justify-between rounded px-2 py-1 text-left text-sm', value === k.value ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}>
          {k.label}
          {k.dmOnly && <span className="text-[10px] opacity-80">Spieler sehen {k.value === 'secret_door' ? 'Wand' : 'Tür'}</span>}
        </button>
      ))}
      <p className="pt-1 text-xs text-muted">Klick auf eine Kante setzt die Art, erneuter Klick schaltet weiter.</p>
    </section>
  )
}

function ObjectPalette({ value, onChange, rot, onRotate }: { value: string; onChange: (id: string) => void; rot: number; onRotate: (d: 1 | -1) => void }) {
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const list = OBJECTS.filter((o) => !needle || o.label.toLowerCase().includes(needle))
  const current = OBJECT_BY_ID.get(value)
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute top-2.5 left-2 size-4 text-muted" />
        <Input aria-label="Gegenstand suchen" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} className="pl-8" />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted">Drehung {rot}°</span>
        <Button size="icon" variant="ghost" onClick={() => onRotate(-1)} aria-label="Links drehen" title="Links drehen (Q)">
          <RotateCcw className="size-4" />
        </Button>
        <Button size="icon" variant="ghost" onClick={() => onRotate(1)} aria-label="Rechts drehen" title="Rechts drehen (E)">
          <RotateCw className="size-4" />
        </Button>
      </div>
      {OBJECT_CATEGORIES.map((cat) => {
        const items = list.filter((o) => o.category === cat.value)
        if (!items.length) return null
        return (
          <section key={cat.value}>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{cat.label}</h4>
            <div className="grid grid-cols-4 gap-1">
              {items.map((o) => (
                <Swatch key={o.id} active={value === o.id} onClick={() => onChange(o.id)} title={`${o.label} (${o.w}×${o.h})${effectSummary(o) ? ` – ${effectSummary(o)}` : ''}`}>
                  <ObjectIcon type={o.id} />
                  <span className="line-clamp-2 text-center">{o.label}</span>
                </Swatch>
              ))}
            </div>
          </section>
        )
      })}
      <AssetGroups needle={needle} value={value} onChange={onChange} />
      {current && (
        <p className="text-xs text-muted">
          {current.label}: {current.w}×{current.h} Felder{effectSummary(current) ? ` · ${effectSummary(current)}` : ''}
          {current.hidden ? ' · standardmäßig verborgen' : ''}
        </p>
      )}
    </div>
  )
}

/** Eigene Grafiken aus dem lokalen Ordner: je Unterordner eine Gruppe, darunter Ordner-Verwaltung */
function AssetGroups({ needle, value, onChange }: { needle: string; value: string; onChange: (id: string) => void }) {
  const { data: lib, refetch, isFetching } = useAssets()
  const settings = useAssetSettings()
  const toast = useToasts((s) => s.show)
  const [open, setOpen] = useState(false)
  const [folder, setFolder] = useState('')
  const assets = (lib?.assets ?? []).filter((a) => !needle || a.name.toLowerCase().includes(needle) || a.category.toLowerCase().includes(needle))
  const groups = [...new Set(assets.map((a) => a.category))]
  return (
    <section className="space-y-2 border-t border-border pt-3" data-testid="asset-groups">
      {groups.map((g) => (
        <div key={g}>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{g}</h4>
          <div className="grid grid-cols-4 gap-1">
            {assets
              .filter((a) => a.category === g)
              .map((a) => (
                <Swatch key={a.id} active={value === a.id} onClick={() => onChange(a.id)} title={`${a.name} (${a.w}×${a.h}) – eigene Grafik, ohne Regelwirkung`}>
                  <ObjectIcon type={a.id} />
                  <span className="line-clamp-2 text-center">{a.name}</span>
                </Swatch>
              ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-1 text-xs text-muted">
        <span className="mr-auto">
          Eigene Grafiken: {lib ? lib.assets.length : '–'}
        </span>
        <Button size="sm" variant="ghost" onClick={() => openAssetFolder().catch((e: Error) => toast(e.message))} title={lib?.folder}>
          Ordner öffnen
        </Button>
        <Button size="sm" variant="ghost" disabled={isFetching} onClick={() => refetch().then((r) => r.data && toast(`${r.data.assets.length} eigene Grafiken eingelesen`))}>
          Neu einlesen
        </Button>
        <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => { setOpen((o) => !o); setFolder(lib && !lib.is_default ? lib.folder : '') }}>
          Einstellungen
        </Button>
      </div>
      {lib && !lib.assets.length && !needle && (
        <p className="text-xs text-muted">Lege PNG- oder WebP-Dateien (z. B. gekaufte Tilesets) in den Ordner und klicke „Neu einlesen“. Größe im Namen: „Tisch_2x1.png“.</p>
      )}
      {open && lib && (
        <div className="space-y-2 rounded-md border border-border p-2 text-xs" data-testid="asset-settings">
          <div>
            <Label htmlFor="asset-px">Pixel je Feld (wenn die Größe nicht im Namen steht)</Label>
            <Input id="asset-px" type="number" min={10} max={2000} defaultValue={lib.cell_px} onBlur={(e) => { const v = Number(e.target.value); if (v >= 10 && v <= 2000 && v !== lib.cell_px) settings.mutate({ cell_px: v }) }} />
          </div>
          <div>
            <Label htmlFor="asset-folder">Eigener Ordner (leer = Standard)</Label>
            <Input id="asset-folder" value={folder} placeholder={lib.default_folder} onChange={(e) => setFolder(e.target.value)} />
            <Button size="sm" className="mt-1" disabled={settings.isPending} onClick={() => settings.mutate({ folder: folder || null }, { onSuccess: (l) => toast(`Ordner: ${l.folder}`), onError: (e) => toast(e.message) })}>
              Ordner übernehmen
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}

function ObjectIcon({ type }: { type: string }) {
  const def = OBJECT_BY_ID.get(type)
  const w = (def?.w ?? 1) * 100
  const h = (def?.h ?? 1) * 100
  const side = Math.max(w, h)
  return (
    <svg viewBox={`${(w - side) / 2} ${(h - side) / 2} ${side} ${side}`} className="size-12 rounded border border-black/30 bg-[rgb(70,66,60)]" aria-hidden>
      <g dangerouslySetInnerHTML={{ __html: OBJECT_ART[type] ?? '' }} />
    </svg>
  )
}

function SelectedObjects({
  count,
  first,
  onRotate,
  onDelete,
  onChange,
  onTypingStart,
  onTypingEnd,
}: {
  onTypingStart: () => void
  onTypingEnd: () => void
  count: number
  first: { type: string; hidden?: boolean; label?: string | null; light_m?: number | null }
  onRotate: (d: 1 | -1) => void
  onDelete: () => void
  onChange: (patch: { hidden?: boolean; label?: string | null; light_m?: number | null }) => void
}) {
  const def = OBJECT_BY_ID.get(first.type)
  return (
    <section className="space-y-2 rounded-lg border border-accent/40 p-3">
      <h3 className="text-sm font-semibold">{count === 1 ? (def?.label ?? 'Gegenstand') : `${count} Gegenstände`}</h3>
      {count === 1 && def && effectSummary(def) && <p className="text-xs text-muted">{effectSummary(def)}</p>}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" onClick={() => onRotate(-1)} title="Q">
          <RotateCcw className="size-4" /> Drehen
        </Button>
        <Button size="sm" onClick={() => onRotate(1)} title="E">
          <RotateCw className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" onClick={onDelete} title="Entf">
          <Trash2 className="size-4" /> Entfernen
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={first.hidden ?? false} onChange={(e) => onChange({ hidden: e.target.checked })} />
        verborgen (nur für mich)
      </label>
      <label className="flex items-center gap-2 text-sm" title="Lichtquelle: heller Radius, dämmrig noch einmal so weit (zählt bei dämmriger/dunkler Karte)">
        Licht
        <select
          aria-label="Licht des Gegenstands"
          value={first.light_m ?? ''}
          onChange={(e) => onChange({ light_m: e.target.value === '' ? null : Number(e.target.value) })}
          className="h-8 rounded-md border border-border bg-panel px-1 text-sm"
        >
          <option value="">{def?.light ? `Vorgabe (${String(def.light).replace('.', ',')} m)` : 'keins'}</option>
          {[0, 1.5, 3, 6, 9, 12].map((m) => (
            <option key={m} value={m}>
              {m ? `${String(m).replace('.', ',')} m hell` : 'aus'}
            </option>
          ))}
        </select>
      </label>
      {count === 1 && (
        <div>
          <Label htmlFor="obj-note">Notiz (nur für dich)</Label>
          <Input id="obj-note" onFocus={onTypingStart} onBlur={onTypingEnd} value={first.label ?? ''} maxLength={200} placeholder="z. B. 50 GM, Falle SG 13" onChange={(e) => onChange({ label: e.target.value || null })} />
        </div>
      )}
    </section>
  )
}

function ResizeDialog({ open, onClose, cols, rows, onApply }: { open: boolean; onClose: () => void; cols: number; rows: number; onApply: (cols: number, rows: number, dx: number, dy: number) => void }) {
  const [c, setC] = useState(cols)
  const [r, setR] = useState(rows)
  const [anchor, setAnchor] = useState<'tl' | 'center' | 'br'>('tl')
  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setC(cols)
      setR(rows)
    }
  }
  const dx = anchor === 'tl' ? 0 : anchor === 'br' ? c - cols : Math.floor((c - cols) / 2)
  const dy = anchor === 'tl' ? 0 : anchor === 'br' ? r - rows : Math.floor((r - rows) / 2)
  const valid = c >= 1 && r >= 1 && c <= MAX_CELLS && r <= MAX_CELLS
  return (
    <Modal open={open} onClose={onClose} title="Kartengröße">
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="rs-c">Breite (Felder)</Label>
            <Input id="rs-c" type="number" min={1} max={MAX_CELLS} value={c} onChange={(e) => setC(Number(e.target.value))} />
          </div>
          <div>
            <Label htmlFor="rs-r">Höhe (Felder)</Label>
            <Input id="rs-r" type="number" min={1} max={MAX_CELLS} value={r} onChange={(e) => setR(Number(e.target.value))} />
          </div>
        </div>
        <div className="space-y-1 text-sm">
          <span className="text-muted">Inhalt bleibt …</span>
          <div className="flex gap-1">
            {(
              [
                ['tl', 'oben links'],
                ['center', 'in der Mitte'],
                ['br', 'unten rechts'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} onClick={() => setAnchor(v)} aria-pressed={anchor === v} className={cn('rounded px-2 py-1', anchor === v ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-muted">
          {(c * 1.5).toLocaleString('de-DE')} × {(r * 1.5).toLocaleString('de-DE')} m · höchstens {MAX_CELLS} × {MAX_CELLS} Felder. Was außerhalb landet, wird abgeschnitten (Rückgängig mit Strg+Z).
        </p>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" disabled={!valid} onClick={() => onApply(c, r, dx, dy)}>
            Übernehmen
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function MiniLayout({ layout, className }: { layout: Layout; className?: string }) {
  return (
    <svg viewBox={`0 0 ${layout.cols * 70} ${layout.rows * 70}`} className={cn('rounded border border-black/30 bg-[rgb(46,44,41)]', className)} aria-hidden>
      <LayoutLayer layout={layout} cell={70} dm />
    </svg>
  )
}

function RegionPanel({ region, onCopy, onCut, onClear, extract }: { region: Region | null; onCopy: () => void; onCut: () => void; onClear: () => void; extract: () => Layout | null }) {
  const cid = useApp((s) => s.campaignId)
  const create = useCreateStamp()
  const toast = useToasts((s) => s.show)
  const [name, setName] = useState('')
  const [global, setGlobal] = useState(true)
  if (!region) return <p className="text-xs text-muted">Ziehe ein Rechteck über den Bereich, den du kopieren oder als Baustein speichern willst.</p>
  const w = region.c2 - region.c1 + 1
  const h = region.r2 - region.r1 + 1
  const tooBig = w > 40 || h > 40
  return (
    <section className="space-y-3 rounded-lg border border-sky-500/40 p-3 text-sm">
      <h3 className="font-semibold">
        Ausschnitt {w} × {h} Felder
      </h3>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" onClick={onCopy} title="Strg+C">
          Kopieren
        </Button>
        <Button size="sm" onClick={onCut} title="Strg+X">
          Ausschneiden
        </Button>
        <Button size="sm" variant="ghost" onClick={onClear} title="Entf">
          <Trash2 className="size-4" /> Leeren
        </Button>
      </div>
      <form
        className="space-y-2 border-t border-border pt-2"
        onSubmit={(e) => {
          e.preventDefault()
          const part = extract()
          if (!part || tooBig) return
          create.mutate(
            { name: name.trim() || 'Baustein', campaign_id: global ? null : cid, cols: part.cols, rows: part.rows, data: part.data },
            {
              onSuccess: (st) => {
                toast(`Baustein „${st.name}“ gespeichert`)
                setName('')
              },
              onError: (err) => toast(err.message),
            },
          )
        }}
      >
        <Label htmlFor="stamp-name">Als Baustein speichern</Label>
        <Input id="stamp-name" placeholder="z. B. Wachposten" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={global} onChange={(e) => setGlobal(e.target.checked)} />
          in allen Kampagnen verfügbar
        </label>
        <Button type="submit" size="sm" variant="primary" disabled={tooBig || create.isPending}>
          <Stamp className="size-4" /> Speichern
        </Button>
        {tooBig && <p className="text-xs text-red-700 dark:text-red-400">Bausteine dürfen höchstens 40 × 40 Felder groß sein.</p>}
      </form>
    </section>
  )
}

function StampPalette({ value, clipboard, onChange }: { value: string | null; clipboard: Layout | null; onChange: (s: { key: string; layout: Layout } | null) => void }) {
  const cid = useApp((s) => s.campaignId)
  const { data: saved = [] } = useMapStamps(cid)
  const remove = useDeleteStamp()
  const restore = useRestoreStamp()
  const toast = useToasts((s) => s.show)
  const item = (key: string, name: string, layout: Layout, extra?: ReactNode) => (
    <div key={key} className={cn('flex items-center gap-2 rounded-md p-1', value === key ? 'bg-accent/20 ring-2 ring-accent' : 'hover:bg-panel-2')}>
      <button className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm" onClick={() => onChange({ key, layout })} aria-pressed={value === key}>
        <MiniLayout layout={layout} className="h-10 w-14 shrink-0" />
        <span className="min-w-0">
          <span className="block truncate">{name}</span>
          <span className="text-[10px] text-muted">
            {layout.cols} × {layout.rows}
          </span>
        </span>
      </button>
      {extra}
    </div>
  )
  return (
    <div className="space-y-3">
      {clipboard && (
        <section>
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Zwischenablage</h4>
          {item('clipboard', 'Kopierter Ausschnitt', clipboard)}
        </section>
      )}
      <section>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Eigene Bausteine</h4>
        {saved.length === 0 && <p className="text-xs text-muted">Noch keine – mit dem Ausschnitt-Werkzeug (A) einen Bereich wählen und speichern.</p>}
        {saved.map((st) =>
          item(
            `saved-${st.id}`,
            `${st.name}${st.campaign_id ? '' : ' ·  alle'}`,
            { cols: st.cols, rows: st.rows, data: st.data },
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Baustein ${st.name} löschen`}
              onClick={() =>
                remove.mutate(st.id, { onSuccess: () => toast(`Baustein „${st.name}“ gelöscht`, { label: 'Rückgängig', run: () => restore.mutate(st.id) }) })
              }
            >
              <Trash2 className="size-4" />
            </Button>,
          ),
        )}
      </section>
      <section>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Mitgeliefert</h4>
        {BUILTIN_STAMPS.map((b) => item(`builtin-${b.key}`, b.name, b.layout))}
      </section>
      <section>
        <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Ganze Vorlagen</h4>
        {TEMPLATE_CATEGORIES.filter((c) => MAP_TEMPLATES.some((t) => t.category === c.key)).map((c) => (
          <LazyGroup key={c.key} label={c.label}>
            {() => MAP_TEMPLATES.filter((t) => t.category === c.key).map((t) => item(`tpl-${t.key}`, t.name, t.build().layout))}
          </LazyGroup>
        ))}
      </section>
      <p className="text-xs text-muted">Leere Felder eines Bausteins lassen den Untergrund darunter stehen.</p>
    </div>
  )
}

/** Aufklappbare Gruppe, deren Inhalt erst beim Öffnen gerendert wird (Vorschaubilder sparen). */
function LazyGroup({ label, children }: { label: string; children: () => ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="mb-1" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer text-xs text-muted">{label}</summary>
      {open && children()}
    </details>
  )
}

/** Bildkarte mit Layout: das Bild so skalieren und verschieben, dass sein Raster auf den Feldern liegt */
function backdropOf(map: GameMap, cell: number) {
  if (!map.media_id || !map.grid_size_px || !map.width || !map.height) return null
  const k = cell / map.grid_size_px
  return { href: mediaUrl(map.media_id, 'original'), x: -(map.grid_offset_x ?? 0) * k, y: -(map.grid_offset_y ?? 0) * k, width: map.width * k, height: map.height * k }
}
