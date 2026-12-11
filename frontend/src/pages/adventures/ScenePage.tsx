import { ChevronRight, Dices, LayoutTemplate, MonitorUp, NotebookPen, Plus, Trash2, Users, X } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  SCENE_ROLE,
  SCENE_STATUS,
  SCENE_TYPE,
  type Scene,
  type ScenePatch,
  type SceneRole,
  type SceneStatus,
  type SceneType,
  useAdventure,
  useScene,
  useScenes,
  useUpdateScene,
} from '@/api/adventures'
import { type NPC, useNpcs } from '@/api/entities'
import { useMusicLibrary } from '@/api/music'
import { useLocations, useMaps, usePresent } from '@/api/world'
import { useNpcFromTemplate } from '@/api/statTemplates'
import { EncounterPanel } from '@/components/EncounterPanel'
import { EnemyPicker } from '@/components/EnemyPicker'
import { EntityHeader } from '@/components/EntityHeader'
import { LocationSelect } from '@/components/LocationSelect'
import { QuickMapDialog } from '@/components/mapkit/QuickMapDialog'
import { Portrait } from '@/components/Portrait'
import { RewardsEditor } from '@/components/RewardsEditor'
import { RichTextField } from '@/components/RichText'
import { ReadBlock, ReadEmptyHint, ReadFacts, ReadModeButton } from '@/components/ReadView'
import { useReadMode } from '@/hooks/useReadMode'
import { plainText } from '@/lib/richtext'
import { StatBlock } from '@/components/StatBlock'
import { TemplatePalette } from '@/components/TemplateDnD'
import { useTemplateDrop } from '@/hooks/useTemplateDrop'
import { HP_CONDITIONS, groupMembers, hpConditionLabel, scaledHp } from '@/lib/dnd'
import { useConditionOptions, useRuleTitle } from '@/hooks/useConditionOptions'
import { cn } from '@/lib/utils'
import { Button, Input, Kbd, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useTab } from '@/hooks/useTab'
import { useApp } from '@/stores/app'
import { useCapture } from '@/stores/capture'
import { useToasts } from '@/stores/toast'

const selectClass = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm'

export function ScenePage() {
  const id = Number(useParams().id)
  const { data: scene, isError } = useScene(id)
  if (isError) return <div className="p-8 text-muted">Szene nicht gefunden.</div>
  if (!scene) return null
  return <SceneEditor key={scene.id} scene={scene} />
}

