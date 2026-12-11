import { Clapperboard, Download, FileUp, Plus, Swords, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ADVENTURE_STATUS,
  type Adventure,
  type AdventurePatch,
  type AdventureStatus,
  QUEST_STATUS,
  SCENE_STATUS,
  SCENE_TYPE,
  useAdventure,
  useAdventures,
  useCreateAdventure,
  useCreateQuest,
  useCreateScene,
  useQuests,
  useScenes,
  useUpdateAdventure,
} from '@/api/adventures'
import { useFactions, useNpcs, usePcs } from '@/api/entities'
import { AdventureImportDialog } from '@/components/AdventureImportDialog'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { Badge, EntityHeader } from '@/components/EntityHeader'
import { SectionTabs } from '@/components/fields'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { RichTextField, RichTextView } from '@/components/RichText'
import { SceneFlow } from '@/components/SceneFlow'
import { Button, Input, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { AdventureExportDialog } from '@/components/AdventureExportDialog'
import { useReadMode } from '@/hooks/useReadMode'
import { plainText } from '@/lib/richtext'
import { ReadBlock, ReadEmptyHint, ReadModeButton } from '@/components/ReadView'
import { useHotkey } from '@/hooks/useHotkey'
import { useSection } from '@/hooks/useSection'
import { useTab } from '@/hooks/useTab'
import { evaluateEncounter, DIFFICULTY_LABEL } from '@/lib/encounter'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const selectClass = 'h-9 rounded-md border border-border bg-panel px-2 text-sm'

export function AdventureListPage() {
  useTab('Abenteuer')
  const cid = useApp((s) => s.campaignId)!
  const { data: adventures = [] } = useAdventures(cid)
  const create = useCreateAdventure(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [importing, setImporting] = useState(false)

  async function onCreate() {
    const a = await create.mutateAsync({ title: 'Neues Abenteuer' })
    navigate(`/abenteuer/${a.id}`)
  }
  useHotkey('alt+n', onCreate)

  const filtered = adventures.filter((a) => a.title.toLowerCase().includes(q.trim().toLowerCase()))
  return (
    <ListLayout
      title="Abenteuer"
      count={adventures.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Abenteuer"
      filters={
        <>
          <Button variant="secondary" onClick={() => setImporting(true)} title="Ganzes Abenteuer aus einer Datei anlegen">
            <FileUp className="size-4" /> Importieren
          </Button>
          <AdventureImportDialog open={importing} onClose={() => setImporting(false)} campaignId={cid} />
        </>
      }
      empty={
        <EmptyState
          icon={<Swords />}
          text="Noch keine Abenteuer. Plane Ziel, Aufhänger, Szenen und mögliche Ausgänge."
          action={<Button onClick={onCreate}>Erstes Abenteuer anlegen</Button>}
        />
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        {filtered.map((a) => {
          const st = ADVENTURE_STATUS[a.status ?? 'planned']
          return (
            <Link key={a.id} to={`/abenteuer/${a.id}`} className="rounded-lg border border-border bg-panel p-4 hover:border-accent">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold">{a.title}</h2>
                <Badge className={st.className}>{st.label}</Badge>
              </div>
              {a.main_goal && <RichTextView value={a.main_goal} className="mt-1 line-clamp-2 text-sm text-muted" />}
              <p className="mt-2 text-xs text-muted">{a.hooks?.length ?? 0} Aufhänger</p>
            </Link>
          )
        })}
      </div>
    </ListLayout>
  )
}

export function AdventureDetailPage() {
  const id = Number(useParams().id)
  const { data: adv, isError } = useAdventure(id)
  if (isError) return <div className="p-8 text-muted">Abenteuer nicht gefunden.</div>
  if (!adv) return null
  return <AdventureEditor key={adv.id} adventure={adv} />
}

const SECTIONS = ['uebersicht', 'szenen', 'quests'] as const
type Section = (typeof SECTIONS)[number]

function AdventureEditor({ adventure }: { adventure: Adventure }) {
  const update = useUpdateAdventure(adventure.id)
  const { draft, set, state, flush } = useEntityDraft<Adventure>(adventure, (p) => update.mutateAsync(p as AdventurePatch))
  const [section, setSection] = useSection<Section>(SECTIONS, 'uebersicht')
  const [exporting, setExporting] = useState(false)
  const read = useReadMode(![adventure.main_goal, adventure.summary, adventure.possible_outcomes, adventure.dm_notes].some((v) => plainText(v).trim()) && !(adventure.hooks ?? []).length, flush)
  useTab(draft.title)
  const st = ADVENTURE_STATUS[draft.status ?? 'planned']

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      <EntityHeader
        kind="adventures"
        id={adventure.id}
        listPath="/abenteuer"
        name={draft.title}
        onName={(v) => set('title', v)}
        saveState={state}
        subtitle="Abenteuer"
        actions={
          <>
            {section === 'uebersicht' && <ReadModeButton editing={read.editing} onEdit={() => read.edit()} onDone={read.done} />}
            <Button size="sm" onClick={() => setExporting(true)} title="Abenteuer als Datei (Abenteuer-Format) – zum Sichern, Teilen, für eine andere Kampagne">
              <Download className="size-4" /> Exportieren
            </Button>
          </>
        }
        badges={
          <select
            aria-label="Status"
            value={draft.status ?? 'planned'}
            onChange={(e) => set('status', e.target.value as AdventureStatus)}
            className={cn('h-7 rounded-full border bg-transparent px-2 text-xs', st.className)}
          >
            {Object.entries(ADVENTURE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        }
      />
      <SectionTabs<Section>
        tabs={[
          { key: 'uebersicht', label: 'Übersicht' },
          { key: 'szenen', label: 'Szenen & Encounter' },
          { key: 'quests', label: 'Quests' },
        ]}
        active={section}
        onChange={setSection}
      />
      {section === 'uebersicht' && !read.editing && <AdventureRead adventure={draft} onEdit={read.edit} onHooks={(v) => set('hooks', v)} />}
      {section === 'uebersicht' && read.editing && (
        <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <RichTextField label="Hauptziel" rows={2} value={draft.main_goal} onChange={(v) => set('main_goal', v)} />
            <RichTextField label="Zusammenfassung" rows={6} value={draft.summary} onChange={(v) => set('summary', v)} />
            <RichTextField
              label="Mögliche Ausgänge"
              rows={4}
              value={draft.possible_outcomes}
              onChange={(v) => set('possible_outcomes', v)}
              placeholder="Was passiert, wenn die Gruppe gewinnt, verliert, verhandelt …?"
            />
            <RichTextField label="DM-Notizen" tone="secret" value={draft.dm_notes} onChange={(v) => set('dm_notes', v)} />
            <DmOnlyHint />
          </div>
          <aside className="space-y-6">
            <HooksEditor hooks={draft.hooks ?? []} onChange={(v) => set('hooks', v)} />
            <FactionsEditor factions={draft.factions ?? []} onChange={(v) => set('factions', v)} />
          </aside>
        </div>
      )}
      <AdventureExportDialog adventureId={adventure.id} open={exporting} onClose={() => setExporting(false)} />
      {section === 'szenen' && <ScenesSection adventureId={adventure.id} />}
      {section === 'quests' && <AdventureQuests adventureId={adventure.id} />}
    </div>
  )
}

function HooksEditor({ hooks, onChange }: { hooks: NonNullable<Adventure['hooks']>; onChange: (h: NonNullable<Adventure['hooks']>) => void }) {
  const cid = useApp((s) => s.campaignId)
  const { data: pcs = [] } = usePcs(cid)
  const upd = (i: number, patch: Partial<(typeof hooks)[number]>) => onChange(hooks.map((h, j) => (j === i ? { ...h, ...patch } : h)))
  return (
    <section>
      <Label>Aufhänger (Hooks)</Label>
      <div className="space-y-2">
        {hooks.map((h, i) => (
          <div key={i} className={cn('space-y-1.5 rounded-md border border-border bg-panel p-2', h.used && 'opacity-60')}>
            <div className="flex gap-1.5">
              <Input aria-label="Aufhänger" value={h.text} onChange={(e) => upd(i, { text: e.target.value || ' ' })} className="h-8" />
              <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => onChange(hooks.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <select aria-label="Für Charakter" value={h.pc_id ?? ''} onChange={(e) => upd(i, { pc_id: e.target.value ? Number(e.target.value) : null })} className="h-7 flex-1 rounded border border-border bg-panel px-1">
                <option value="">für die ganze Gruppe</option>
                {pcs.map((p) => (
                  <option key={p.id} value={p.id}>
                    persönlich: {p.name}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1 text-muted">
                <input type="checkbox" checked={h.used ?? false} onChange={(e) => upd(i, { used: e.target.checked })} className="accent-[var(--accent)]" /> genutzt
              </label>
            </div>
          </div>
        ))}
        <Button size="sm" onClick={() => onChange([...hooks, { text: 'Neuer Aufhänger', used: false }])}>
          <Plus className="size-4" /> Aufhänger
        </Button>
      </div>
    </section>
  )
}

function FactionsEditor({
  factions,
  onChange,
}: {
  factions: NonNullable<Adventure['factions']>
  onChange: (f: NonNullable<Adventure['factions']>) => void
}) {
  const cid = useApp((s) => s.campaignId)
  const { data: all = [] } = useFactions(cid)
  const available = all.filter((f) => !factions.some((x) => x.faction_id === f.id))
  return (
    <section>
      <Label>Beteiligte Fraktionen</Label>
      <div className="space-y-1.5">
        {factions.map((f, i) => (
          <div key={f.faction_id} className="flex items-center gap-1.5">
            <Link to={`/fraktionen/${f.faction_id}`} className="w-32 shrink-0 truncate text-sm hover:text-accent">
              {all.find((x) => x.id === f.faction_id)?.name ?? '?'}
            </Link>
            <Input
              aria-label="Rolle"
              placeholder="Rolle, z. B. Gegenspieler"
              value={f.role ?? ''}
              onChange={(e) => onChange(factions.map((x, j) => (j === i ? { ...x, role: e.target.value || null } : x)))}
              className="h-8"
            />
            <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => onChange(factions.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        {available.length > 0 && (
          <select aria-label="Fraktion hinzufügen" value="" onChange={(e) => e.target.value && onChange([...factions, { faction_id: Number(e.target.value), role: null }])} className={`${selectClass} w-full`}>
            <option value="">+ Fraktion hinzufügen</option>
            {available.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        )}
        {all.length === 0 && <p className="text-xs text-muted">Noch keine Fraktionen angelegt.</p>}
      </div>
    </section>
  )
}

function ScenesSection({ adventureId }: { adventureId: number }) {
  const cid = useApp((s) => s.campaignId)
  const { data: scenes = [] } = useScenes(adventureId)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: pcs = [] } = usePcs(cid)
  const create = useCreateScene(adventureId)
  const navigate = useNavigate()
  const levels = pcs.filter((p) => p.is_active !== false).map((p) => p.level ?? 1)
  const npcById = new Map(npcs.map((n) => [n.id, n]))

  async function onCreate() {
    const s = await create.mutateAsync({ title: 'Neue Szene' })
    navigate(`/szenen/${s.id}`)
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted">{scenes.length} Szenen · Pfeile zeigen „Was-wäre-wenn“-Verzweigungen</p>
        <Button variant="primary" onClick={() => void onCreate()}>
          <Plus className="size-4" /> Szene
        </Button>
      </div>
      {scenes.length === 0 ? (
        <EmptyState icon={<Clapperboard />} text="Noch keine Szenen. Plane Kampf-, Sozial- und Erkundungs-Encounter." />
      ) : (
        <>
          <SceneFlow scenes={scenes} />
          <div className="space-y-2">
            {scenes.map((s, i) => {
              const enemies = (s.participants ?? [])
                .filter((p) => p.role === 'enemy')
                .map((p) => ({ challenge: npcById.get(p.npc_id)?.challenge, count: p.count ?? 1 }))
              const enc = enemies.length ? evaluateEncounter(enemies, levels) : null
              return (
                <Link key={s.id} to={`/szenen/${s.id}`} className={cn('flex items-center gap-4 rounded-lg border border-border bg-panel p-3 hover:border-accent', s.status !== 'planned' && 'opacity-70')}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-panel-2 text-sm tabular-nums">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{s.title}</div>
                    <div className="text-xs text-muted">
                      {SCENE_TYPE[s.type ?? 'combat']} · {SCENE_STATUS[s.status ?? 'planned']}
                      {(s.participants?.length ?? 0) > 0 && ` · ${s.participants!.length} Beteiligte`}
                    </div>
                  </div>
                  {enc && <span className="text-xs text-muted">{DIFFICULTY_LABEL[enc.difficulty]} · {enc.xp} EP</span>}
                </Link>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function AdventureQuests({ adventureId }: { adventureId: number }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: quests = [] } = useQuests(cid, { adventure_id: adventureId })
  const create = useCreateQuest(cid)
  const navigate = useNavigate()
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          variant="primary"
          onClick={async () => {
            const q = await create.mutateAsync({ title: 'Neue Quest', adventure_id: adventureId, type: 'main' })
            navigate(`/quests/${q.id}`)
          }}
        >
          <Plus className="size-4" /> Quest
        </Button>
      </div>
      {quests.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border py-8 text-center text-sm text-muted">Noch keine Quests in diesem Abenteuer.</p>
      ) : (
        quests.map((q) => (
          <Link key={q.id} to={`/quests/${q.id}`} className="flex items-center justify-between rounded-lg border border-border bg-panel p-3 hover:border-accent">
            <span className="font-medium">{q.title}</span>
            <Badge className={QUEST_STATUS[q.status ?? 'open'].className}>{QUEST_STATUS[q.status ?? 'open'].label}</Badge>
          </Link>
        ))
      )}
    </div>
  )
}

/**
 * Leseansicht des Abenteuers (Phase 3): Ziel, Zusammenfassung, Ausgänge; Aufhänger zum Abhaken
 * und beteiligte Fraktionen. Doppelklick auf einen Abschnitt öffnet das Formular.
 */
function AdventureRead({ adventure, onEdit, onHooks }: { adventure: Adventure; onEdit: (field?: string) => void; onHooks: (h: NonNullable<Adventure['hooks']>) => void }) {
  const cid = useApp((s) => s.campaignId)
  const { data: pcs = [] } = usePcs(cid)
  const { data: allFactions = [] } = useFactions(cid)
  const hooks = adventure.hooks ?? []
  const factions = (adventure.factions ?? []).map((f) => ({ f, faction: allFactions.find((x) => x.id === f.faction_id) })).filter((x) => x.faction)
  const empty = ![adventure.main_goal, adventure.summary, adventure.possible_outcomes, adventure.dm_notes].some((v) => plainText(v).trim()) && !hooks.length
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,22rem)]" data-testid="adventure-read">
      <div className="space-y-3">
        <ReadBlock label="Hauptziel" value={adventure.main_goal} onEdit={onEdit} />
        <ReadBlock label="Zusammenfassung" value={adventure.summary} onEdit={onEdit} />
        <ReadBlock label="Mögliche Ausgänge" value={adventure.possible_outcomes} onEdit={onEdit} />
        <ReadBlock label="DM-Notizen" value={adventure.dm_notes} tone="secret" onEdit={onEdit} />
        {empty && <ReadEmptyHint onEdit={() => onEdit('Hauptziel')} />}
      </div>
      <div className="space-y-3">
        {hooks.length > 0 && (
          <ReadBlock label="Aufhänger" onEdit={() => onEdit()}>
            <ul className="space-y-1.5 text-sm">
              {hooks.map((h, i) => (
                <li key={i} className={cn('flex items-start gap-2', h.used && 'opacity-60')}>
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--accent)]"
                    checked={h.used ?? false}
                    aria-label={`genutzt: ${h.text}`}
                    onChange={(e) => onHooks(hooks.map((x, j) => (j === i ? { ...x, used: e.target.checked } : x)))}
                    onDoubleClick={(e) => e.stopPropagation()}
                  />
                  <span className={cn('flex-1', h.used && 'line-through')}>
                    {h.text}
                    {h.pc_id && <span className="text-xs text-muted"> · {pcs.find((p) => p.id === h.pc_id)?.name}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </ReadBlock>
        )}
        {factions.length > 0 && (
          <ReadBlock label="Beteiligte Fraktionen" onEdit={() => onEdit()}>
            <ul className="space-y-1 text-sm">
              {factions.map(({ f, faction }) => (
                <li key={f.faction_id}>
                  <Link to={`/fraktionen/${faction!.id}`} className="hover:text-accent">
                    {faction!.name}
                  </Link>
                  {f.role && <span className="text-xs text-muted"> · {f.role}</span>}
                </li>
              ))}
            </ul>
          </ReadBlock>
        )}
      </div>
    </div>
  )
}
