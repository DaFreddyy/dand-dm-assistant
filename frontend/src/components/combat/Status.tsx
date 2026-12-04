import type { TargetOutcome } from '@/lib/actions'
import { cn } from '@/lib/utils'

/** Ergebnis eines Wurfs als farbiges Wort (Treffer, Kritisch!, Geschafft …). */
export function Status({ outcome }: { outcome: Pick<TargetOutcome, 'status'> }) {
  const map: Record<string, [string, string]> = {
    hit: ['Treffer', 'text-success'],
    crit: ['Kritisch!', 'text-danger'],
    miss: ['Daneben', 'text-muted'],
    saved: ['Geschafft', 'text-sky-700 dark:text-sky-300'],
    failed: ['Misslungen', 'text-danger'],
    auto: ['Trifft', 'text-success'],
    heal: ['Heilung', 'text-success'],
    pending: ['–', 'text-muted'],
  }
  const [label, cls] = map[outcome.status]
  return (
    <span className={cn('font-semibold', cls)} data-testid="status">
      {label}
    </span>
  )
}
