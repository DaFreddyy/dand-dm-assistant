import { ChevronRight, Eye, Map as MapIcon, MapPin, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { type NPC, useNpcs } from '@/api/entities'
import {
  CHILD_TYPE,
  LOCATION_TYPES,
  type Location,
  type LocationPatch,
  type LocationSecret,
  type LocationType,
  locationPath,
  useCreateLocation,
  useLocation,
  useLocations,
  useMaps,
  useUpdateLocation,
} from '@/api/world'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { EntityHeader } from '@/components/EntityHeader'
import { LocationNpcsEditor, PresenceList } from '@/components/LocationNpcs'
import { ReadBlock, ReadEmptyHint, ReadModeButton } from '@/components/ReadView'
import { useReadMode } from '@/hooks/useReadMode'
import { presenceAround } from '@/lib/locationNpcs'
import { PresentButton } from '@/components/PresentButton'
import { Toggle } from '@/components/fields'
import { LocationSelect } from '@/components/LocationSelect'
import { treeOrder } from '@/lib/tree'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { Portrait } from '@/components/Portrait'
import { RichTextField } from '@/components/RichText'
import { Button, Input, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { SKILLS } from '@/lib/dnd'
import { plainText } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { MapThumb } from '@/components/mapkit/MapThumb'

const selectClass = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm'

export function LocationListPage() {
  useTab('Orte')
  const cid = useApp((s) => s.campaignId)!
  const { data: locations = [] } = useLocations(cid)
  const create = useCreateLocation(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set())

  const rows = useMemo(() => treeOrder(locations), [locations])
  const hasChildren = useMemo(() => new Set(locations.map((l) => l.parent_id).filter((x) => x != null)), [locations])
  const needle = q.trim().toLowerCase()

  // Beim Filtern: Treffer plus deren Vorfahren zeigen, Zuklappen ignorieren
  const visible = useMemo(() => {
    if (needle) {
      const keep = new Set<number>()
      for (const l of locations)
        if (l.name.toLowerCase().includes(needle)) locationPath(locations, l.id).forEach((p) => keep.add(p.id))
      return rows.filter((r) => keep.has(r.loc.id))
    }
    const hidden = new Set<number>()
    return rows.filter(({ loc }) => {
      const parentHidden = loc.parent_id != null && (hidden.has(loc.parent_id) || collapsed.has(loc.parent_id))
      if (parentHidden) hidden.add(loc.id)
      return !parentHidden
    })
  }, [rows, needle, collapsed, locations])

  async function onCreate(parent?: Location) {
    const loc = await create.mutateAsync({
      name: parent ? `Neuer Ort in ${parent.name}` : 'Neuer Ort',
      parent_id: parent?.id ?? null,
      type: parent ? CHILD_TYPE[parent.type ?? 'other'] : 'region',
    })
    navigate(`/orte/${loc.id}`)
  }
  useHotkey('alt+n', () => void onCreate())

  return (
    <ListLayout
      title="Orte"
      count={locations.length}
      search={q}
      onSearch={setQ}
      onCreate={() => void onCreate()}
      createLabel="Ort"
      empty={
        <EmptyState
          icon={<MapPin />}
          text="Noch keine Orte. Beginne mit einer Region oder Stadt und lege darin Gebäude und Räume an."
          action={<Button onClick={() => void onCreate()}>Ersten Ort anlegen</Button>}
        />
      }
    >
      <div className="overflow-hidden rounded-lg border border-border bg-panel">
        {visible.map(({ loc, depth }) => (
          <div key={loc.id} className="group flex items-center gap-1 border-b border-border py-1.5 pr-2 last:border-b-0 hover:bg-panel-2" style={{ paddingLeft: 8 + depth * 22 }}>
            <button
              aria-label={collapsed.has(loc.id) ? 'Aufklappen' : 'Zuklappen'}
              onClick={() =>
                setCollapsed((c) => {
                  const next = new Set(c)
                  if (next.has(loc.id)) next.delete(loc.id)
                  else next.add(loc.id)
                  return next
                })
              }
              className={cn('rounded p-0.5 text-muted hover:text-fg', !hasChildren.has(loc.id) && 'invisible')}
            >
              <ChevronRight className={cn('size-4 transition-transform', !collapsed.has(loc.id) && 'rotate-90')} />
            </button>
            <Link to={`/orte/${loc.id}`} className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <span className="truncate font-medium">{loc.name}</span>
              <span className="text-xs text-muted">{LOCATION_TYPES[loc.type ?? 'other']}</span>
              {loc.known_to_players && <Eye className="size-3.5 text-accent" aria-label="den Spielern bekannt" />}
            </Link>
            <Button size="sm" variant="ghost" className="opacity-0 group-hover:opacity-100" onClick={() => void onCreate(loc)}>
              <Plus className="size-3.5" /> Unterort
            </Button>
          </div>
        ))}
      </div>
    </ListLayout>
  )
}

export function LocationDetailPage() {
  const id = Number(useParams().id)
  const { data: loc, isError } = useLocation(id)
  if (isError) return <div className="p-8 text-muted">Ort nicht gefunden.</div>
  if (!loc) return null
  return <LocationEditor key={loc.id} location={loc} />
}

function LocationEditor({ location }: { location: Location }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateLocation(location.id)
  const create = useCreateLocation(cid)
  const navigate = useNavigate()
  const { data: all = [] } = useLocations(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: maps = [] } = useMaps(cid, location.id)
  const { draft, set, state, flush } = useEntityDraft<Location>(location, (p) => update.mutateAsync(p as LocationPatch))
  useTab(draft.name)
  const read = useReadMode(locationIsEmpty(location), flush)

  const path = locationPath(all, location.id).slice(0, -1)
  const children = all.filter((l) => l.parent_id === location.id)
  const residents = npcs.filter((n) => n.home_location_id === location.id)
  const present = npcs.filter((n) => n.current_location_id === location.id && n.home_location_id !== location.id)

  async function addChild() {
    const child = await create.mutateAsync({
      name: 'Neuer Unterort',
      parent_id: location.id,
      type: CHILD_TYPE[draft.type ?? 'other'],
    })
    navigate(`/orte/${child.id}`)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      {path.length > 0 && (
        <nav className="flex flex-wrap items-center gap-1 text-xs text-muted" aria-label="Pfad">
          {path.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1">
              <Link to={`/orte/${p.id}`} className="hover:text-accent">
                {p.name}
              </Link>
              <ChevronRight className="size-3" />
            </span>
          ))}
        </nav>
      )}
      <EntityHeader
        kind="locations"
        id={location.id}
        listPath="/orte"
        name={draft.name}
        onName={(v) => set('name', v)}
        saveState={state}
        actions={
          <>
            <ReadModeButton editing={read.editing} onEdit={() => read.edit()} onDone={read.done} />
            <PresentButton
              body={{ mode: 'read_aloud', location_id: location.id }}
              label="Vorlesetext zeigen"
              toastText="Vorlesetext wird gezeigt"
              disabled={!plainText(draft.read_aloud).trim()}
            />
          </>
        }
        subtitle={LOCATION_TYPES[draft.type ?? 'other']}
        badges={
          draft.known_to_players ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 px-2 py-0.5 text-xs text-accent">
              <Eye className="size-3" /> den Spielern bekannt
            </span>
          ) : undefined
        }
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
        {!read.editing && (
          <LocationRead
            location={draft}
            all={all}
            npcs={npcs}
            onEdit={read.edit}
            onSecrets={(v) => set('secrets', v)}
          />
        )}
        {read.editing && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="loc-type">Art</Label>
              <select id="loc-type" className={selectClass} value={draft.type ?? 'other'} onChange={(e) => set('type', e.target.value as LocationType)}>
                {Object.entries(LOCATION_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="loc-parent">Liegt in</Label>
              <LocationSelect id="loc-parent" value={draft.parent_id} onChange={(v) => set('parent_id', v)} exclude={location.id} emptyLabel="– oberste Ebene –" />
            </div>
          </div>

          <div className="read-aloud-field">
            <RichTextField
              label="Vorlesetext"
              rows={4}
              value={draft.read_aloud}
              onChange={(v) => set('read_aloud', v)}
              placeholder="Was die Gruppe beim Betreten wahrnimmt – zum Vorlesen am Tisch."
            />
          </div>
          <RichTextField label="Sichtbare Details" value={draft.visible_details} onChange={(v) => set('visible_details', v)} placeholder="Was man bei genauerem Hinsehen findet" />

          <SecretsEditor secrets={draft.secrets ?? []} onChange={(v) => set('secrets', v)} />

          <LocationNpcsEditor campaignId={cid} entries={draft.npcs ?? []} npcs={npcs} onChange={(v) => set('npcs', v)} />

          <RichTextField label="DM-Notizen" tone="secret" value={draft.dm_notes} onChange={(v) => set('dm_notes', v)} />
          <DmOnlyHint />
          <Toggle
            label="Den Spielern bekannt"
            hint="Für die spätere Spieleransicht: nur bekannte Orte werden dort genannt."
            checked={draft.known_to_players ?? false}
            onChange={(v) => set('known_to_players', v)}
          />
        </div>
        )}

        <aside className="space-y-6">
          <section>
            <div className="mb-1.5 flex items-center justify-between">
              <Label>Unterorte</Label>
              <Button size="sm" variant="ghost" onClick={() => void addChild()}>
                <Plus className="size-3.5" /> Neu
              </Button>
            </div>
            {children.length === 0 ? (
              <p className="text-xs text-muted">Keine.</p>
            ) : (
              <ul className="space-y-0.5">
                {children.map((c) => (
                  <li key={c.id}>
                    <Link to={`/orte/${c.id}`} className="flex items-center justify-between rounded px-2 py-1 text-sm hover:bg-panel-2">
                      <span className="truncate">{c.name}</span>
                      <span className="text-xs text-muted">{LOCATION_TYPES[c.type ?? 'other']}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <NpcList title="Ansässig" npcs={residents} />
          <NpcList title="Gerade hier" npcs={present} />

          <section>
            <div className="mb-1.5 flex items-center justify-between">
              <Label>Karten</Label>
              <Link to={`/karten?ort=${location.id}`} className="text-xs text-accent hover:underline">
                + Karte hochladen
              </Link>
            </div>
            {maps.length === 0 ? (
              <p className="text-xs text-muted">Keine.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {maps.map((m) => (
                  <Link key={m.id} to={`/karten/${m.id}`} className="overflow-hidden rounded border border-border hover:border-accent">
                    <MapThumb map={m} variant="thumb" className="aspect-video w-full" />
                    <div className="flex items-center gap-1 truncate px-1.5 py-1 text-xs">
                      <MapIcon className="size-3 shrink-0 text-muted" /> {m.name}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  )
}

function NpcList({ title, npcs }: { title: string; npcs: { id: number; name: string; title?: string | null; portrait_media_id?: number | null }[] }) {
  return (
    <section>
      <Label>{title}</Label>
      {npcs.length === 0 ? (
        <p className="text-xs text-muted">Niemand – Aufenthaltsorte stellst du auf der NPC-Seite ein.</p>
      ) : (
        <ul className="space-y-0.5">
          {npcs.map((n) => (
            <li key={n.id}>
              <Link to={`/npcs/${n.id}`} className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-panel-2">
                <Portrait mediaId={n.portrait_media_id} name={n.name} className="size-6 rounded-full text-[9px]" />
                <span className="flex-1 truncate">{n.name}</span>
                <span className="max-w-24 truncate text-xs text-muted">{n.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Versteckte Hinweise mit Fertigkeit und SG; „entdeckt“ abhaken, wenn die Gruppe sie findet. */
function SecretsEditor({ secrets, onChange }: { secrets: LocationSecret[]; onChange: (s: LocationSecret[]) => void }) {
  const upd = (i: number, patch: Partial<LocationSecret>) => onChange(secrets.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  return (
    <section>
      <Label>Versteckte Hinweise</Label>
      <div className="space-y-2">
        {secrets.map((s, i) => (
          <div key={i} className={cn('flex items-center gap-2 rounded-md border border-danger/30 bg-danger/5 p-2', s.discovered && 'opacity-60')}>
            <input
              type="checkbox"
              checked={s.discovered ?? false}
              onChange={(e) => upd(i, { discovered: e.target.checked })}
              title="Von der Gruppe entdeckt"
              aria-label="entdeckt"
              className="size-4 accent-[var(--accent)]"
            />
            <Input
              aria-label="Hinweis"
              className={cn('min-w-0 flex-1', s.discovered && 'line-through')}
              value={s.description}
              onChange={(e) => upd(i, { description: e.target.value || ' ' })}
            />
            <select
              aria-label="Fertigkeit"
              className="h-9 w-36 shrink-0 rounded-md border border-border bg-panel px-2 text-sm"
              value={s.skill_key ?? ''}
              onChange={(e) => upd(i, { skill_key: e.target.value || null })}
            >
              <option value="">– Fertigkeit –</option>
              {SKILLS.map((sk) => (
                <option key={sk.key} value={sk.key}>
                  {sk.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">SG</span>
            <input
              aria-label="SG"
              type="number"
              min={0}
              max={40}
              value={s.dc ?? ''}
              onChange={(e) => upd(i, { dc: e.target.value === '' ? null : Number.parseInt(e.target.value, 10) })}
              className="h-9 w-16 rounded-md border border-border bg-panel px-2 text-sm tabular-nums"
            />
            <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => onChange(secrets.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button size="sm" onClick={() => onChange([...secrets, { description: 'Neuer Hinweis', skill_key: 'perception', dc: 12, discovered: false }])}>
          <Plus className="size-4" /> Hinweis
        </Button>
      </div>
    </section>
  )
}

function locationIsEmpty(l: Location) {
  return ![l.read_aloud, l.visible_details, l.dm_notes].some((v) => plainText(v).trim()) && !(l.secrets ?? []).length && !(l.npcs ?? []).length
}

/**
 * Leseansicht des Orts (Phase 3): Vorlesetext groß, Details, versteckte Hinweise (abhaken geht
 * auch hier), wer anzutreffen ist. Doppelklick auf einen Abschnitt öffnet das Formular.
 */
function LocationRead({
  location,
  all,
  npcs,
  onEdit,
  onSecrets,
}: {
  location: Location
  all: Location[]
  npcs: NPC[]
  onEdit: (field?: string) => void
  onSecrets: (s: LocationSecret[]) => void
}) {
  const secrets = location.secrets ?? []
  const presence = presenceAround(all, location.id)
  const empty = locationIsEmpty(location)
  return (
    <div className="space-y-3" data-testid="location-read">
      <ReadBlock label="Vorlesetext" value={location.read_aloud} tone="read" onEdit={onEdit} />
      <ReadBlock label="Sichtbare Details" value={location.visible_details} onEdit={onEdit} />
      {secrets.length > 0 && (
        <ReadBlock label="Versteckte Hinweise" tone="secret" field="Hinweis" onEdit={() => onEdit()}>
          <ul className="space-y-1 text-sm">
            {secrets.map((s, i) => (
              <li key={i} className={cn('flex items-start gap-2', s.discovered && 'opacity-60')}>
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[var(--accent)]"
                  checked={s.discovered ?? false}
                  aria-label={`entdeckt: ${s.description}`}
                  onChange={(e) => onSecrets(secrets.map((x, j) => (j === i ? { ...x, discovered: e.target.checked } : x)))}
                  onDoubleClick={(e) => e.stopPropagation()}
                />
                <span className={cn('flex-1', s.discovered && 'line-through')}>{s.description}</span>
                {(s.skill_key || s.dc) && (
                  <span className="shrink-0 text-xs text-muted">
                    {SKILLS.find((k) => k.key === s.skill_key)?.label}
                    {s.dc ? ` SG ${s.dc}` : ''}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </ReadBlock>
      )}
      {presence.length > 0 && (
        <div onDoubleClick={() => onEdit()} className="rounded-lg border border-border bg-panel p-3">
          <PresenceList presence={presence} npcs={npcs} hereId={location.id} />
        </div>
      )}
      <ReadBlock label="DM-Notizen" value={location.dm_notes} tone="secret" onEdit={onEdit} />
      <p className="text-xs text-muted">{location.known_to_players ? 'Den Spielern bekannt.' : 'Den Spielern noch nicht bekannt.'}</p>
      {empty && <ReadEmptyHint onEdit={() => onEdit('Vorlesetext')} />}
    </div>
  )
}
