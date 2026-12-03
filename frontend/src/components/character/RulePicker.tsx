import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useRulebooks } from '@/rules/useRulebooks'
import type { Rule } from '@/rules/types'
import { cn } from '@/lib/utils'

/**
 * Kleines Suchfeld für Einträge aus dem Regelwerk (Waffen, Rüstungen, Zauber) – Treffer per Klick
 * oder Enter übernehmen. „Leer“ legt einen eigenen Eintrag ohne Regelvorlage an.
 */
export function RulePicker({
  prefix,
  placeholder,
  onPick,
  onBlank,
  blankLabel = 'Eigener Eintrag',
  detail,
}: {
  /** ID-Präfix, z. B. „srd521:weapon/“ */
  prefix: string | string[]
  placeholder: string
  onPick: (rule: Rule) => void
  onBlank?: () => void
  blankLabel?: string
  /** Zusatz je Treffer (z. B. Grad) */
  detail?: (rule: Rule) => string | undefined
}) {
  const books = useRulebooks()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const prefixKey = (Array.isArray(prefix) ? prefix : [prefix]).join('|')
  const all = useMemo(() => {
    const prefixes = prefixKey.split('|')
    return [...books.de.rules.values()].filter((r) => !r.fallbackLang && prefixes.some((p) => r.id.startsWith(p))).sort((a, b) => a.titel.localeCompare(b.titel, 'de'))
  }, [books, prefixKey])
  const needle = q.trim().toLowerCase()
  // exakter Titel vor Anfang vor Teilwort („Schild“ vor „Feuerschild“)
  const rank = (r: Rule) => {
    const t = r.titel.toLowerCase()
    return t === needle ? 0 : t.startsWith(needle) ? 1 : t.includes(needle) ? 2 : 3
  }
  const hits = needle
    ? all
        .filter((r) => r.titel.toLowerCase().includes(needle) || r.aliase?.some((a) => a.toLowerCase().includes(needle)))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, 8)
    : []

  function pick(r: Rule) {
    onPick(r)
    setQ('')
    setActive(0)
  }

  return (
    <div className="relative">
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2 left-2 size-4 text-muted" />
          <input
            value={q}
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={(e) => {
              setQ(e.target.value)
              setActive(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActive((a) => Math.min(hits.length - 1, a + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((a) => Math.max(0, a - 1))
              } else if (e.key === 'Enter' && hits[active]) {
                e.preventDefault()
                pick(hits[active])
              } else if (e.key === 'Escape') setQ('')
            }}
            className="h-8 w-full rounded-md border border-border bg-panel pr-2 pl-7 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        {onBlank && (
          <button type="button" onClick={onBlank} className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-panel-2" title={blankLabel}>
            <Plus className="size-3.5" /> {blankLabel}
          </button>
        )}
      </div>
      {hits.length > 0 && (
        <ul className="absolute top-9 right-0 left-0 z-20 max-h-72 overflow-y-auto rounded-md border border-border bg-panel shadow-lg" role="listbox">
          {hits.map((r, i) => (
            <li key={r.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(r)}
                className={cn('flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-sm', i === active ? 'bg-accent/20' : 'hover:bg-panel-2')}
              >
                <span>{r.titel}</span>
                <span className="text-xs text-muted">{detail?.(r) ?? r.unterkategorie}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
