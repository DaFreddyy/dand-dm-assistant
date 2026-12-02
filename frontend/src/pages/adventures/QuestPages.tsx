import { BookMarked, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  QUEST_STATUS,
  QUEST_TYPE,
  type Quest,
  type QuestPatch,
  type QuestStatus,
  type QuestType,
  useAddQuestUpdate,
  useAdventures,
  useCreateQuest,
  useQuest,
  useQuests,
  useUpdateQuest,
} from '@/api/adventures'
import { useNpcs } from '@/api/entities'
import { useSessions } from '@/api/memory'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { Badge, EntityHeader } from '@/components/EntityHeader'
import { PresentButton } from '@/components/PresentButton'
import { LocationSelect } from '@/components/LocationSelect'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { RewardsEditor } from '@/components/RewardsEditor'
import { RichTextField, RichTextView } from '@/components/RichText'
import { Button, Input, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const selectClass = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm'
type Filter = QuestStatus | 'current' | 'all'

export function QuestListPage() {
  useTab('Quests')
  const cid = useApp((s) => s.campaignId)!
  const { data: quests = [] } = useQuests(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const create = useCreateQuest(cid)
  const update = useUpdateQuest()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('current')
  const npcName = new Map(npcs.map((n) => [n.id, n.name]))

  async function onCreate() {
    const quest = await create.mutateAsync({ title: 'Neue Quest' })
    navigate(`/quests/${quest.id}`)
  }
  useHotkey('alt+n', onCreate)

  const filtered = quests.filter(
    (x) =>
      x.title.toLowerCase().includes(q.trim().toLowerCase()) &&
      (filter === 'all' || (filter === 'current' ? x.status === 'open' || x.status === 'active' : x.status === filter)),
  )

  return (
    <ListLayout
      title="Quests"
      count={quests.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Quest"
      filters={
        <>
          <PresentButton
            body={{ mode: 'quests', campaign_id: cid }}
            label="Aktive Quests zeigen"
            shownLabel="Quests ausblenden"
            toastText="Aktive Quests werden gezeigt"
            title="Spieler sehen alle aktiven Quests mit Titel und Spielerformulierung"
          />
          <select aria-label="Status-Filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className="h-9 rounded-md border border-border bg-panel px-2 text-sm">
            <option value="current">Offen & aktiv</option>
            <option value="all">Alle</option>
            {Object.entries(QUEST_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </>
      }
      empty={
        <EmptyState icon={<BookMarked />} text="Noch keine Quests." action={<Button onClick={onCreate}>Erste Quest anlegen</Button>} />
      }
    >
      <div className="space-y-2">
        {filtered.map((x) => {
          const st = QUEST_STATUS[x.status ?? 'open']
          return (
            <div key={x.id} className={cn('flex items-center gap-3 rounded-lg border border-border bg-panel p-3', (x.status === 'completed' || x.status === 'failed') && 'opacity-60')}>
              <Link to={`/quests/${x.id}`} className="min-w-0 flex-1 hover:text-accent">
                <div className="font-medium">
                  {x.title}
                  {x.type === 'main' && <span className="ml-2 text-xs text-accent">Hauptquest</span>}
                </div>
                <div className="text-xs text-muted">
                  {[x.giver_npc_id && `von ${npcName.get(x.giver_npc_id)}`, x.updates?.length ? `${x.updates.length} Einträge` : null]
                    .filter(Boolean)
                    .join(' · ') || QUEST_TYPE[x.type ?? 'side']}
                </div>
              </Link>
              <select
                aria-label={`Status ${x.title}`}
                value={x.status ?? 'open'}
                onChange={(e) => update.mutate({ id: x.id, status: e.target.value as QuestStatus })}
                className={cn('h-7 rounded-full border bg-transparent px-2 text-xs', st.className)}
              >
                {Object.entries(QUEST_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )
        })}
        {filtered.length === 0 && <p className="py-8 text-center text-sm text-muted">Keine Quests für diesen Filter.</p>}
      </div>
    </ListLayout>
  )
}

export function QuestDetailPage() {
  const id = Number(useParams().id)
  const { data: quest, isError } = useQuest(id)
  if (isError) return <div className="p-8 text-muted">Quest nicht gefunden.</div>
  if (!quest) return null
  return <QuestEditor key={quest.id} quest={quest} />
}

function QuestEditor({ quest }: { quest: Quest }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateQuest()
  const addUpdate = useAddQuestUpdate()
  const { data: adventures = [] } = useAdventures(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: sessions = [] } = useSessions(cid)
  const { draft, set, state } = useEntityDraft<Quest>(quest, (p) => update.mutateAsync({ id: quest.id, ...(p as QuestPatch) }))
  const [note, setNote] = useState('')
  const [noteSession, setNoteSession] = useState<number | null>(sessions[0]?.id ?? null)
  useTab(draft.title)
  const st = QUEST_STATUS[draft.status ?? 'open']
  const sessionLabel = new Map(sessions.map((s) => [s.id, `Sitzung ${s.number}`]))

  function submitNote() {
    if (!note.trim()) return
    addUpdate.mutate({ questId: quest.id, text: note.trim(), session_id: noteSession ?? sessions[0]?.id ?? null })
    setNote('')
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      <EntityHeader
        kind="quests"
        id={quest.id}
        listPath="/quests"
        name={draft.title}
        onName={(v) => set('title', v)}
        saveState={state}
        actions={
          <PresentButton
            body={{ mode: 'quests', quest_id: quest.id }}
            label="Quest zeigen"
            toastText="Quest wird gezeigt (nur Titel und Spielerformulierung)"
          />
        }
        subtitle={QUEST_TYPE[draft.type ?? 'side']}
        badges={<Badge className={st.className}>{st.label}</Badge>}
      />
      <section className="grid gap-3 sm:grid-cols-5">
        <div>
          <Label htmlFor="q-status">Status</Label>
          <select id="q-status" className={selectClass} value={draft.status ?? 'open'} onChange={(e) => set('status', e.target.value as QuestStatus)}>
            {Object.entries(QUEST_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="q-type">Art</Label>
          <select id="q-type" className={selectClass} value={draft.type ?? 'side'} onChange={(e) => set('type', e.target.value as QuestType)}>
            {Object.entries(QUEST_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="q-adv">Abenteuer</Label>
          <select id="q-adv" className={selectClass} value={draft.adventure_id ?? ''} onChange={(e) => set('adventure_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">– keins –</option>
            {adventures.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="q-giver">Auftraggeber</Label>
          <select id="q-giver" className={selectClass} value={draft.giver_npc_id ?? ''} onChange={(e) => set('giver_npc_id', e.target.value ? Number(e.target.value) : null)}>
            <option value="">– niemand –</option>
            {npcs.map((n) => (
              <option key={n.id} value={n.id}>
                {n.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="q-loc">Ort</Label>
          <LocationSelect id="q-loc" value={draft.location_id} onChange={(v) => set('location_id', v)} />
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          <RichTextField label="Beschreibung (DM)" rows={5} value={draft.description} onChange={(v) => set('description', v)} />
          <RichTextField
            label="So kennen die Spieler die Quest"
            rows={3}
            value={draft.player_description}
            onChange={(v) => set('player_description', v)}
            placeholder="Für die Spieleransicht und Rückblicke"
          />
          <RichTextField label="DM-Notizen" tone="secret" rows={3} value={draft.dm_notes} onChange={(v) => set('dm_notes', v)} />
          <DmOnlyHint />
          <section>
            <Label>Belohnungen</Label>
            <RewardsEditor questId={quest.id} />
          </section>
        </div>
        <aside className="space-y-3">
          <Label>Verlauf</Label>
          <div className="space-y-1.5">
            <Input
              aria-label="Neuer Eintrag"
              placeholder="Was hat sich getan? (Enter)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitNote()}
            />
            <div className="flex gap-2">
              <select aria-label="Sitzung" value={noteSession ?? sessions[0]?.id ?? ''} onChange={(e) => setNoteSession(e.target.value ? Number(e.target.value) : null)} className="h-8 flex-1 rounded-md border border-border bg-panel px-2 text-xs">
                <option value="">ohne Sitzung</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    Sitzung {s.number}
                  </option>
                ))}
              </select>
              <Button size="sm" onClick={submitNote} disabled={!note.trim()}>
                <Send className="size-3.5" /> Eintragen
              </Button>
            </div>
          </div>
          <ol className="space-y-2 border-l border-border pl-4">
            {[...(quest.updates ?? [])].reverse().map((u) => (
              <li key={u.id} className="text-sm">
                <div className="text-[11px] text-muted">
                  {u.session_id ? sessionLabel.get(u.session_id) : new Date(u.created_at).toLocaleDateString('de-DE')}
                </div>
                <RichTextView value={u.text} />
              </li>
            ))}
            {(quest.updates?.length ?? 0) === 0 && <li className="text-xs text-muted">Noch keine Einträge.</li>}
          </ol>
        </aside>
      </div>
    </div>
  )
}