function SceneEditor({ scene }: { scene: Scene }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateScene(scene.id)
  const { data: adventure } = useAdventure(scene.adventure_id)
  const { data: siblings = [] } = useScenes(scene.adventure_id)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: maps = [] } = useMaps(cid)
  const { data: musicLib } = useMusicLibrary()
  const moodNames = (musicLib?.moods ?? []).map((m) => m.name)
  const present = usePresent()
  const openCapture = useCapture((s) => s.openCapture)
  const toast = useToasts((s) => s.show)
  const { draft, set, state, flush } = useEntityDraft<Scene>(scene, (p) => update.mutateAsync(p as ScenePatch))
  const read = useReadMode(!plainText(scene.description).trim() && !plainText(scene.tactics).trim() && !(scene.participants ?? []).length, flush)
  const { data: locations = [] } = useLocations(cid)
  const [quickMap, setQuickMap] = useState(false)
  useTab(draft.title)

  const npcById = new Map(npcs.map((n) => [n.id, n]))
  const participants = draft.participants ?? []
  const enemies = participants
    .filter((p) => p.role === 'enemy' && npcById.has(p.npc_id))
    .map((p) => ({ npc: npcById.get(p.npc_id)!, count: p.count ?? 1, hp_percent: p.hp_percent ?? 100, members: p.members }))

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      {adventure && (
        <nav className="flex items-center gap-1 text-xs text-muted">
          <Link to={`/abenteuer/${adventure.id}#szenen`} className="hover:text-accent">
            {adventure.title}
          </Link>
          <ChevronRight className="size-3" />
        </nav>
      )}
      <EntityHeader
        kind="scenes"
        id={scene.id}
        listPath={`/abenteuer/${scene.adventure_id}`}
        name={draft.title}
        onName={(v) => set('title', v)}
        saveState={state}
        subtitle={`Szene · ${SCENE_TYPE[draft.type ?? 'combat']}`}
        actions={<ReadModeButton editing={read.editing} onEdit={() => read.edit()} onDone={read.done} />}
      />

      {!read.editing && (
        <ReadFacts
          items={[
            SCENE_STATUS[draft.status ?? 'planned'],
            draft.location_id && (
              <>
                Ort:{' '}
                <Link className="text-fg hover:text-accent" to={`/orte/${draft.location_id}`}>
                  {locations.find((l) => l.id === draft.location_id)?.name ?? '?'}
                </Link>
              </>
            ),
            draft.map_id && <>Karte: {maps.find((m) => m.id === draft.map_id)?.name ?? '?'}</>,
            draft.music_mood && <>Musik: {draft.music_mood}</>,
          ]}
        />
      )}
      {read.editing && (
      <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div>
          <Label htmlFor="sc-type">Art</Label>
          <select id="sc-type" className={selectClass} value={draft.type ?? 'combat'} onChange={(e) => set('type', e.target.value as SceneType)}>
            {Object.entries(SCENE_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="sc-status">Status</Label>
          <select id="sc-status" className={selectClass} value={draft.status ?? 'planned'} onChange={(e) => set('status', e.target.value as SceneStatus)}>
            {Object.entries(SCENE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="sc-loc">Ort</Label>
          <LocationSelect id="sc-loc" value={draft.location_id} onChange={(v) => set('location_id', v)} />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="sc-map">Karte / Battlemap</Label>
            <button type="button" onClick={() => setQuickMap(true)} className="mb-1 inline-flex items-center gap-1 text-xs text-accent hover:underline" title="Karte per Zufall erzeugen (Taverne, Dungeon, Höhle, Wald …)">
              <Dices className="size-3.5" /> Schnellkarte
            </button>
          </div>
          <QuickMapDialog
            open={quickMap}
            onClose={() => setQuickMap(false)}
            presetLocation={draft.location_id ?? null}
            confirmLabel="Für diese Szene übernehmen"
            onCreated={(m) => {
              set('map_id', m.id)
              toast(`„${m.name}“ ist jetzt die Karte der Szene`)
            }}
          />
          <select id="sc-map" className={selectClass} value={draft.map_id ?? ''} onChange={(e) => set('map_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">– keine –</option>
            {maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="sc-music">Stimmungsmusik</Label>
          <select
            id="sc-music"
            className={selectClass}
            value={draft.music_mood ?? ''}
            onChange={(e) => set('music_mood', e.target.value || null)}
            title="Am Spieltisch startet beim Wählen der Szene diese Musik (Unterordner des Musikordners)"
          >
            <option value="">– keine –</option>
            {draft.music_mood && !moodNames.includes(draft.music_mood) && (
              <option value={draft.music_mood}>{draft.music_mood} (Ordner fehlt)</option>
            )}
            {moodNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </section>
      )}

      <div className="flex flex-wrap gap-2">
        {draft.map_id && (
          <>
            <Button onClick={() => present.mutate({ mode: 'map', map_id: draft.map_id! }, { onSuccess: () => toast('Karte wird den Spielern gezeigt') })}>
              <MonitorUp className="size-4" /> Karte an Spieler senden
            </Button>
            <Link to={`/karten/${draft.map_id}`} className="inline-flex h-9 items-center rounded-md px-3 text-sm text-accent hover:underline">
              Karte öffnen
            </Link>
          </>
        )}
        <Button onClick={() => openCapture({ npc_ids: participants.map((p) => p.npc_id), location_id: draft.location_id })}>
          <NotebookPen className="size-4" /> Begegnung erfassen <Kbd>Alt I</Kbd>
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {!read.editing && <SceneRead scene={draft} npcs={npcs} siblings={siblings} onEdit={read.edit} />}
          {read.editing && (
          <>
          <RichTextField label="Beschreibung" rows={5} value={draft.description} onChange={(v) => set('description', v)} />
          <RichTextField
            label="Taktik / Ablauf"
            rows={3}
            tone="secret"
            value={draft.tactics}
            onChange={(v) => set('tactics', v)}
            placeholder="Wie verhalten sich die Gegner? Was passiert in Runde 3?"
          />
          <ParticipantsEditor
            participants={participants}
            npcs={npcs}
            onChange={(v) => set('participants', v)}
          />
          <BranchesEditor
            branches={draft.branches ?? []}
            scenes={siblings.filter((s) => s.id !== scene.id)}
            onChange={(v) => set('branches', v)}
          />
          </>
          )}
          <section>
            <Label>Belohnungen & Loot</Label>
            <RewardsEditor sceneId={scene.id} />
          </section>
        </div>
        <aside className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <Label>Encounter-Schwierigkeit</Label>
          <EncounterPanel enemies={enemies} />
          {enemies.map(({ npc, count }) => (
            <details key={npc.id} className="group">
              <summary className="cursor-pointer text-sm text-muted group-open:mb-2">
                Stat-Block: {npc.name} {count > 1 && `×${count}`}
              </summary>
              <StatBlock npc={npc} />
            </details>
          ))}
        </aside>
      </div>
    </div>
  )
}

function ParticipantsEditor({
  participants,
  npcs,
  onChange,
}: {
  participants: NonNullable<Scene['participants']>
  npcs: NPC[]
  onChange: (p: NonNullable<Scene['participants']>) => void
}) {
  const npcById = new Map(npcs.map((n) => [n.id, n]))
  const campaignId = useApp((st) => st.campaignId)!
  const upd = (i: number, patch: Partial<(typeof participants)[number]>) =>
    onChange(participants.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const fromTemplate = useNpcFromTemplate()
  const toast = useToasts((s) => s.show)
  const [palette, setPalette] = useState(false)

  /** Vorlage als neuen Gegnertyp anlegen und als Gegner in die Szene setzen */
  async function addTemplate(templateId: number) {
    const npc = await fromTemplate.mutateAsync({ templateId, is_generic: true })
    onChange([...participants, { npc_id: npc.id, role: 'enemy', count: 1, hp_percent: 100 }])
    toast(`„${npc.name}“ aus der Vorlage als Gegner hinzugefügt`)
  }
  const drop = useTemplateDrop((id) => void addTemplate(id))

  return (
    <section
      {...drop.props}
      className={cn('rounded-lg transition-colors', drop.over && 'bg-accent/10 outline-2 outline-offset-4 outline-accent outline-dashed')}
    >
      <div className="flex items-center">
        <Label>Beteiligte & Gegner</Label>
        <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setPalette((v) => !v)} aria-pressed={palette}>
          <LayoutTemplate className="size-4" /> Aus Vorlage
        </Button>
      </div>
      {palette && (
        <TemplatePalette className="mb-2 rounded-md border border-border p-2" onPick={(t) => void addTemplate(t.id)} />
      )}
      <div className="space-y-1.5">
        {participants.map((p, i) => {
          const npc = npcById.get(p.npc_id)
          if (!npc) return null
          const count = p.count ?? 1
          const single = !!p.members
          return (
            <div key={p.npc_id} className="rounded-md border border-border bg-panel px-2 py-1.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Portrait mediaId={npc.portrait_media_id} name={npc.name} className="size-7 rounded-full text-[9px]" />
                <Link to={`/npcs/${npc.id}`} className="min-w-32 flex-1 truncate hover:text-accent">
                  {npc.name}
                  <span className="ml-2 text-xs text-muted">
                    {npc.challenge ? `HG ${npc.challenge}` : 'kein HG'}
                    {npc.is_generic && ' · Gegnertyp'}
                  </span>
                </Link>
                <select aria-label="Rolle" value={p.role ?? 'enemy'} onChange={(e) => upd(i, { role: e.target.value as SceneRole })} className="h-8 rounded border border-border bg-panel px-1 text-xs">
                  {Object.entries(SCENE_ROLE).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                {!single && <HpConditionSelect npc={npc} percent={p.hp_percent ?? 100} onChange={(v) => upd(i, { hp_percent: v })} />}
                <Button
                  size="sm"
                  variant={single ? 'primary' : 'ghost'}
                  aria-pressed={single}
                  title={single ? 'Wieder alle gleich (Zustand der Gruppe)' : 'Jeden Gegner einzeln einstellen: TP-Zustand und Zustände zu Kampfbeginn'}
                  onClick={() => upd(i, { members: single ? null : groupMembers(count, p.hp_percent) })}
                >
                  <Users className="size-4" /> Einzeln
                </Button>
                <span className="text-xs text-muted">×</span>
                <input
                  aria-label="Anzahl"
                  type="number"
                  min={1}
                  max={100}
                  value={p.count ?? 1}
                  onChange={(e) => {
                    const n = Number.parseInt(e.target.value, 10)
                    // einzeln eingestellt: Liste mitwachsen bzw. kürzen
                    if (n >= 1 && n <= 100) upd(i, { count: n, ...(p.members ? { members: groupMembers(n, p.hp_percent, p.members) } : {}) })
                  }}
                  className="h-8 w-14 rounded border border-border bg-panel px-1.5 text-right tabular-nums"
                />
                <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => onChange(participants.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
              {single && <MembersEditor npc={npc} members={groupMembers(count, p.hp_percent, p.members)} onChange={(members) => upd(i, { members })} />}
            </div>
          )
        })}
        <EnemyPicker
          campaignId={campaignId}
          excludeNpcIds={new Set(participants.map((p) => p.npc_id))}
          withCount={false}
          placeholder="Gegner hinzufügen: Kampagne, Vorlagen, Bibliothek, Regelwerk …"
          onPick={(npc) => onChange([...participants, { npc_id: npc.id, role: 'enemy', count: 1, hp_percent: 100 }])}
        />
      </div>
    </section>
  )
}

/** Gegner einer Gruppe einzeln: je Gegner TP-Zustand und Zustände zu Kampfbeginn (z. B. „Ork 2: Verletzt, liegend“) */
function MembersEditor({ npc, members, onChange }: { npc: NPC; members: { hp_percent: number; conditions: string[] }[]; onChange: (m: { hp_percent: number; conditions: string[] }[]) => void }) {
  const options = useConditionOptions()
  const title = useRuleTitle()
  const set = (i: number, patch: Partial<{ hp_percent: number; conditions: string[] }>) => onChange(members.map((m, j) => (j === i ? { ...m, ...patch } : m)))
  return (
    <ul className="mt-1.5 space-y-1 border-t border-border pt-1.5" aria-label={`${npc.name} einzeln`}>
      {members.map((m, i) => {
        const name = members.length > 1 ? `${npc.name} ${i + 1}` : npc.name
        return (
          <li key={i} className="flex flex-wrap items-center gap-2 pl-9">
            <span className="w-32 truncate text-xs">{name}</span>
            <HpConditionSelect npc={npc} label={name} percent={m.hp_percent} onChange={(v) => set(i, { hp_percent: v })} />
            {m.conditions.map((id) => (
              <span key={id} className="inline-flex items-center rounded border border-dashed border-accent/50 text-[11px]">
                <span className="px-1">{title(id)}</span>
                <button aria-label={`${title(id)} entfernen (${name})`} onClick={() => set(i, { conditions: m.conditions.filter((x) => x !== id) })} className="px-0.5 text-muted hover:text-fg">
                  <X className="size-3" />
                </button>
              </span>
            ))}
            <select
              aria-label={`Zustand hinzufügen ${name}`}
              value=""
              onChange={(e) => e.target.value && set(i, { conditions: [...m.conditions, e.target.value] })}
              className="h-7 w-28 rounded border border-border bg-panel px-1 text-xs text-muted"
            >
              <option value="">+ Zustand</option>
              {options
                .filter((o) => !m.conditions.includes(o.id))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.titel}
                  </option>
                ))}
            </select>
          </li>
        )
      })}
    </ul>
  )
}

/** Zustand der Gruppe zu Kampfbeginn („Verletzt“ = halbe TP …); Tooltip zeigt die TP */
function HpConditionSelect({ npc, percent, label, onChange }: { npc: NPC; percent: number; label?: string; onChange: (p: number) => void }) {
  const hp = scaledHp(npc.hp_max, percent)
  const options = HP_CONDITIONS.some((c) => c.percent === percent) ? HP_CONDITIONS : [...HP_CONDITIONS, { percent, label: hpConditionLabel(percent), hint: '' }]
  return (
    <select
      aria-label={`Zustand ${label ?? npc.name}`}
      value={percent}
      onChange={(e) => onChange(Number(e.target.value))}
      title={hp ? `Kampfbeginn mit ${hp.current}/${hp.max} TP` : 'Zustand zu Kampfbeginn (NPC hat keine TP)'}
      className={cn(
        'h-8 rounded border border-border bg-panel px-1 text-xs',
        percent < 100 && 'text-amber-500',
        percent > 100 && 'text-accent',
      )}
    >
      {options.map((c) => (
        <option key={c.percent} value={c.percent}>
          {c.label}
          {c.hint && ` (${c.hint})`}
        </option>
      ))}
    </select>
  )
}

function BranchesEditor({
  branches,
  scenes,
  onChange,
}: {
  branches: NonNullable<Scene['branches']>
  scenes: Scene[]
  onChange: (b: NonNullable<Scene['branches']>) => void
}) {
  const upd = (i: number, patch: Partial<(typeof branches)[number]>) =>
    onChange(branches.map((b, j) => (j === i ? { ...b, ...patch } : b)))
  return (
    <section>
      <Label>Was wäre, wenn …</Label>
      <div className="space-y-1.5">
        {branches.map((b, i) => (
          <div key={i} className="flex items-center gap-2 text-sm">
            <span className="text-muted">Wenn</span>
            <Input aria-label="Bedingung" value={b.condition} onChange={(e) => upd(i, { condition: e.target.value || ' ' })} className="h-8 min-w-0 flex-1" />
            <span className="text-muted">→</span>
            <select
              aria-label="weiter mit"
              value={b.to_scene_id ?? ''}
              onChange={(e) => upd(i, { to_scene_id: e.target.value ? Number(e.target.value) : null })}
              className="h-8 w-48 rounded-md border border-border bg-panel px-2 text-sm"
            >
              <option value="">offen / improvisieren</option>
              {scenes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
            <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => onChange(branches.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button size="sm" onClick={() => onChange([...branches, { condition: 'die Gruppe …', to_scene_id: null }])}>
          <Plus className="size-4" /> Verzweigung
        </Button>
      </div>
    </section>
  )
}

/**
 * Leseansicht der Szene (Phase 3): Beschreibung, Ablauf, wer beteiligt ist (mit Links) und wohin
 * es weitergeht. Doppelklick auf einen Abschnitt öffnet das Formular.
 */
function SceneRead({ scene, npcs, siblings, onEdit }: { scene: Scene; npcs: NPC[]; siblings: Scene[]; onEdit: (field?: string) => void }) {
  const byId = new Map(npcs.map((n) => [n.id, n]))
  const participants = (scene.participants ?? []).filter((p) => byId.has(p.npc_id))
  const branches = (scene.branches ?? []).filter((b) => b.condition?.trim() || b.to_scene_id)
  const empty = !plainText(scene.description).trim() && !plainText(scene.tactics).trim() && !participants.length
  return (
    <div className="space-y-3" data-testid="scene-read">
      <ReadBlock label="Beschreibung" value={scene.description} onEdit={onEdit} />
      <ReadBlock label="Taktik / Ablauf" value={scene.tactics} tone="secret" onEdit={onEdit} />
      {participants.length > 0 && (
        <ReadBlock label="Beteiligte & Gegner" onEdit={() => onEdit()}>
          <ul className="space-y-1 text-sm">
            {participants.map((p, i) => {
              const n = byId.get(p.npc_id)!
              return (
                <li key={i} className="flex items-center gap-2">
                  <Portrait mediaId={n.portrait_media_id} name={n.name} className="size-6 rounded-full text-[9px]" />
                  <Link to={`/npcs/${n.id}`} className="font-medium hover:text-accent">
                    {(p.count ?? 1) > 1 ? `${p.count}× ` : ''}
                    {n.name}
                  </Link>
                  <span className="text-xs text-muted">{SCENE_ROLE[p.role ?? 'enemy']}</span>
                </li>
              )
            })}
          </ul>
        </ReadBlock>
      )}
      {branches.length > 0 && (
        <ReadBlock label="Wie es weitergeht" onEdit={() => onEdit()}>
          <ul className="space-y-1 text-sm">
            {branches.map((b, i) => {
              const to = siblings.find((s) => s.id === b.to_scene_id)
              return (
                <li key={i}>
                  {b.condition?.trim() && <span>{b.condition.trim()} → </span>}
                  {to ? (
                    <Link to={`/szenen/${to.id}`} className="text-accent hover:underline">
                      {to.title}
                    </Link>
                  ) : (
                    <span className="text-muted">offen</span>
                  )}
                </li>
              )
            })}
          </ul>
        </ReadBlock>
      )}
      {empty && <ReadEmptyHint onEdit={() => onEdit('Beschreibung')} />}
    </div>
  )
}
