import { Check, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Portrait } from '@/components/Portrait'
import { cn } from '@/lib/utils'

export interface PickerOption {
  id: number
  name: string
  sub?: string | null
  portrait?: number | null
}

/** Mehrfachauswahl mit Suchfeld – z. B. „Welche NPCs waren beteiligt?“ */
export function EntityPicker({
  options,
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  options: PickerOption[]
  value: number[]
  onChange: (ids: number[]) => void
  placeholder: string
  ariaLabel: string
}) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const byId = useMemo(() => new Map(options.map((o) => [o.id, o])), [options])
  const filtered = options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 30)

  function toggle(id: number) {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
    setQ('')
    input.current?.focus()
  }

  return (
    <div className="relative">
      <div
        className="flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-border bg-panel px-1.5 py-1 focus-within:border-accent"
        onClick={() => input.current?.focus()}
      >
        {value.map((id) => {
          const o = byId.get(id)
          if (!o) return null
          return (
            <span key={id} className="inline-flex items-center gap-1 rounded-full bg-panel-2 py-0.5 pr-1.5 pl-0.5 text-xs">
              <Portrait mediaId={o.portrait} name={o.name} className="size-5 rounded-full text-[8px]" />
              {o.name}
              <button type="button" aria-label={`${o.name} entfernen`} onClick={() => toggle(id)} className="text-muted hover:text-fg">
                <X className="size-3" />
              </button>
            </span>
          )
        })}
        <input
          ref={input}
          aria-label={ariaLabel}
          value={q}
          placeholder={value.length ? '' : placeholder}
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setIndex((i) => Math.min(i + 1, filtered.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex((i) => Math.max(i - 1, 0))
            } else if (e.key === 'Enter' && open && filtered[index]) {
              e.preventDefault()
              toggle(filtered[index].id)
              setOpen(false) // Liste schließen, damit sie nichts verdeckt; Tippen öffnet sie wieder
            } else if (e.key === 'Escape' && open) {
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
            } else if (e.key === 'Backspace' && !q && value.length) {
              onChange(value.slice(0, -1))
            }
          }}
          className="min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted"
        />
      </div>
      {open && filtered.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-border bg-panel shadow-xl">
          {filtered.map((o, i) => (
            <li key={o.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggle(o.id)}
                className={cn('flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm', i === index && 'bg-panel-2')}
              >
                <Portrait mediaId={o.portrait} name={o.name} className="size-6 rounded-full text-[9px]" />
                <span className="flex-1 truncate">{o.name}</span>
                {o.sub && <span className="max-w-32 truncate text-xs text-muted">{o.sub}</span>}
                {value.includes(o.id) && <Check className="size-4 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
