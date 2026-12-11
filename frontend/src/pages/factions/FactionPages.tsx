import { Flag } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { type Faction, type FactionPatch, useCreateFaction, useFaction, useFactions, useNpcs, useUpdateFaction } from '@/api/entities'
import { RichTextField } from '@/components/RichText'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { EntityHeader } from '@/components/EntityHeader'
import { Toggle } from '@/components/fields'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { Portrait } from '@/components/Portrait'
import { Button, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { NPC_STATUS } from '@/lib/dnd'
import { useApp } from '@/stores/app'

export function FactionListPage() {
  useTab('Fraktionen')
  const cid = useApp((s) => s.campaignId)!
  const { data: factions = [] } = useFactions(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const create = useCreateFaction(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')

  const members = useMemo(() => {
    const m = new Map<number, number>()
    for (const n of npcs) if (n.faction_id) m.set(n.faction_id, (m.get(n.faction_id) ?? 0) + 1)
    return m
  }, [npcs])
  const filtered = factions.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()))

  async function onCreate() {
    const f = await create.mutateAsync({ name: 'Neue Fraktion' })
    navigate(`/fraktionen/${f.id}`)
  }
  useHotkey('alt+n', onCreate)

  return (
    <ListLayout
      title="Fraktionen"
      count={factions.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Fraktion"
      empty={
        <EmptyState
          icon={<Flag />}
          text="Noch keine Fraktionen. Gilden, Kulte, Adelshäuser …"
          action={<Button onClick={onCreate}>Erste Fraktion anlegen</Button>}
        />
      }
    >
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
        {filtered.map((f) => (
          <Link key={f.id} to={`/fraktionen/${f.id}`} className="flex gap-4 rounded-lg border border-border bg-panel p-4 hover:border-accent">
            <Portrait mediaId={f.emblem_media_id} name={f.name} className="size-14" />
            <div className="min-w-0">
              <div className="truncate font-semibold">{f.name}</div>
              <div className="text-xs text-muted">{members.get(f.id) ?? 0} Mitglieder</div>
              {f.goals && <p className="mt-1 line-clamp-2 text-xs text-muted">{f.goals}</p>}
            </div>
          </Link>
        ))}
      </div>
    </ListLayout>
  )
}

export function FactionDetailPage() {
  const id = Number(useParams().id)
  const { data: faction, isError } = useFaction(id)
  if (isError) return <div className="p-8 text-muted">Fraktion nicht gefunden.</div>
  if (!faction) return null
  return <FactionEditor key={faction.id} faction={faction} />
}

function FactionEditor({ faction }: { faction: Faction }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateFaction(faction.id)
  const { draft, set, state } = useEntityDraft<Faction>(faction, (p) => update.mutateAsync(p as FactionPatch))
  const { data: members = [] } = useNpcs(cid, { faction_id: faction.id })
  useTab(draft.name)

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <EntityHeader
        kind="factions"
        id={faction.id}
        listPath="/fraktionen"
        name={draft.name}
        onName={(v) => set('name', v)}
        portraitId={draft.emblem_media_id}
        onPortrait={(v) => set('emblem_media_id', v)}
        saveState={state}
        subtitle={`${members.length} Mitglieder`}
      />
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <RichTextField label="Beschreibung" rows={6} value={draft.description} onChange={(v) => set('description', v)} />
          <RichTextField label="Ziele" value={draft.goals} onChange={(v) => set('goals', v)} />
          <RichTextField label="Geheimnisse" tone="secret" value={draft.secrets} onChange={(v) => set('secrets', v)} />
          <DmOnlyHint />
          <Toggle
            label="Den Spielern bekannt"
            checked={draft.known_to_players ?? false}
            onChange={(v) => set('known_to_players', v)}
          />
        </div>
        <aside>
          <Label>Mitglieder</Label>
          <div className="space-y-1">
            {members.map((n) => (
              <Link key={n.id} to={`/npcs/${n.id}`} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-panel-2">
                <Portrait mediaId={n.portrait_media_id} name={n.name} className="size-7 rounded-full text-[10px]" />
                <span className="flex-1 truncate">{n.name}</span>
                <span className="text-xs text-muted">{NPC_STATUS[n.status ?? 'alive'].label}</span>
              </Link>
            ))}
            {members.length === 0 && <p className="text-sm text-muted">Noch keine – ordne NPCs dieser Fraktion zu.</p>}
          </div>
        </aside>
      </div>
    </div>
  )
}
