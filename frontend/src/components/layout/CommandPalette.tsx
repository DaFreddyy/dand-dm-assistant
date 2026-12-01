import { CornerDownLeft } from 'lucide-react'
import { type KeyboardEvent, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Modal } from '@/components/ui'
import { cn } from '@/lib/utils'
import { MODULES } from '@/modules'

/** Strg+K: Schnellnavigation. Ab Phase 2 kommt die Volltextsuche über alle Einträge dazu. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const navigate = useNavigate()

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    return MODULES.filter((m) => !q || m.label.toLowerCase().includes(q) || m.description.toLowerCase().includes(q))
  }, [query])

  function go(path: string) {
    navigate(path)
    setQuery('')
    setIndex(0)
    onClose()
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndex((i) => Math.min(i + 1, results.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && results[index]) {
      go(results[index].path)
    }
  }

  return (
    <Modal open={open} onClose={onClose} className="mt-24 mb-auto max-w-xl">
      <input
        autoFocus
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setIndex(0)
        }}
        onKeyDown={onKey}
        placeholder="Wohin? (z. B. NPCs, Karten …)"
        className="w-full border-b border-border bg-transparent px-4 py-3 text-sm outline-none placeholder:text-muted"
      />
      <ul className="max-h-80 overflow-y-auto p-1">
        {results.map((m, i) => (
          <li key={m.path}>
            <button
              onMouseEnter={() => setIndex(i)}
              onClick={() => go(m.path)}
              className={cn(
                'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm',
                i === index && 'bg-panel-2',
              )}
            >
              <m.icon className="size-4 text-muted" />
              <span className="flex-1">
                {m.label}
                <span className="ml-2 text-xs text-muted">{m.description}</span>
              </span>
              {i === index && <CornerDownLeft className="size-3.5 text-muted" />}
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nichts gefunden</li>}
      </ul>
    </Modal>
  )
}
