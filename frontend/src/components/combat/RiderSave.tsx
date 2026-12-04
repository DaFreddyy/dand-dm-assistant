import { Dices } from 'lucide-react'
import { ConditionChips } from '@/components/combat/ConditionChips'
import type { RiderState } from '@/lib/actions'
import { ABILITIES, formatBonus } from '@/lib/dnd'
import { roll } from '@/lib/dice'
import { cn } from '@/lib/utils'

/** Folge-Rettungswurf nach einem Treffer (z. B. „KON SG 10, sonst gelähmt“) – je Ziel. */
export function RiderSave({
  target,
  state,
  value,
  onValue,
  immune,
  present,
  onToggle,
  byPlayer,
}: {
  target: string
  state: RiderState
  value: string
  onValue: (v: string) => void
  immune: string[]
  present: string[]
  onToggle: (id: string) => void
  byPlayer: boolean
}) {
  const { rider } = state
  const ability = ABILITIES.find((a) => a.key === rider.ability)?.short ?? 'Rettungswurf'
  return (
    <div className="mt-1 rounded border border-dashed border-border px-1.5 py-1">
      <div className="flex flex-wrap items-center gap-1">
        <span className="font-medium">
          {ability} SG {rider.dc}
        </span>
        {rider.ability && <span className="text-muted">({formatBonus(state.bonus)})</span>}
        <input
          aria-label={`Folge-Rettungswurf ${target}`}
          inputMode="numeric"
          value={value}
          onChange={(e) => onValue(e.target.value.replace(/\D/g, '').slice(0, 2))}
          className="h-6 w-11 rounded border border-border bg-panel text-center tabular-nums"
          placeholder="W20"
        />
        <button aria-label={`Folge-Rettungswurf für ${target} würfeln`} title="App würfelt" onClick={() => onValue(String(roll('1W20').total))} className="text-muted hover:text-fg">
          <Dices className="size-4" />
        </button>
        {byPlayer && state.status === 'pending' && <span className="text-muted">(Spieler würfelt)</span>}
        {state.status !== 'pending' && (
          <span className={cn('font-semibold', state.status === 'saved' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>
            {state.total} · {state.status === 'saved' ? 'geschafft' : 'misslungen'}
          </span>
        )}
      </div>
      <div className="text-[11px] text-muted">Misserfolg: {rider.failText}</div>
      {state.status === 'failed' && <ConditionChips target={target} conditions={rider.conditions} selected={state.selected} immune={immune} present={present} onToggle={onToggle} />}
    </div>
  )
}
