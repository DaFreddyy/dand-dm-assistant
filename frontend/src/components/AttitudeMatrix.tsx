import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { useNpcs, usePcs } from '@/api/entities'
import { ATTITUDES, type AttitudeValue, useCurrentAttitudes } from '@/api/memory'
import { Portrait } from '@/components/Portrait'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

/** Beziehungsmatrix: aktuelle Haltung jedes NPC gegenüber Gruppe und einzelnen Charakteren – direkt änderbar. */
export function AttitudeMatrix({ npcIds, showAll = false }: { npcIds?: number[]; showAll?: boolean }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: attitudes = [] } = useCurrentAttitudes(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: pcs = [] } = usePcs(cid)
  const qc = useQueryClient()
  const activePcs = pcs.filter((p) => p.is_active !== false)

  const current = new Map(attitudes.map((a) => [`${a.npc_id}:${a.pc_id ?? 'g'}`, a]))
  const withAttitude = new Set(attitudes.map((a) => a.npc_id))
  const rows = npcs.filter((n) => (npcIds ? npcIds.includes(n.id) : showAll || withAttitude.has(n.id)))

  async function set(npcId: number, pcId: number | null, attitude: AttitudeValue) {
    await fetch(`/api/npcs/${npcId}/attitudes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pc_id: pcId, attitude }),
    })
    await qc.invalidateQueries({ queryKey: ['attitudes'] })
  }

  if (rows.length === 0)
    return (
      <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted">
        Noch keine Haltungen erfasst. Haltungen änderst du beim Erfassen einer Begegnung oder auf der NPC-Seite.
      </p>
    )

  const cols: { id: number | null; name: string }[] = [{ id: null, name: 'Gruppe' }, ...activePcs]

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-sm">
        <thead className="bg-panel-2 text-xs text-muted">
          <tr>
            <th className="px-3 py-2 text-left font-medium">NPC</th>
            {cols.map((c) => (
              <th key={c.id ?? 'g'} className="px-2 py-2 text-left font-medium">
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((n) => (
            <tr key={n.id} className="border-t border-border bg-panel">
              <td className="px-3 py-2">
                <Link to={`/npcs/${n.id}`} className="flex items-center gap-2 hover:text-accent">
                  <Portrait mediaId={n.portrait_media_id} name={n.name} className="size-6 rounded-full text-[9px]" />
                  {n.name}
                </Link>
              </td>
              {cols.map((c) => {
                const a = current.get(`${n.id}:${c.id ?? 'g'}`)
                const style = a ? ATTITUDES[a.attitude] : null
                return (
                  <td key={c.id ?? 'g'} className="px-2 py-1.5">
                    <select
                      aria-label={`Haltung ${n.name} gegenüber ${c.name}`}
                      title={a?.reason ?? undefined}
                      value={a?.attitude ?? ''}
                      onChange={(e) => e.target.value && void set(n.id, c.id, e.target.value as AttitudeValue)}
                      className={cn(
                        'h-7 rounded-full border px-2 text-xs',
                        style ? style.className : 'border-border bg-transparent text-muted',
                      )}
                    >
                      <option value="">{c.id === null ? '–' : 'wie Gruppe'}</option>
                      {Object.entries(ATTITUDES).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
