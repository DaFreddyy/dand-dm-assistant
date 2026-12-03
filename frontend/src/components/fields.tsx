import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Input, Label, Textarea } from './ui'

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  suggestions,
  className,
  disabled,
  hint,
}: {
  label: string
  value: string | null | undefined
  onChange: (value: string | null) => void
  placeholder?: string
  suggestions?: string[]
  className?: string
  disabled?: boolean
  hint?: ReactNode
}) {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value ?? ''}
        placeholder={placeholder}
        list={suggestions ? `${id}-list` : undefined}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value || null)}
      />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      {suggestions && (
        <datalist id={`${id}-list`}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  )
}

/** Ganzzahl-Feld; leer = null. Erlaubt auch „-“ während der Eingabe. */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  className,
  hint,
  placeholder,
  disabled,
}: {
  label: string
  value: number | null | undefined
  onChange: (value: number | null) => void
  min?: number
  max?: number
  className?: string
  hint?: ReactNode
  placeholder?: string
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value ?? ''}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value
          if (raw === '') return onChange(null)
          const n = Number.parseInt(raw, 10)
          if (Number.isNaN(n)) return
          if ((min !== undefined && n < min) || (max !== undefined && n > max)) return
          onChange(n)
        }}
        className="tabular-nums"
      />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

export function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
  className,
  rows = 5,
  tone,
}: {
  label: string
  value: string | null | undefined
  onChange: (value: string | null) => void
  placeholder?: string
  className?: string
  rows?: number
  tone?: 'secret'
}) {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        id={id}
        rows={rows}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value || null)}
        className={cn(tone === 'secret' && 'border-danger/40 bg-danger/5')}
      />
    </div>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
  hint?: string
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 accent-[var(--accent)]"
      />
      <span>
        {label}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </label>
  )
}

/** Abschnitts-Tabs innerhalb einer Detailseite. */
export function SectionTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: T; label: string; tone?: 'secret' }[]
  active: T
  onChange: (key: T) => void
}) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-border">
      {tabs.map((t) => (
        <button
          key={t.key}
          role="tab"
          aria-selected={active === t.key}
          onClick={() => onChange(t.key)}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            active === t.key ? 'border-accent font-medium text-fg' : 'border-transparent text-muted hover:text-fg',
            t.tone === 'secret' && active !== t.key && 'text-danger/80',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
