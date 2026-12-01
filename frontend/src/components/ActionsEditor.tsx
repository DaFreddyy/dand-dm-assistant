import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import type { NPCAction } from '@/api/entities'
import { Button, Input, Textarea } from '@/components/ui'
import { ACTION_KINDS, type ActionKind } from '@/lib/dnd'

const intOrNull = (v: string) => (v === '' || Number.isNaN(Number.parseInt(v, 10)) ? null : Number.parseInt(v, 10))

/** Liste der Angriffe/Fähigkeiten eines NPC – jede Änderung ersetzt die komplette Liste (Autosave). */
export function ActionsEditor({
  actions,
  onChange,
}: {
  actions: NPCAction[]
  onChange: (actions: NPCAction[]) => void
}) {
  const update = (i: number, patch: Partial<NPCAction>) =>
    onChange(actions.map((a, idx) => (idx === i ? { ...a, ...patch } : a)))
  const move = (i: number, dir: -1 | 1) => {
    const next = [...actions]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    onChange(next)
  }

  return (
    <div className="space-y-3">
      {actions.map((a, i) => (
        <div key={i} className="space-y-2 rounded-md border border-border bg-panel p-3">
          <div className="flex gap-2">
            <select
              aria-label="Art"
              value={a.kind ?? 'attack'}
              onChange={(e) => update(i, { kind: e.target.value as ActionKind })}
              className="h-9 rounded-md border border-border bg-panel-2 px-2 text-sm"
            >
              {Object.entries(ACTION_KINDS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <Input aria-label="Name" value={a.name} onChange={(e) => update(i, { name: e.target.value || ' ' })} />
            <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Nach oben">
              <ArrowUp className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={i === actions.length - 1}
              onClick={() => move(i, 1)}
              aria-label="Nach unten"
            >
              <ArrowDown className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onChange(actions.filter((_, idx) => idx !== i))}
              aria-label="Entfernen"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            <Input
              aria-label="Treffer-Bonus"
              placeholder="+ Treffen"
              type="number"
              value={a.to_hit ?? ''}
              onChange={(e) => update(i, { to_hit: intOrNull(e.target.value) })}
            />
            <Input
              aria-label="Schaden"
              placeholder="Schaden, z. B. 1W8+3 Hieb"
              className="col-span-3"
              value={a.damage ?? ''}
              onChange={(e) => update(i, { damage: e.target.value || null })}
            />
            <Input
              aria-label="Rettungswurf-SG"
              placeholder="SG"
              type="number"
              value={a.save_dc ?? ''}
              onChange={(e) => update(i, { save_dc: intOrNull(e.target.value) })}
            />
            <Input
              aria-label="Rettungswurf-Attribut"
              placeholder="Attribut, z. B. GES"
              className="col-span-3"
              value={a.save_ability ?? ''}
              onChange={(e) => update(i, { save_ability: e.target.value || null })}
            />
          </div>
          <Textarea
            aria-label="Beschreibung"
            rows={2}
            className="min-h-0"
            placeholder="Beschreibung / Effekt"
            value={a.description ?? ''}
            onChange={(e) => update(i, { description: e.target.value || null })}
          />
        </div>
      ))}
      <Button size="sm" onClick={() => onChange([...actions, { kind: 'attack', name: 'Neuer Angriff' }])}>
        <Plus className="size-4" /> Aktion hinzufügen
      </Button>
    </div>
  )
}
