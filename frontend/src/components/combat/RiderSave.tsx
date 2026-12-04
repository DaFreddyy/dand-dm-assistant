import { Dices } from 'lucide-react'
import { ConditionChips } from '@/components/combat/ConditionChips'
import type { RiderState } from '@/lib/actions'
import { splitDice } from '@/lib/actions'
import { damageLabel } from '@/lib/character'
import { ABILITIES, formatBonus } from '@/lib/dnd'
import { roll } from '@/lib/dice'
import { cn } from '@/lib/utils'

const diceOnly = (expr: string) => splitDice(expr).dice ?? ''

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
  dmg = [],
  onDmg,
  tooBig,
}: {
  /** Ziel zu groß für die Zustände („höchstens Groß“) */
  tooBig?: string | null
  target: string
  state: RiderState
  value: string
  onValue: (v: string) => void
  immune: string[]
  present: string[]
  onToggle: (id: string) => void
  byPlayer: boolean
  dmg?: string[]
  onDmg?: (i: number, v: string) => void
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
      {state.damage.needed && (
        <div className="mt-0.5 flex flex-wrap items-center gap-1" data-testid="rider-damage">
          {rider.parts.map((p, i) => (
            <span key={i} className="flex items-center gap-1">
              <span className="text-muted">
                {p.dice} {damageLabel(p.type)}
              </span>
              <input
                aria-label={`Würfelaugen ${diceOnly(p.dice)} ${damageLabel(p.type)} Folge bei ${target}`}
                inputMode="numeric"
                value={dmg[i] ?? ''}
                onChange={(e) => onDmg?.(i, e.target.value.replace(/[^\d+ ]/g, ''))}
                className="h-6 w-14 rounded border border-border bg-panel text-center tabular-nums"
                placeholder="Augen"
              />
              <button
                aria-label={`Folgeschaden ${p.dice} für ${target} würfeln`}
                title="App würfelt"
                onClick={() => onDmg?.(i, diceOnly(p.dice) ? String(roll(diceOnly(p.dice)).total) : '0')}
                className="text-muted hover:text-fg"
              >
                <Dices className="size-4" />
              </button>
            </span>
          ))}
          {!state.damage.pending && (
            <span className="font-semibold tabular-nums" data-testid="rider-total">
              −{state.damage.total}
              {state.status === 'saved' ? ' (halb)' : ''}
            </span>
          )}
        </div>
      )}
      {state.status === 'failed' && <ConditionChips target={target} conditions={rider.conditions} selected={state.selected} immune={immune} present={present} onToggle={onToggle} tooBig={tooBig} />}
    </div>
  )
}
