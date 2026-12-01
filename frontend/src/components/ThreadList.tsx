import { Check, RotateCcw, X } from 'lucide-react'
import { Link } from 'react-router'
import { useNpcs, usePcs } from '@/api/entities'
import { THREAD_KINDS, type Thread, useThreads, useUpdateThread } from '@/api/memory'
import { RichTextView } from '@/components/RichText'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const KIND_CLASS: Record<string, string> = {
  promise: 'text-sky-700 dark:text-sky-400 border-sky-500/40',
  debt: 'text-amber-700 dark:text-amber-400 border-amber-500/40',
  rumor: 'text-violet-700 dark:text-violet-300 border-violet-400/40',
  consequence: 'text-danger border-danger/40',
}

export function ThreadList({ status }: { status: Thread['status'] | 'all' }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: threads = [] } = useThreads(cid, status === 'all' ? {} : { thread_status: status })
  const { data: npcs = [] } = useNpcs(cid)
  const { data: pcs = [] } = usePcs(cid)
  const update = useUpdateThread()
  const npcName = new Map(npcs.map((n) => [n.id, n.name]))
  const pcName = new Map(pcs.map((p) => [p.id, p.name]))

  if (threads.length === 0)
    return <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted">Keine Einträge.</p>

  return (
    <ul className="space-y-2">
      {threads.map((t) => (
        <li key={t.id} className={cn('flex items-start gap-3 rounded-lg border border-border bg-panel p-3', t.status !== 'open' && 'opacity-60')}>
          <span className={cn('mt-0.5 rounded-full border px-2 py-0.5 text-[11px] font-medium', KIND_CLASS[t.kind ?? 'promise'])}>
            {THREAD_KINDS[t.kind ?? 'promise']}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <RichTextView value={t.description} className={cn(t.status !== 'open' && 'line-through')} />
            <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted">
              {t.npc_id && (
                <Link to={`/npcs/${t.npc_id}`} className="hover:text-accent">
                  NPC: {npcName.get(t.npc_id) ?? '?'}
                </Link>
              )}
              <span>{t.pc_id ? `betrifft ${pcName.get(t.pc_id) ?? '?'}` : 'betrifft die Gruppe'}</span>
              {t.due_note && <span>Frist: {t.due_note}</span>}
              {t.origin_interaction_id && (
                <Link to={`/gedaechtnis?eintrag=${t.origin_interaction_id}`} className="hover:text-accent">
                  → Begegnung
                </Link>
              )}
            </div>
          </div>
          {t.status === 'open' ? (
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: t.id, status: 'resolved' })} title="Erledigt">
                <Check className="size-4" /> erledigt
              </Button>
              <Button size="icon" variant="ghost" onClick={() => update.mutate({ id: t.id, status: 'dropped' })} title="Verworfen" aria-label="Verwerfen">
                <X className="size-4" />
              </Button>
            </div>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: t.id, status: 'open' })}>
              <RotateCcw className="size-4" /> wieder öffnen
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}
