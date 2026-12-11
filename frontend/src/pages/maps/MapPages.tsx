import { Copy, Dices, EyeOff, Hammer, Hand, ImageDown, ImagePlus, LayoutTemplate, Loader2, Map as MapIcon, MapPin as PinIcon, MonitorUp, Square, Trash2, Undo2 } from 'lucide-react'
import { type DragEvent, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { uploadMedia, useNpcs } from '@/api/entities'
import { useCreateOverlay, useDuplicateMap } from '@/api/mapkit'
import {
  type GameMap,
  type MapPatch,
  type MapPin,
  openPresentationWindow,
  useCreateMap,
  useLocations,
  useMap,
  useMapEditing,
  useMaps,
  usePlayerState,
  usePresent,
  useUpdateMap,
} from '@/api/world'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { EntityHeader } from '@/components/EntityHeader'
import { NumberField, TextField, Toggle } from '@/components/fields'
import { LocationSelect } from '@/components/LocationSelect'
import { MapThumb } from '@/components/mapkit/MapThumb'
import { NewBuiltMapDialog } from '@/components/mapkit/NewBuiltMapDialog'
import { QuickMapDialog } from '@/components/mapkit/QuickMapDialog'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { type MapTool, MapViewer } from '@/components/MapViewer'
import { RichTextField } from '@/components/RichText'
import { MapImageDialog } from '@/components/mapkit/MapImageDialog'
import { Button, Input, Kbd, Label, Modal } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

const selectClass = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm'

// ------------------------------------------------------------------ Liste & Upload

export function MapListPage() {
  useTab('Karten')
  const cid = useApp((s) => s.campaignId)!
  const { data: maps = [] } = useMaps(cid)
  const { data: locations = [] } = useLocations(cid)
  const [params] = useSearchParams()
  const presetLocation = Number(params.get('ort')) || null
  const [uploadOpen, setUploadOpen] = useState(presetLocation !== null)
  const [buildOpen, setBuildOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const locationName = new Map(locations.map((l) => [l.id, l.name]))
  useHotkey('alt+n', () => setUploadOpen(true))

  const filtered = maps.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <ListLayout
      title="Karten"
      count={maps.length}
      search={q}
      onSearch={setQ}
      onCreate={() => setUploadOpen(true)}
      createLabel="Karte"
      filters={
        <>
          <Button onClick={() => setQuickOpen(true)} title="Taverne, Dungeon, Höhle, Wald, Feld, Dorf, Stadt oder Burg per Zufall erzeugen">
            <Dices className="size-4" /> Schnellkarte
          </Button>
          <Button onClick={() => setTplOpen(true)} title="Fertige Karte wählen: Taverne, Läden, Höhlen, Dungeons, Wildnis …">
            <LayoutTemplate className="size-4" /> Aus Vorlage
          </Button>
          <Button onClick={() => setBuildOpen(true)} title="Karte aus Untergründen, Wänden und Gegenständen bauen">
            <Hammer className="size-4" /> Karte bauen
          </Button>
          <QuickMapDialog open={quickOpen} onClose={() => setQuickOpen(false)} presetLocation={presetLocation} confirmLabel="Anlegen und bearbeiten" onCreated={(m) => navigate(`/karten/${m.id}/bauen`)} />
          <QuickMapDialog
            open={tplOpen}
            initialMode="template"
            onClose={() => setTplOpen(false)}
            presetLocation={presetLocation}
            confirmLabel="Anlegen und bearbeiten"
            onCreated={(m) => navigate(`/karten/${m.id}/bauen`)}
          />
        </>
      }
      empty={
        <>
          <EmptyState
            icon={<MapIcon />}
            text="Noch keine Karten. Lade Übersichtskarten oder Battlemaps hoch (PNG, JPG, WebP) oder baue selbst eine."
            action={
              <div className="flex gap-2">
                <Button onClick={() => setUploadOpen(true)}>Erste Karte hochladen</Button>
                <Button onClick={() => setBuildOpen(true)}>
                  <Hammer className="size-4" /> Karte bauen
                </Button>
              </div>
            }
          />
          <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} presetLocation={presetLocation} />
          <NewBuiltMapDialog open={buildOpen} onClose={() => setBuildOpen(false)} presetLocation={presetLocation} />
        </>
      }
    >
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
        {filtered.map((m) => (
          <Link key={m.id} to={`/karten/${m.id}`} className="overflow-hidden rounded-lg border border-border bg-panel hover:border-accent">
            <MapThumb map={m} className="aspect-video w-full bg-black" />
            <div className="p-3">
              <div className="truncate font-medium">{m.name}</div>
              <div className="text-xs text-muted">
                {m.has_layout ? 'Gebaute Karte' : m.kind === 'battlemap' ? 'Battlemap' : 'Übersichtskarte'}
                {m.location_id && ` · ${locationName.get(m.location_id) ?? ''}`}
                {` · ${m.pins?.length ?? 0} Pins`}
              </div>
            </div>
          </Link>
        ))}
      </div>
      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} presetLocation={presetLocation} />
      <NewBuiltMapDialog open={buildOpen} onClose={() => setBuildOpen(false)} presetLocation={presetLocation} />
    </ListLayout>
  )
}

