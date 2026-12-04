import { DAMAGE_TYPES, type DamageType } from '@/lib/character'
import { cn } from '@/lib/utils'

/**
 * Schadensarten als Chips zum An- und Abwählen (Resistenzen, Immunitäten, Anfälligkeiten).
 * `value` null = nichts Eigenes; `fallback` (z. B. von der Vorlage) wird dann gedämpft gezeigt
 * und beim ersten Klick als Ausgangspunkt übernommen.
 */
export function DamageTypeChips({
  label,
  value,
  onChange,
  fallback,
}: {
  label: string
  value: DamageType[] | null | undefined
  onChange: (next: DamageType[]) => void
  fallback?: DamageType[] | null
}) {
  const own = value ?? null
  const shown = new Set(own ?? fallback ?? [])
  const muted = own === null && (fallback?.length ?? 0) > 0
  return (
    <div role="group" aria-label={label}>
      <div className="mb-1 text-xs text-muted">{label}</div>
      <div className="flex flex-wrap gap-1">
        {DAMAGE_TYPES.map((t) => {
          const on = shown.has(t.value)
          return (
            <button
              key={t.value}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const base = new Set(own ?? fallback ?? [])
                if (base.has(t.value)) base.delete(t.value)
                else base.add(t.value)
                onChange(DAMAGE_TYPES.map((d) => d.value).filter((v) => base.has(v)))
              }}
              className={cn(
                'rounded-full border px-2 py-0.5 text-xs',
                on ? (muted ? 'border-accent/60 bg-accent/30 italic' : 'border-accent bg-accent text-accent-fg') : 'border-border hover:bg-panel-2',
              )}
            >
              {t.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
