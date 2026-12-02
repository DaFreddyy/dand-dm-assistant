import { LayoutTemplate, Users } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { type NPC, useCreateNpc, useFactions, useNpcs } from '@/api/entities'
import { Badge } from '@/components/EntityHeader'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { Portrait } from '@/components/Portrait'
import { TemplatePalette } from '@/components/TemplateDnD'
import { useApplyTemplate, useTemplateDrop } from '@/hooks/useTemplateDrop'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { NPC_STATUS, type NpcStatus } from '@/lib/dnd'
import { useApp } from '@/stores/app'

const selectClass = 'h-9 rounded-md border border-border bg-panel px-2 text-sm'

export function NpcListPage() {
  useTab('NPCs')
  const cid = useApp((s) => s.campaignId)!
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<NpcStatus | ''>('')
  const [factionId, setFactionId] = useState<number | ''>('')
  const deferredQ = useDeferredValue(q)

  const filters = {
    ...(deferredQ.trim() && { q: deferredQ.trim() }),
    ...(status && { npc_status: status }),
    ...(factionId !== '' && { faction_id: factionId }),
  }
  const { data: npcs = [] } = useNpcs(cid, filters)
  const { data: all = [] } = useNpcs(cid)
  const { data: factions = [] } = useFactions(cid)
  const factionName = new Map(factions.map((f) => [f.id, f.name]))

  const create = useCreateNpc(cid)
  const navigate = useNavigate()
  async function onCreate() {
    const npc = await create.mutateAsync({
      name: 'Neuer NPC',
      ...(factionId !== '' && { faction_id: factionId }),
    })
    navigate(`/npcs/${npc.id}`)
  }
  useHotkey('alt+n', onCreate)

  const hasFilter = Boolean(q || status || factionId !== '')
  const [palette, setPalette] = useState(true)

  return (
    <ListLayout
      title="NPCs"
      count={all.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="NPC"
      filters={
        <>
          <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as NpcStatus | '')}>
            <option value="">Alle Status</option>
            {Object.entries(NPC_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          {factions.length > 0 && (
            <select
              aria-label="Fraktion"
              className={selectClass}
              value={factionId}
              onChange={(e) => setFactionId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Alle Fraktionen</option>
              {factions.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}
          <Button
            variant={palette ? 'secondary' : 'ghost'}
            onClick={() => setPalette((p) => !p)}
            title="Vorlagen einblenden und auf NPCs ziehen"
            aria-pressed={palette}
          >
            <LayoutTemplate className="size-4" /> Vorlagen
          </Button>
        </>
      }
      empty={
        !hasFilter && (
          <EmptyState
            icon={<Users />}
            text="Noch keine NPCs. Händler, Schurken, Auftraggeber – leg los."
            action={<Button onClick={onCreate}>Ersten NPC anlegen</Button>}
          />
        )
      }
    >
      <div className={cn('grid gap-6', palette && 'lg:grid-cols-[1fr_240px]')}>
        {npcs.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">Keine NPCs für diesen Filter.</p>
        ) : (
          <div className="self-start overflow-hidden rounded-lg border border-border">
            {npcs.map((npc) => (
              <NpcRow key={npc.id} npc={npc} faction={npc.faction_id ? factionName.get(npc.faction_id) : undefined} />
            ))}
          </div>
        )}
        {palette && <TemplatePalette className="lg:sticky lg:top-4 lg:self-start" />}
      </div>
    </ListLayout>
  )
}

function NpcRow({ npc, faction }: { npc: NPC; faction?: string }) {
  const status = NPC_STATUS[npc.status ?? 'alive']
  const apply = useApplyTemplate()
  const drop = useTemplateDrop((id) => void apply(npc, id))
  return (
    <Link
      to={`/npcs/${npc.id}`}
      {...drop.props}
      className={cn(
        'flex items-center gap-4 border-b border-border bg-panel px-4 py-3 last:border-b-0 hover:bg-panel-2',
        drop.over && 'bg-accent/10 outline-2 -outline-offset-2 outline-accent outline-dashed',
      )}
    >
      <Portrait mediaId={npc.portrait_media_id} name={npc.name} className="size-11 rounded-full text-sm" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">
          {npc.name}
          {npc.is_generic && <span className="ml-2 text-xs text-muted">(Gegnertyp)</span>}
        </div>
        <div className="truncate text-xs text-muted">
          {[npc.title, faction, npc.template_name && `Vorlage: ${npc.template_name}`].filter(Boolean).join(' · ') || '—'}
        </div>
      </div>
      <div className="hidden text-xs text-muted tabular-nums sm:block">
        {npc.ac != null && <>RK {npc.ac}</>}
        {npc.hp_max != null && <> · TP {npc.hp_max}</>}
      </div>
      <Badge className={status.className}>{status.label}</Badge>
    </Link>
  )
}
