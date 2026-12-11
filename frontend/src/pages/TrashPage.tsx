import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api, unwrap } from '@/api/client'
import type { components } from '@/api/schema'
import { Button } from '@/components/ui'
import { useTab } from '@/hooks/useTab'
import { deletedLabel } from '@/lib/trash'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

type TrashEntry = components['schemas']['TrashEntryOut']

/**
 * Papierkorb: alles, was in dieser Kampagne gelöscht wurde, mit „Wiederherstellen“. Endgültig
 * gelöscht wird nichts – Gelöschtes stört nur nicht mehr in Listen und Auswahlfeldern.
 */
export function TrashPage() {
  useTab('Papierkorb')
  const cid = useApp((s) => s.campaignId)
  const qc = useQueryClient()
  const toast = useToasts((s) => s.show)
  const [kind, setKind] = useState<string | null>(null)
  const { data: items = [] } = useQuery({
    queryKey: ['trash', cid],
    enabled: cid !== null,
    queryFn: async () => unwrap(await api.GET('/api/campaigns/{campaign_id}/trash', { params: { path: { campaign_id: cid! } } })),
  })
  const restore = useMutation({
    mutationFn: async (e: TrashEntry) => {
      const res = await fetch(e.restore_path, { method: 'POST' })
      if (!res.ok) throw new Error('Wiederherstellen fehlgeschlagen')
    },
    onSuccess: (_, e) => {
      toast(`„${e.title}“ wiederhergestellt`)
      void qc.invalidateQueries() // die Art kann überall auftauchen (Listen, Auswahlfelder, Suche)
    },
    onError: (err) => toast(err.message),
  })
  const kinds = [...new Map(items.map((i) => [i.kind, i.kind_label])).entries()]
  const shown = kind ? items.filter((i) => i.kind === kind) : items

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-8">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-semibold">
          <Trash2 className="size-5 text-muted" /> Papierkorb <span className="text-base font-normal text-muted">({items.length})</span>
        </h1>
        <p className="mt-1 text-sm text-muted">Gelöschtes bleibt erhalten und lässt sich hier zurückholen. Es taucht nur nicht mehr in Listen und Auswahlfeldern auf.</p>
      </header>
      {kinds.length > 1 && (
        <div className="flex flex-wrap gap-1 text-sm" role="radiogroup" aria-label="Art">
          {[[null, 'Alle'] as const, ...kinds].map(([k, label]) => (
            <button
              key={k ?? 'all'}
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={cn('rounded-full border px-3 py-0.5', kind === k ? 'border-accent bg-accent/15 text-fg' : 'border-border text-muted hover:text-fg')}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted">Der Papierkorb ist leer.</p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-panel" data-testid="trash-list">
          {shown.map((e) => (
            <li key={`${e.kind}:${e.id}`} className="flex items-center gap-3 px-4 py-2.5">
              <span className="w-28 shrink-0 text-xs text-muted">{e.kind_label}</span>
              <span className="min-w-0 flex-1 truncate">{e.title}</span>
              <span className="shrink-0 text-xs text-muted">{deletedLabel(e.deleted_at)}</span>
              <Button size="sm" onClick={() => restore.mutate(e)} disabled={restore.isPending}>
                <RotateCcw className="size-4" /> Wiederherstellen
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
