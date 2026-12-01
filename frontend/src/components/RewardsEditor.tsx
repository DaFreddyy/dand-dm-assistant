import { Gem, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useRewardMutations, useRewards } from '@/api/adventures'
import { usePcs } from '@/api/entities'
import { Button, Input } from '@/components/ui'
import { useApp } from '@/stores/app'

/** Loot/Belohnungen einer Szene oder Quest – inkl. Zuteilung an einen Charakter. */
export function RewardsEditor({ sceneId, questId }: { sceneId?: number; questId?: number }) {
  const cid = useApp((s) => s.campaignId)!
  const filters = sceneId ? { scene_id: sceneId } : { quest_id: questId }
  const { data: rewards = [] } = useRewards(cid, filters)
  const { data: pcs = [] } = usePcs(cid)
  const { create, update, remove } = useRewardMutations(cid)
  const [name, setName] = useState('')
  const total = rewards.reduce((sum, r) => sum + (r.value_gp ?? 0), 0)

  function add() {
    if (!name.trim()) return
    create.mutate({ name: name.trim(), scene_id: sceneId ?? null, quest_id: questId ?? null })
    setName('')
  }

  return (
    <div className="space-y-2">
      {rewards.map((r) => (
        <div key={r.id} className="flex items-center gap-2 text-sm">
          <Gem className="size-4 shrink-0 text-amber-500" />
          <Input
            aria-label="Belohnung"
            defaultValue={r.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== r.name && update.mutate({ id: r.id, name: e.target.value.trim() })}
            className="h-8 min-w-0 flex-1"
          />
          <input
            aria-label="Wert in GM"
            type="number"
            min={0}
            placeholder="GM"
            defaultValue={r.value_gp ?? ''}
            onBlur={(e) => {
              const v = e.target.value === '' ? null : Number.parseInt(e.target.value, 10)
              if (v !== (r.value_gp ?? null)) update.mutate({ id: r.id, value_gp: v })
            }}
            className="h-8 w-20 rounded-md border border-border bg-panel px-2 text-right tabular-nums"
          />
          <select
            aria-label="Erhalten von"
            value={r.given_to_pc_id ?? ''}
            onChange={(e) => update.mutate({ id: r.id, given_to_pc_id: e.target.value ? Number(e.target.value) : null })}
            className="h-8 w-36 rounded-md border border-border bg-panel px-2 text-xs"
          >
            <option value="">– noch nicht vergeben –</option>
            {pcs.map((p) => (
              <option key={p.id} value={p.id}>
                → {p.name}
              </option>
            ))}
          </select>
          <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => remove.mutate(r.id)}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      <div className="flex gap-2">
        <Input
          aria-label="Neue Belohnung"
          placeholder="z. B. Heiltrank, 50 GM, Ring des Schutzes …"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          className="h-8"
        />
        <Button size="sm" onClick={add} disabled={!name.trim()}>
          <Plus className="size-4" /> Belohnung
        </Button>
      </div>
      {total > 0 && <p className="text-xs text-muted">Gesamtwert: {total.toLocaleString('de-DE')} GM</p>}
    </div>
  )
}
