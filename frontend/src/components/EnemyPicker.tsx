import { Loader2, Search } from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'
import type { NPC } from '@/api/entities'
import { type EnemyHit, SOURCE_LABEL, useEnemySearch, useResolveEnemy } from '@/hooks/useEnemySearch'
import { cn } from '@/lib/utils'
import { useToasts } from '@/stores/toast'

/** Zusätzliche Einträge, die nur der Aufrufer kennt (z. B. Spielercharaktere im Tracker) */
export interface ExtraHit {
  key: string
  name: string
  sub: string
  onPick: (count: number) => void
}

/**
 * Ein Suchfeld für alle Gegner: NPCs und Gegnertypen der Kampagne, Vorlagen, Monster-Bibliothek und
 * SRD-Kreaturen. Wer noch nicht in der Kampagne ist, wird beim Auswählen als Gegnertyp angelegt.
 * Enter nimmt den ersten Treffer; ohne Treffer (und mit `onFreeName`) einen freien Namen.
 */
export function EnemyPicker({
  campaignId,
  onPick,
  excludeNpcIds,
  extra = () => [],
  onFreeName,
  withCount = true,
  placeholder = 'Gegner suchen: Kampagne, Vorlagen, Bibliothek, Regelwerk …',
}: {
  campaignId: number
  onPick: (npc: NPC, count: number) => void
  excludeNpcIds?: Set<number>
  extra?: (query: string) => ExtraHit[]
  onFreeName?: (name: string, count: number) => void
  withCount?: boolean
  placeholder?: string
}) {
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(1)
  const [index, setIndex] = useState(0)
  const hits = useEnemySearch(campaignId, query, { excludeNpcIds })
  const extras = query.trim() ? extra(query.trim().toLowerCase()) : []
  const items: (EnemyHit | ExtraHit)[] = [...extras, ...hits]
  const { resolve, busy } = useResolveEnemy(campaignId)
  const toast = useToasts((s) => s.show)

  function reset() {
    setQuery('')
    setCount(1)
    setIndex(0)
  }

  async function pick(item: EnemyHit | ExtraHit | undefined) {
    if (!item) {
      if (onFreeName && query.trim()) {
        onFreeName(query.trim(), count)
        reset()
      }
      return
    }
    if ('onPick' in item) {
      item.onPick(count)
      reset()
      return
    }
    try {
      const npc = await resolve(item)
      onPick(npc, count)
      if (item.source !== 'npc') toast(`„${npc.name}“ als Gegnertyp in die Kampagne übernommen`)
      reset()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Konnte den Gegner nicht anlegen')
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndex((i) => Math.min(i + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      void pick(items[index])
    } else if (e.key === 'Escape') {
      reset()
    }
  }

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <div className="relative min-w-48 flex-1">
        {busy ? (
          <Loader2 className="pointer-events-none absolute top-2 left-2 size-4 animate-spin text-muted" />
        ) : (
          <Search className="pointer-events-none absolute top-2 left-2 size-4 text-muted" />
        )}
        <input
          role="combobox"
          aria-expanded={items.length > 0}
          aria-controls="gegner-treffer"
          aria-label="Gegner suchen"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={onKey}
          placeholder={placeholder}
          disabled={busy}
          className="h-8 w-full rounded-md border border-border bg-panel pr-2 pl-8 text-sm"
        />
      </div>
      {withCount && (
        <label className="flex items-center gap-1 text-xs text-muted">
          Anzahl
          <input
            type="number"
            min={1}
            max={20}
            value={count}
            onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
            className="h-8 w-14 rounded-md border border-border bg-panel px-2 text-sm"
          />
        </label>
      )}
      {query.trim() && (
        <ul id="gegner-treffer" role="listbox" className="absolute top-9 left-0 z-20 max-h-80 w-full max-w-xl overflow-y-auto rounded-md border border-border bg-panel p-1 shadow-xl">
          {items.map((h, i) => (
            <li key={h.key} role="option" aria-selected={i === index}>
              <button
                type="button"
                onMouseEnter={() => setIndex(i)}
                onClick={() => void pick(h)}
                className={cn('flex w-full items-baseline gap-2 rounded px-2 py-1 text-left text-sm', i === index && 'bg-panel-2')}
              >
                <span className="shrink-0 font-medium">{h.name}</span>
                <span className="min-w-0 truncate text-xs text-muted">{h.sub}</span>
                {'source' in h && (
                  <span className="ml-auto shrink-0 rounded border border-border px-1 text-[10px] text-muted uppercase">{SOURCE_LABEL[h.source]}</span>
                )}
              </button>
            </li>
          ))}
          {items.length === 0 && (
            <li className="px-2 py-1 text-sm text-muted">
              {onFreeName ? `Nichts gefunden – Enter legt „${query.trim()}“ ohne Werte an` : 'Nichts gefunden'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
