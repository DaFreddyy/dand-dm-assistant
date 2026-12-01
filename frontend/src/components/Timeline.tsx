import { MapPin, Pencil, Trash2, Users } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useNpcs, usePcs } from '@/api/entities'
import { type Interaction, type InteractionFilters, useInteractions, useSessions } from '@/api/memory'
import { useLocations } from '@/api/world'
import { Portrait } from '@/components/Portrait'
import { RichTextView } from '@/components/RichText'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useCapture } from '@/stores/capture'
import { useToasts } from '@/stores/toast'
import { useQueryClient } from '@tanstack/react-query'

/** Chronologische Begegnungen, gruppiert nach Sitzung. */
export function Timeline({ filters = {}, emptyText }: { filters?: InteractionFilters; emptyText?: string }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: interactions = [], isPending } = useInteractions(cid, filters)
  const { data: sessions = [] } = useSessions(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: pcs = [] } = usePcs(cid)
  const { data: locations = [] } = useLocations(cid)
  const [params] = useSearchParams()
  const highlight = Number(params.get('eintrag')) || null

  const sessionById = useMemo(() => new Map(sessions.map((s) => [s.id, s])), [sessions])
  const npcById = useMemo(() => new Map(npcs.map((n) => [n.id, n])), [npcs])
  const pcById = useMemo(() => new Map(pcs.map((p) => [p.id, p])), [pcs])
  const locationName = useMemo(() => new Map(locations.map((l) => [l.id, l.name])), [locations])

  const groups = useMemo(() => {
    const out: { key: string; sessionId: number | null; items: Interaction[] }[] = []
    for (const i of interactions) {
      const key = String(i.session_id ?? 'none')
      const last = out[out.length - 1]
      if (last?.key === key) last.items.push(i)
      else out.push({ key, sessionId: i.session_id ?? null, items: [i] })
    }
    return out
  }, [interactions])

  useEffect(() => {
    if (highlight) document.getElementById(`interaction-${highlight}`)?.scrollIntoView({ block: 'center' })
  }, [highlight, interactions.length])

  if (!isPending && interactions.length === 0) {
    return <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted">{emptyText ?? 'Noch keine Begegnungen erfasst.'}</p>
  }

  return (
    <div className="space-y-6">
      {groups.map((g) => {
        const s = g.sessionId ? sessionById.get(g.sessionId) : undefined
        return (
          <section key={g.key}>
            <h3 className="mb-2 flex items-baseline gap-2 text-sm font-semibold">
              {s ? (
                <Link to={`/sitzungen/${s.id}`} className="hover:text-accent">
                  Sitzung {s.number}
                  {s.title && <span className="font-normal text-muted"> · {s.title}</span>}
                </Link>
              ) : (
                <span className="text-muted">Ohne Sitzung</span>
              )}
              {s?.ingame_date && <span className="text-xs font-normal text-muted">{s.ingame_date}</span>}
            </h3>
            <ol className="relative space-y-2 border-l border-border pl-5">
              {g.items.map((i) => (
                <InteractionCard
                  key={i.id}
                  interaction={i}
                  highlighted={i.id === highlight}
                  locationName={i.location_id ? locationName.get(i.location_id) : undefined}
                  npcs={i.npc_ids?.map((id) => npcById.get(id)).filter((n) => n !== undefined) ?? []}
                  pcs={i.pc_ids?.map((id) => pcById.get(id)).filter((p) => p !== undefined) ?? []}
                />
              ))}
            </ol>
          </section>
        )
      })}
    </div>
  )
}

function InteractionCard({
  interaction: i,
  npcs,
  pcs,
  highlighted,
  locationName,
}: {
  locationName?: string
  interaction: Interaction
  npcs: { id: number; name: string; portrait_media_id?: number | null }[]
  pcs: { id: number; name: string }[]
  highlighted: boolean
}) {
  const openEdit = useCapture((s) => s.openEdit)
  const toast = useToasts((s) => s.show)
  const qc = useQueryClient()
  const refresh = () => qc.invalidateQueries({ queryKey: ['interactions'] })

  async function remove() {
    await fetch(`/api/interactions/${i.id}`, { method: 'DELETE' })
    await refresh()
    toast('Begegnung gelöscht', {
      label: 'Rückgängig',
      run: () => void fetch(`/api/interactions/${i.id}/restore`, { method: 'POST' }).then(refresh),
    })
  }

  return (
    <li
      id={`interaction-${i.id}`}
      className={cn(
        'group relative rounded-lg border border-border bg-panel p-3',
        highlighted && 'border-accent ring-1 ring-accent',
      )}
    >
      <span className="absolute top-4 -left-[25px] size-2.5 rounded-full border-2 border-bg bg-accent" />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <RichTextView value={i.summary} className="text-sm" />
          {i.details && <RichTextView value={i.details} className="mt-1 text-xs text-muted" />}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            {(locationName || i.place) && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3" />
                {locationName && (
                  <Link to={`/orte/${i.location_id}`} className="hover:text-accent">
                    {locationName}
                  </Link>
                )}
                {locationName && i.place && ' · '}
                {i.place}
              </span>
            )}
            {i.ingame_date && <span>{i.ingame_date}</span>}
            {npcs.map((n) => (
              <Link key={n.id} to={`/npcs/${n.id}`} className="inline-flex items-center gap-1 hover:text-accent">
                <Portrait mediaId={n.portrait_media_id} name={n.name} className="size-4 rounded-full text-[7px]" />
                {n.name}
              </Link>
            ))}
            <span className="inline-flex items-center gap-1">
              <Users className="size-3" />
              {i.whole_party ? 'ganze Gruppe' : pcs.map((p) => p.name).join(', ') || '–'}
            </span>
          </div>
        </div>
        <div className="flex opacity-0 transition-opacity group-hover:opacity-100">
          <Button size="icon" variant="ghost" aria-label="Bearbeiten" onClick={() => openEdit(i)}>
            <Pencil className="size-3.5" />
          </Button>
          <Button size="icon" variant="ghost" aria-label="Löschen" onClick={() => void remove()}>
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </li>
  )
}
