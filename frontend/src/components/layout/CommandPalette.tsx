import { CornerDownLeft, Library, Scale, type LucideIcon } from 'lucide-react'
import { useMonsterLibrary } from '@/api/library'
import { type KeyboardEvent, useDeferredValue, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { useSearch } from '@/api/memory'
import { ENTITY_ICON } from '@/lib/entityIcons'
import { Modal } from '@/components/ui'
import { ENTITY_LABEL, entityPath } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { MODULES } from '@/modules'
import { CATEGORY_LABEL } from '@/rules/labels'
import { useRulebooks } from '@/rules/useRulebooks'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'

interface Item {
  key: string
  icon: LucideIcon
  label: string
  sub?: string | null
  /** Pfad zum Navigieren – oder eine Regel-ID, die in der Schnellsuche geöffnet wird */
  path?: string
  ruleId?: string
  group: string
}

/** Strg+K: Volltextsuche über alle Einträge der Kampagne + Schnellnavigation zu Modulen. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const navigate = useNavigate()
  const cid = useApp((s) => s.campaignId)
  const deferred = useDeferredValue(query)
  const { data: hits = [] } = useSearch(cid, deferred)
  const books = useRulebooks()
  const { lang, openRule } = useRules()
  const { data: library } = useMonsterLibrary()

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLowerCase()
    const modules = MODULES.filter((m) => !q || m.label.toLowerCase().includes(q)).map<Item>((m) => ({
      key: `m:${m.path}`,
      icon: m.icon,
      label: m.label,
      sub: m.description,
      path: m.path,
      group: 'Module',
    }))
    const entries = q
      ? hits.flatMap<Item>((h) => {
          const path = entityPath(h.type, h.id)
          return path
            ? [{ key: `${h.type}:${h.id}`, icon: ENTITY_ICON[h.type], label: h.title, sub: h.subtitle ?? ENTITY_LABEL[h.type], path, group: 'Einträge' }]
            : []
        })
      : []
    const rules =
      q.length >= 2
        ? books[lang].search.search(query, { limit: 5 }).map<Item>((h) => ({
            key: `r:${h.id}`,
            icon: Scale,
            label: h.titel,
            sub: CATEGORY_LABEL[lang][h.kategorie],
            ruleId: h.id,
            group: 'Regeln',
          }))
        : []
    const monsters =
      q.length >= 2
        ? (library?.monsters ?? [])
            .filter((m) => m.name.toLowerCase().includes(q) || (m.family ?? '').toLowerCase().includes(q))
            .slice(0, 6)
            .map<Item>((m) => ({
              key: `lib:${m.id}`,
              icon: Library,
              label: m.name,
              sub: [m.creature_type, m.challenge && `HG ${m.challenge}`].filter(Boolean).join(' · '),
              path: `/vorlagen?bibliothek=${encodeURIComponent(m.id)}`,
              group: 'Bibliothek',
            }))
        : []
    return [...entries, ...monsters, ...rules, ...modules]
  }, [hits, query, books, lang, library])

  function go(item: Item) {
    setQuery('')
    setIndex(0)
    onClose()
    if (item.ruleId) openRule(item.ruleId)
    else if (item.path) navigate(item.path)
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setIndex((i) => Math.min(i + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && items[index]) {
      go(items[index])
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
        placeholder="Suchen: NPCs, Charaktere, Begegnungen, Notizen, Regeln …"
        className="w-full border-b border-border bg-transparent px-4 py-3 text-sm outline-none placeholder:text-muted"
      />
      <ul className="max-h-96 overflow-y-auto p-1">
        {items.map((item, i) => (
          <li key={item.key}>
            {(i === 0 || items[i - 1].group !== item.group) && (
              <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">{item.group}</div>
            )}
            <button
              onMouseEnter={() => setIndex(i)}
              onClick={() => go(item)}
              className={cn('flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm', i === index && 'bg-panel-2')}
            >
              <item.icon className="size-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">
                {item.label}
                {item.sub && <span className="ml-2 text-xs text-muted">{item.sub}</span>}
              </span>
              {i === index && <CornerDownLeft className="size-3.5 text-muted" />}
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Nichts gefunden</li>}
      </ul>
    </Modal>
  )
}
