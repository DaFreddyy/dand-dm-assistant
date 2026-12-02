import { Dices, Trash2, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Button, Kbd } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { DiceError, type Mode } from '@/lib/dice'
import { cn } from '@/lib/utils'
import { type RollEntry, useDice } from '@/stores/dice'

const QUICK = [4, 6, 8, 10, 12, 20, 100]
const MODES: { value: Mode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'advantage', label: 'Vorteil' },
  { value: 'disadvantage', label: 'Nachteil' },
]

/** Eintrag in der Seitenleiste: öffnet das Würfelfeld (Alt+W). */
export function DiceButton() {
  const toggle = useDice((s) => s.toggle)
  return (
    <button onClick={toggle} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg">
      <Dices className="size-4" />
      Würfeln
      <Kbd>Alt W</Kbd>
    </button>
  )
}

/** Schwebendes Würfelfeld unten rechts – bleibt offen, während man weiterarbeitet. */
export function DicePanel() {
  const { open, setOpen, toggle, mode, setMode, history, clear } = useDice()
  const rollDice = useDice((s) => s.roll)
  const [expr, setExpr] = useState('')
  const [error, setError] = useState<string | null>(null)
  useHotkey('alt+w', toggle)

  if (!open) return null

  function run(text: string) {
    try {
      rollDice(text)
      setError(null)
    } catch (e) {
      setError(e instanceof DiceError ? e.message : 'Unbekannter Fehler')
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (expr.trim()) run(expr)
  }

  return (
    <section aria-label="Würfeln" className="fixed right-4 bottom-4 z-40 flex max-h-[70vh] w-80 flex-col rounded-lg border border-border bg-panel shadow-2xl">
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <Dices className="size-4 text-accent" />
        <h2 className="text-sm font-semibold">Würfeln</h2>
        <Button size="icon" variant="ghost" className="ml-auto" onClick={() => setOpen(false)} aria-label="Würfelfeld schließen" title="Schließen (Alt+W)">
          <X className="size-4" />
        </Button>
      </header>
      <div className="space-y-2 p-3">
        <form onSubmit={onSubmit} className="flex gap-2">
          <input
            autoFocus
            aria-label="Würfelausdruck"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            placeholder="2W6+3, 1W20+5, 4W6kh3"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-panel-2 px-2 text-sm"
          />
          <Button size="sm" variant="primary" type="submit">
            Würfeln
          </Button>
        </form>
        {error && <p className="text-xs text-danger">{error}</p>}
        <div className="flex flex-wrap gap-1">
          {QUICK.map((n) => (
            <button key={n} onClick={() => run(`1W${n}`)} className="rounded border border-border px-1.5 py-0.5 text-xs hover:bg-panel-2">
              W{n}
            </button>
          ))}
        </div>
        <div className="flex rounded-md border border-border text-xs" role="radiogroup" aria-label="Vorteil oder Nachteil">
          {MODES.map((m) => (
            <button
              key={m.value}
              role="radio"
              aria-checked={mode === m.value}
              onClick={() => setMode(m.value)}
              title="Wirkt auf den ersten W20 eines Wurfs (auch Angriffe aus dem Stat-Block)"
              className={cn('flex-1 px-2 py-1 first:rounded-l-md last:rounded-r-md', mode === m.value ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <ol aria-label="Verlauf" className="min-h-0 flex-1 space-y-1 overflow-y-auto border-t border-border p-2">
        {history.length === 0 && <li className="px-1 text-xs text-muted">Noch keine Würfe.</li>}
        {history.map((h) => (
          <HistoryItem key={h.id} h={h} />
        ))}
      </ol>
      {history.length > 0 && (
        <footer className="border-t border-border px-2 py-1 text-right">
          <Button size="sm" variant="ghost" onClick={clear}>
            <Trash2 className="size-3.5" /> Verlauf leeren
          </Button>
        </footer>
      )}
    </section>
  )
}

function HistoryItem({ h }: { h: RollEntry }) {
  const { targets, applyDamage } = useDice()
  const [applied, setApplied] = useState<string | null>(null)
  return (
    <li className={cn('rounded-md bg-panel-2 px-2 py-1.5 text-xs', h.crit && 'ring-1 ring-green-500', h.fumble && 'ring-1 ring-red-500')}>
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-muted" title={h.label ?? h.expr}>
          {h.label ?? h.expr}
          {h.mode !== 'normal' && ` (${h.mode === 'advantage' ? 'Vorteil' : 'Nachteil'})`}
        </span>
        <span className="text-base font-bold tabular-nums" data-testid="roll-total">
          {h.total}
        </span>
      </div>
      <div className="flex items-center gap-1 text-muted">
        <span className="tabular-nums">
          {h.expr}: {h.detail}
        </span>
        {h.crit && <span className="font-semibold text-green-500">Natürliche 20!</span>}
        {h.fumble && <span className="font-semibold text-red-500">Natürliche 1</span>}
      </div>
      {h.damage && applyDamage && targets.length > 0 && (
        <div className="mt-1 flex items-center gap-1">
          {applied ? (
            <span className="text-green-500">{applied}</span>
          ) : (
            <select
              aria-label="Schaden anwenden auf"
              value=""
              onChange={(e) => {
                const t = targets.find((x) => x.id === Number(e.target.value))
                if (!t) return
                applyDamage(t.id, h.total)
                setApplied(`${h.total} Schaden auf ${t.name}`)
              }}
              className="h-6 rounded border border-border bg-panel px-1 text-xs"
            >
              <option value="">Schaden anwenden auf …</option>
              {targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
    </li>
  )
}
