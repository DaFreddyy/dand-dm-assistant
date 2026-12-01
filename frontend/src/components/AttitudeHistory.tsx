import { usePcs } from '@/api/entities'
import { ATTITUDES, useAttitudeHistory } from '@/api/memory'
import { Link } from 'react-router'
import { useApp } from '@/stores/app'

/** Verlauf der Haltungsänderungen eines NPC (neueste zuerst). */
export function AttitudeHistory({ npcId }: { npcId: number }) {
  const cid = useApp((s) => s.campaignId)
  const { data = [] } = useAttitudeHistory(npcId)
  const { data: pcs = [] } = usePcs(cid)
  const pcName = new Map(pcs.map((p) => [p.id, p.name]))
  if (data.length === 0) return null
  return (
    <details className="rounded-lg border border-border bg-panel p-3 text-sm">
      <summary className="cursor-pointer text-muted">Verlauf ({data.length} Änderungen)</summary>
      <ul className="mt-2 space-y-1">
        {data.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-xs text-muted">{new Date(a.recorded_at).toLocaleDateString('de-DE')}</span>
            <span className={`rounded-full border px-2 py-0.5 text-xs ${ATTITUDES[a.attitude].className}`}>{ATTITUDES[a.attitude].label}</span>
            <span className="text-muted">gegenüber {a.pc_id ? pcName.get(a.pc_id) : 'der Gruppe'}</span>
            {a.reason && <span>– {a.reason}</span>}
            {a.interaction_id && (
              <Link to={`/gedaechtnis?eintrag=${a.interaction_id}`} className="text-xs text-accent hover:underline">
                → Begegnung
              </Link>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}
