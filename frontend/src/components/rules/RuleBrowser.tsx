import { FileUp, Home, Languages, Pencil, Pin, Plus, Search } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { FILTERS } from '@/rules/labels'
import type { RuleFilter, RuleHit } from '@/rules/search'
import { useRulebooks } from '@/rules/useRulebooks'
import type { Rule } from '@/rules/types'
import { cn } from '@/lib/utils'
import { useRules } from '@/stores/rules'
import { Button, Kbd } from '@/components/ui'
import { houseRuleDbId } from '@/rules/houseRules'
import { ATTRIBUTION } from '@/rules/license'
import { PinButton } from './PinButton'
import { useHouseRuleActions } from './useHouseRuleActions'
import { RuleCard, RuleCategoryPill } from './RuleCard'

const LIMIT = 60
const SHOW_SUBCATEGORY = new Set(['klasse', 'herkunft', 'talent'])

/**
 * Regelsuche mit Ergebnisliste und Regelkarte. Tastatur: ↑/↓ wählen, Esc leert die Suche,
 * Strg+L wechselt DE/EN, Alt+L blendet die andere Sprachfassung ein.
 */
export function RuleBrowser({
  initialRuleId = null,
  autoFocus = true,
  className,
  cardActions,
}: {
  initialRuleId?: string | null
  autoFocus?: boolean
  className?: string
  /** zusätzliche Knöpfe auf der Karte, z. B. „Als NPC übernehmen“ */
  cardActions?: (rule: Rule) => ReactNode
}) {
  const books = useRulebooks()
  const { lang, toggleLang, showOther, toggleOther, pins, togglePin, editHouseRule } = useRules()
  const houseActions = useHouseRuleActions()
  const fileRef = useRef<HTMLInputElement>(null)
  const book = books[lang]
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<RuleFilter>(null)
  // gewählte Regel + Suchtext zum Zeitpunkt der Wahl (Verweise bleiben gewählt, bis neu gesucht wird)
  const [picked, setPicked] = useState<{ id: string | null; query: string }>({ id: initialRuleId, query: '' })
  const [lastInitial, setLastInitial] = useState(initialRuleId)
  const deferred = useDeferredValue(query)
  const setSelected = (id: string | null) => setPicked({ id, query: deferred })
  const listRef = useRef<HTMLUListElement>(null)

  // Von außen geöffnete Regel (Schnellsuche, Verweis) übernehmen
  if (initialRuleId !== lastInitial) {
    setLastInitial(initialRuleId)
    if (initialRuleId) setPicked({ id: initialRuleId, query })
  }

  // Alle Treffer ohne Chip-Filter → Zähler pro Kategorie; danach Chip-Filter anwenden
  const { hits, counts, prefixFilter } = useMemo(() => {
    const { filter: prefixFilter } = book.search.splitInput(deferred)
    const all: RuleHit[] = deferred.trim()
      ? book.search.search(deferred, {
          limit: 500,
          // angeheftete Regeln und Hausregeln leicht bevorzugen
          preferred: new Set([...pins, ...[...book.houseRulesFor.values()].flat().map((r) => r.id)]),
        })
      : filter
        ? book.search.search('', { filter, limit: 2000 })
        : []
    const counts = new Map<string, number>()
    for (const h of all) {
      counts.set(h.kategorie, (counts.get(h.kategorie) ?? 0) + 1)
      if (h.house) counts.set('haus', (counts.get('haus') ?? 0) + 1)
    }
    const active = prefixFilter ? null : filter
    const hits = all.filter((h) => !active || (active === 'haus' ? h.house : h.kategorie === active)).slice(0, LIMIT)
    return { hits, counts, prefixFilter }
  }, [book, deferred, filter, pins])

  // Bei laufender Suche gilt der erste Treffer, solange die gewählte Regel nicht in der Liste steht
  const stale = picked.query !== deferred && !hits.some((h) => h.id === picked.id)
  const selected = deferred.trim() && hits.length > 0 && stale ? hits[0].id : picked.id

  const rule = selected ? (book.rules.get(selected) ?? books[lang === 'de' ? 'en' : 'de'].rules.get(selected)) : undefined
  const index = hits.findIndex((h) => h.id === selected)

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [index])

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (hits.length === 0) return
      const next = e.key === 'ArrowDown' ? Math.min(index + 1, hits.length - 1) : Math.max(index - 1, 0)
      setSelected(hits[next].id)
    } else if (e.key === 'Enter' && selected) {
      e.preventDefault()
      togglePin(selected)
    } else if (e.key === 'Escape' && query) {
      e.preventDefault()
      e.stopPropagation()
      setQuery('')
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault()
      toggleLang()
    } else if (e.altKey && e.code === 'KeyL') {
      e.preventDefault()
      toggleOther()
    }
  }

  return (
    <div className={cn('grid min-h-0 grid-cols-[minmax(16rem,22rem)_1fr]', className)}>
      <div className="flex min-h-0 flex-col border-r border-border">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-4 shrink-0 text-muted" />
          <input
            autoFocus={autoFocus}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKey}
            placeholder={lang === 'de' ? 'Regel suchen … (z: liegend, zb: feuer)' : 'Search rules … (c: prone, s: fire)'}
            aria-label="Regel suchen"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-muted"
          />
          <button
            onClick={() => void houseActions.start()}
            title="Neue Hausregel"
            aria-label="Neue Hausregel"
            className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg"
          >
            <Plus className="size-4" />
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            title="Hausregeln importieren (JSON aus dem Regel-Assistenten)"
            aria-label="Hausregeln importieren"
            className="rounded p-1 text-muted hover:bg-panel-2 hover:text-fg"
          >
            <FileUp className="size-4" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void houseActions.importFile(file)
              e.target.value = ''
            }}
          />
          <button
            onClick={toggleLang}
            title="Regelsprache wechseln (Strg+L)"
            className="flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-semibold text-muted hover:bg-panel-2 hover:text-fg"
          >
            <Languages className="size-3.5" />
            {lang.toUpperCase()}
          </button>
        </div>
        <div className="flex flex-wrap gap-1 border-b border-border p-2">
          {FILTERS.map((f) => {
            const active = (prefixFilter ?? filter) === f.key
            const count = counts.get(f.key)
            return (
              <button
                key={f.key}
                onClick={() => setFilter(active ? null : f.key)}
                aria-pressed={active}
                title={`Präfix „${f.prefix[lang]}:“`}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[11px]',
                  active ? 'border-accent bg-accent text-accent-fg' : 'border-border text-muted hover:text-fg',
                )}
              >
                {f[lang]}
                {count ? <span className="ml-1 opacity-70">{count}</span> : null}
              </button>
            )
          })}
        </div>
        <ul ref={listRef} role="listbox" aria-label="Treffer" className="min-h-0 flex-1 overflow-y-auto p-1">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                role="option"
                aria-selected={h.id === selected}
                onClick={() => setSelected(h.id)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm',
                  h.id === selected ? 'bg-panel-2' : 'hover:bg-panel-2/60',
                )}
              >
                <span className="min-w-0 flex-1 truncate">
                  {h.titel}
                  {/* Merkmale gibt es mehrfach („Zauberwirken“) – Klasse und Stufe mit anzeigen */}
                  {SHOW_SUBCATEGORY.has(h.kategorie) && h.unterkategorie && (
                    <span className="ml-1.5 text-xs text-muted">{h.unterkategorie}</span>
                  )}
                </span>
                {h.house && <Home className="size-3 text-accent" aria-label="Hausregel" />}
                {pins.includes(h.id) && <Pin className="size-3 text-accent" aria-label="angeheftet" />}
                {h.concentration && <span className="text-[10px] font-semibold text-muted" title="Konzentration">K</span>}
                {h.ritual && <span className="text-[10px] font-semibold text-muted" title="Ritual">R</span>}
                <RuleCategoryPill rule={h} lang={lang} compact />
              </button>
            </li>
          ))}
          {hits.length === 0 && (
            <li className="space-y-2 px-3 py-6 text-center text-xs text-muted">
              {deferred.trim() ? (
                'Keine Regel gefunden'
              ) : (
                <>
                  <p>Tippe einen Begriff – Tippfehler und Englisch gehen auch.</p>
                  <p>
                    <Kbd>↑</Kbd> <Kbd>↓</Kbd> wählen · <Kbd>Enter</Kbd> anheften · <Kbd>Strg+L</Kbd> DE/EN · <Kbd>Alt+L</Kbd> andere Sprache
                  </p>
                </>
              )}
            </li>
          )}
        </ul>
      </div>
      <div className="min-h-0 overflow-y-auto p-4">
        {rule ? (
          <RuleCard
            key={`${lang}:${rule.id}`}
            rule={rule}
            books={books}
            lang={lang}
            showOther={showOther}
            onOpenRule={setSelected}
            actions={
              <>
                {cardActions?.(rule)}
                {houseRuleDbId(rule.id) ? (
                  <Button size="sm" onClick={() => editHouseRule(houseRuleDbId(rule.id))}>
                    <Pencil className="size-4" /> Bearbeiten
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => void houseActions.start(rule)} title="Hausregel zu dieser Regel anlegen">
                    <Home className="size-4" /> Hausregel
                  </Button>
                )}
                <PinButton ruleId={rule.id} />
              </>
            }
          />
        ) : (
          <div className="space-y-6 pt-10 text-center text-sm text-muted">
            <p>Keine Regel gewählt</p>
            <p className="mx-auto max-w-md text-[11px] leading-relaxed">{ATTRIBUTION[lang]}</p>
          </div>
        )}
      </div>
    </div>
  )
}
