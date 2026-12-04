import { conditionLabel } from '@/lib/conditions'
import { cn } from '@/lib/utils'

export function ConditionChips({
  target,
  conditions,
  selected,
  immune,
  present,
  onToggle,
  tooBig,
}: {
  /** Größenbedingung verfehlt („höchstens Groß“): nicht vorausgewählt, Hinweis an den Chips */
  tooBig?: string | null
  target: string
  conditions: string[]
  selected: string[]
  immune: string[]
  present: string[]
  onToggle: (id: string) => void
}) {
  if (!conditions.length) return null
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-1" role="group" aria-label={`Zustände für ${target}`}>
      <span className="text-muted">Zustand:</span>
      {conditions.map((id) => {
        const on = selected.includes(id)
        const has = present.includes(id)
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            disabled={has}
            onClick={() => onToggle(id)}
            title={has ? 'hat den Zustand schon' : immune.includes(id) ? 'laut Werten immun' : tooBig ? `Ziel zu groß – nur ${tooBig}` : on ? 'wird beim Anwenden gesetzt' : 'nicht setzen'}
            className={cn('rounded-full border px-1.5', on ? 'border-amber-600 bg-amber-500/20 font-semibold' : 'border-border text-muted', has && 'opacity-50')}
          >
            {on ? '+' : ''}
            {conditionLabel(id)}
            {immune.includes(id) ? ' (immun)' : has ? ' (hat)' : tooBig && !on ? ' (zu groß)' : ''}
          </button>
        )
      })}
      {tooBig && (
        <span className="text-amber-700 dark:text-amber-400" data-testid="too-big">
          Ziel zu groß – nur {tooBig}
        </span>
      )}
    </div>
  )
}