function UploadDialog({ open, onClose, presetLocation }: { open: boolean; onClose: () => void; presetLocation: number | null }) {
  return (
    <Modal open={open} onClose={onClose} title="Karte hochladen">
      <UploadForm onDone={onClose} presetLocation={presetLocation} />
    </Modal>
  )
}

function UploadForm({ onDone, presetLocation }: { onDone: () => void; presetLocation: number | null }) {
  const cid = useApp((s) => s.campaignId)!
  const create = useCreateMap(cid)
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<'overview' | 'battlemap'>('overview')
  const [locationId, setLocationId] = useState<number | null>(presetLocation)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function pick(f: File | undefined) {
    if (!f) return
    setFile(f)
    if (!name) setName(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
  }

  async function submit() {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const media = await uploadMedia(cid, file, 'map')
      const m = await create.mutateAsync({ name: name.trim() || 'Karte', media_id: media.id, kind, location_id: locationId })
      onDone()
      navigate(`/karten/${m.id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4 p-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e: DragEvent) => {
          e.preventDefault()
          pick(e.dataTransfer.files[0])
        }}
        className="grid h-36 w-full place-items-center rounded-lg border-2 border-dashed border-border text-sm text-muted hover:border-accent"
      >
        {file ? (
          <span className="text-fg">{file.name}</span>
        ) : (
          <span className="flex flex-col items-center gap-2">
            <ImagePlus className="size-8" /> Bild wählen oder hierher ziehen
          </span>
        )}
      </button>
      <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Label htmlFor="map-name">Name</Label>
          <Input id="map-name" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="map-kind">Art</Label>
          <select id="map-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="overview">Übersichtskarte</option>
            <option value="battlemap">Battlemap</option>
          </select>
        </div>
        <div>
          <Label htmlFor="map-loc">Ort</Label>
          <LocationSelect id="map-loc" value={locationId} onChange={setLocationId} />
        </div>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex justify-end">
        <Button variant="primary" onClick={() => void submit()} disabled={!file || busy}>
          {busy && <Loader2 className="size-4 animate-spin" />} Hochladen
        </Button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Kartenansicht

export function MapDetailPage() {
  const id = Number(useParams().id)
  const { data: map, isError } = useMap(id)
  if (isError) return <div className="p-8 text-muted">Karte nicht gefunden.</div>
  if (!map) return null
  return <MapEditor key={map.id} map={map} />
}

const TOOLS: { key: MapTool; label: string; icon: typeof Hand; hotkey: string }[] = [
  { key: 'move', label: 'Verschieben', icon: Hand, hotkey: 'V' },
  { key: 'pin', label: 'Pin setzen', icon: PinIcon, hotkey: 'P' },
  { key: 'reveal', label: 'Aufdecken', icon: Square, hotkey: 'A' },
]

function MapEditor({ map }: { map: GameMap }) {
  const update = useUpdateMap(map.id)
  const edit = useMapEditing(map.id)
  const present = usePresent()
  const { data: player } = usePlayerState(3000)
  const toast = useToasts((s) => s.show)
  const { draft, set, state } = useEntityDraft<GameMap>(map, (p) => update.mutateAsync(p as MapPatch))
  const [imageOpen, setImageOpen] = useState(false)
  const duplicate = useDuplicateMap()
  const createOverlay = useCreateOverlay()
  const navigate = useNavigate()
  const [tool, setTool] = useState<MapTool>('move')
  const [selectedPin, setSelectedPin] = useState<number | null>(null)
  const [showFog, setShowFog] = useState(true)
  useTab(draft.name)

  // Live-Daten (Pins/Bereiche) kommen aus der Abfrage, Einstellungen aus dem Entwurf
  const live = { ...map, ...draft, pins: map.pins, reveals: map.reveals }
  const isPresented = player?.mode === 'map' && player.map?.id === map.id
  const pin = map.pins?.find((p) => p.id === selectedPin) ?? null

  useHotkey('v', () => setTool('move'))
  useHotkey('p', () => setTool('pin'))
  useHotkey('a', () => setTool('reveal'))

  async function addPin(x: number, y: number) {
    const created = await edit.addPin.mutateAsync({ x, y, label: 'Neuer Pin', dm_only: true })
    setSelectedPin(created.id ?? null)
    setTool('move')
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="relative min-w-0 flex-1">
        <MapViewer
          map={live}
          tool={tool}
          selectedPinId={selectedPin}
          showFog={showFog}
          onSelectPin={setSelectedPin}
          onAddPin={(x, y) => void addPin(x, y)}
          onMovePin={(p, x, y) => edit.savePin.mutate({ ...p, x, y })}
          onReveal={(r) => edit.addReveal.mutate(r)}
        />
        <div className="absolute top-3 left-1/2 z-[500] flex -translate-x-1/2 gap-1 rounded-lg border border-border bg-panel/95 p-1 shadow-lg">
          {TOOLS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTool(t.key)}
              aria-pressed={tool === t.key}
              title={`${t.label} (${t.hotkey})`}
              className={cn('flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap', tool === t.key ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}
            >
              <t.icon className="size-4" /> {t.label}
            </button>
          ))}
        </div>
        {tool === 'reveal' && (
          <div className="absolute bottom-3 left-1/2 z-[500] -translate-x-1/2 rounded-md bg-black/70 px-3 py-1.5 text-xs text-white">
            Rechteck aufziehen, um den Bereich für die Spieler aufzudecken
          </div>
        )}
      </div>

      <aside className="w-80 shrink-0 space-y-5 overflow-y-auto border-l border-border bg-panel p-4">
        <EntityHeaderCompact map={map} name={draft.name} onName={(v) => set('name', v)} saveState={state} />

        {!map.has_layout && map.media_id && map.kind === 'battlemap' && (
          <section className="space-y-2 rounded-lg border border-border p-3" data-testid="overlay-section">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Hammer className="size-4" /> Wände & Gegenstände darüberlegen
            </h3>
            <p className="text-xs text-muted">
              Legt ein durchsichtiges Layout über das Bild – im Kartenbau zeichnest du Wände, Türen, Gegenstände und Licht darauf. Sicht, Licht, Deckung und Wege gelten dann auch hier. Das Raster liegt danach fest, stell es also vorher passend ein.
            </p>
            <Button
              size="sm"
              className="w-full"
              disabled={!map.grid_size_px || createOverlay.isPending}
              title={map.grid_size_px ? undefined : 'Erst unten „Raster anzeigen“ einschalten und die Feldgröße einstellen'}
              onClick={() =>
                createOverlay.mutate(map.id, {
                  onSuccess: () => navigate(`/karten/${map.id}/bauen`),
                  onError: (e) => toast(e instanceof Error ? e.message : 'Layout konnte nicht angelegt werden'),
                })
              }
            >
              Layout anlegen und Kartenbau öffnen
            </Button>
            {!map.grid_size_px && <p className="text-xs text-muted">Erst das Raster einstellen (unten).</p>}
          </section>
        )}

        {map.has_layout && (
          <section className="space-y-2 rounded-lg border border-border p-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <Hammer className="size-4" /> {map.media_id ? 'Bildkarte mit Layout' : 'Gebaute Karte'}
            </h3>
            <Link to={`/karten/${map.id}/bauen`} className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90">
              Im Kartenbau bearbeiten
            </Link>
            <Button
              size="sm"
              className="w-full"
              onClick={() => duplicate.mutate(map.id, { onSuccess: (m) => { toast(`Kopie „${m.name}“ angelegt`); navigate(`/karten/${m.id}`) } })}
            >
              <Copy className="size-4" /> Kopieren (z. B. als Vorlage)
            </Button>
          </section>
        )}

        <section className="space-y-2 rounded-lg border border-border p-3">
          <Button size="sm" className="w-full" onClick={() => setImageOpen(true)} title="Zum Ausdrucken oder Teilen (Discord, Beamer)">
            <ImageDown className="size-4" /> Als Bild speichern (PNG)
          </Button>
          <MapImageDialog map={map} open={imageOpen} onClose={() => setImageOpen(false)} />
        </section>

        <section className="space-y-2 rounded-lg border border-border p-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            Spieleransicht
            {isPresented && <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] text-success">wird gezeigt</span>}
          </h3>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => present.mutate({ mode: 'map', map_id: map.id }, { onSuccess: () => toast('Karte wird den Spielern gezeigt') })}
          >
            <MonitorUp className="size-4" /> An Spieler senden
          </Button>
          <div className="flex gap-2">
            <Button size="sm" className="flex-1" onClick={() => present.mutate({ mode: 'blank' })} title="Alt+B">
              <EyeOff className="size-4" /> Schwarzbild
            </Button>
            <Button size="sm" className="flex-1" onClick={openPresentationWindow}>
              Fenster öffnen
            </Button>
          </div>
          <p className="text-xs text-muted">
            <Kbd>F9</Kbd> schaltet dieses Fenster in die Spieleransicht und zurück.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-semibold">Nebel (Fog of War)</h3>
          <Toggle
            label="Spieler sehen nur Aufgedecktes"
            checked={draft.fog_enabled ?? true}
            onChange={(v) => set('fog_enabled', v)}
          />
          <Toggle label="Nebel hier anzeigen" checked={showFog} onChange={setShowFog} />
          <div className="text-xs text-muted">{map.reveals?.length ?? 0} aufgedeckte Bereiche</div>
          <div className="flex flex-wrap gap-1.5">
            <Button size="sm" onClick={() => edit.addReveal.mutate({ x1: 0, y1: 0, x2: 1, y2: 1 })}>
              Alles aufdecken
            </Button>
            <Button size="sm" onClick={() => edit.clearReveals.mutate()}>
              Alles verdecken
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={!map.reveals?.length}
              onClick={() => {
                const last = map.reveals?.at(-1)
                if (last?.id) edit.deleteReveal.mutate(last.id)
              }}
            >
              <Undo2 className="size-4" /> Letzten
            </Button>
          </div>
        </section>

        {pin ? (
          <PinEditor key={pin.id} pin={pin} onSave={(p) => edit.savePin.mutate(p)} onDelete={() => {
            if (pin.id) edit.deletePin.mutate(pin.id)
            setSelectedPin(null)
          }} />
        ) : (
          <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted">
            Pin anklicken, um ihn zu bearbeiten. Mit „Pin setzen“ (P) neue Pins platzieren; im Verschieben-Modus lassen sie sich ziehen.
          </p>
        )}

        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Einstellungen</h3>
          <div>
            <Label htmlFor="mk">Art</Label>
            <select id="mk" className={selectClass} value={draft.kind ?? 'overview'} onChange={(e) => set('kind', e.target.value as 'overview' | 'battlemap')}>
              <option value="overview">Übersichtskarte</option>
              <option value="battlemap">Battlemap</option>
            </select>
          </div>
          <div>
            <Label htmlFor="ml">Ort</Label>
            <LocationSelect id="ml" value={draft.location_id} onChange={(v) => set('location_id', v)} />
          </div>
          <Toggle label="Raster anzeigen" checked={draft.show_grid ?? false} onChange={(v) => set('show_grid', v)} />
          {map.has_layout && map.media_id && <p className="text-xs text-muted">Das Raster liegt fest, weil ein Layout über dem Bild liegt.</p>}
          {draft.show_grid && !map.has_layout && (
            <div className="grid grid-cols-3 gap-2">
              <NumberField label="Feld (px)" value={draft.grid_size_px} onChange={(v) => set('grid_size_px', v)} min={4} max={1000} />
              <NumberField label="Versatz X" value={draft.grid_offset_x} onChange={(v) => set('grid_offset_x', v ?? 0)} />
              <NumberField label="Versatz Y" value={draft.grid_offset_y} onChange={(v) => set('grid_offset_y', v ?? 0)} />
            </div>
          )}
          <TextField label="Maßstab" value={draft.scale_note} onChange={(v) => set('scale_note', v)} placeholder="1 Feld = 1,5 m" />
          <RichTextField label="DM-Notizen" tone="secret" rows={3} value={draft.dm_notes} onChange={(v) => set('dm_notes', v)} />
          <DmOnlyHint />
        </section>
      </aside>
    </div>
  )
}

function EntityHeaderCompact({
  map,
  name,
  onName,
  saveState,
}: {
  map: GameMap
  name: string
  onName: (v: string) => void
  saveState: Parameters<typeof EntityHeader>[0]['saveState']
}) {
  return (
    <div className="[&_header]:gap-2 [&_input]:text-xl">
      <EntityHeader
        kind="maps"
        id={map.id}
        listPath="/karten"
        name={name}
        onName={onName}
        saveState={saveState}
        subtitle={map.has_layout && !map.media_id && map.grid_size_px ? `${Math.round((map.width ?? 0) / map.grid_size_px)} × ${Math.round((map.height ?? 0) / map.grid_size_px)} Felder` : `${map.width} × ${map.height} px`}
      />
    </div>
  )
}

const PIN_COLORS = ['#d0453b', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#e5e7eb']

function PinEditor({ pin, onSave, onDelete }: { pin: MapPin; onSave: (p: MapPin) => void; onDelete: () => void }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: npcs = [] } = useNpcs(cid)
  const { data: maps = [] } = useMaps(cid)
  const [p, setP] = useState(pin)
  const save = (patch: Partial<MapPin>) => {
    const next = { ...p, ...patch }
    setP(next)
    onSave(next)
  }
  const currentKind = p.target_location_id ? 'location' : p.target_npc_id ? 'npc' : p.target_map_id ? 'map' : ''
  const [kind, setKind] = useState<string>(currentKind)
  const clearTargets = { target_location_id: null, target_npc_id: null, target_map_id: null }
  const targetLink = p.target_location_id
    ? `/orte/${p.target_location_id}`
    : p.target_npc_id
      ? `/npcs/${p.target_npc_id}`
      : p.target_map_id
        ? `/karten/${p.target_map_id}`
        : null

  return (
    <section className="space-y-3 rounded-lg border border-accent/40 p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Pin</h3>
        <Button size="icon" variant="ghost" aria-label="Pin löschen" onClick={onDelete}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div>
        <Label htmlFor="pin-label">Beschriftung</Label>
        <Input id="pin-label" value={p.label ?? ''} onChange={(e) => save({ label: e.target.value || null })} />
      </div>
      <div className="flex gap-1.5">
        {PIN_COLORS.map((c) => (
          <button
            key={c}
            aria-label={`Farbe ${c}`}
            onClick={() => save({ color: c })}
            className={cn('size-6 rounded-full border-2', (p.color ?? '#d0453b') === c ? 'border-fg' : 'border-transparent')}
            style={{ background: c }}
          />
        ))}
      </div>
      <Toggle
        label="Nur für mich (DM)"
        hint="Aus = Spieler sehen den Pin, sobald sein Bereich aufgedeckt ist."
        checked={p.dm_only ?? true}
        onChange={(v) => save({ dm_only: v })}
      />
      <div>
        <Label htmlFor="pin-target">Verweist auf</Label>
        <div className="flex gap-2">
          <select
            id="pin-target"
            className={selectClass}
            value={kind}
            onChange={(e) => {
              setKind(e.target.value)
              if (currentKind) save(clearTargets)
            }}
          >
            <option value="">– nichts –</option>
            <option value="location">Ort</option>
            <option value="npc">NPC</option>
            <option value="map">Karte (Unterkarte)</option>
          </select>
        </div>
      </div>
      <PinTarget kind={kind} p={p} save={save} npcs={npcs} maps={maps} />
      {targetLink && (
        <Link to={targetLink} className="block text-sm text-accent hover:underline">
          → Ziel öffnen
        </Link>
      )}
      <div>
        <Label htmlFor="pin-note">Notiz</Label>
        <Input id="pin-note" value={p.note ?? ''} onChange={(e) => save({ note: e.target.value || null })} />
      </div>
    </section>
  )
}

function PinTarget({
  kind,
  p,
  save,
  npcs,
  maps,
}: {
  kind: string
  p: MapPin
  save: (patch: Partial<MapPin>) => void
  npcs: { id: number; name: string }[]
  maps: { id: number; name: string }[]
}) {
  if (kind === 'location')
    return <LocationSelect ariaLabel="Ziel-Ort" value={p.target_location_id} onChange={(v) => save({ target_location_id: v, target_npc_id: null, target_map_id: null })} emptyLabel="– Ort wählen –" />
  if (kind === 'npc')
    return (
      <select aria-label="Ziel-NPC" className={selectClass} value={p.target_npc_id ?? ''} onChange={(e) => save({ target_npc_id: e.target.value ? Number(e.target.value) : null, target_location_id: null, target_map_id: null })}>
        <option value="">– NPC wählen –</option>
        {npcs.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
      </select>
    )
  if (kind === 'map')
    return (
      <select aria-label="Ziel-Karte" className={selectClass} value={p.target_map_id ?? ''} onChange={(e) => save({ target_map_id: e.target.value ? Number(e.target.value) : null, target_location_id: null, target_npc_id: null })}>
        <option value="">– Karte wählen –</option>
        {maps.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
    )
  return null
}
