import { Dices } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useCreateBuiltMap, useCreateFloor } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { Button, Input, Kbd, Label, Modal } from '@/components/ui'
import { type Density, GENERATORS, type GeneratorKind, generate, randomSeed } from '@/lib/mapkit/generators'
import { levelLabel } from '@/lib/mapkit/floors'
import { MAP_TEMPLATES, TEMPLATE_CATEGORIES, type TemplateCategory } from '@/lib/mapkit/templates'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { LayoutLayer } from './LayoutLayer'

const SIZES = [
  { key: 's', label: 'Klein', cols: 15, rows: 12 },
  { key: 'm', label: 'Mittel', cols: 25, rows: 20 },
  { key: 'l', label: 'Groß', cols: 40, rows: 30 },
] as const
const DENSITY: { value: Density; label: string }[] = [
  { value: 0, label: 'wenig' },
  { value: 1, label: 'mittel' },
  { value: 2, label: 'viel' },
]

/**
 * Schnellkarte: Art, Größe und Dichte wählen, Vorschau ansehen, neu würfeln, übernehmen – oder eine
 * mitgelieferte Vorlage (feste, handgebaute Karte) wählen.
 * Die Karte wird als normale gebaute Karte angelegt und lässt sich danach im Kartenbau ändern.
 */
export function QuickMapDialog({
  open,
  onClose,
  onCreated,
  confirmLabel = 'Übernehmen',
  presetLocation = null,
  initialMode = 'random',
}: {
  open: boolean
  onClose: () => void
  onCreated: (map: GameMap) => void
  confirmLabel?: string
  presetLocation?: number | null
  /** gleich mit den Vorlagen öffnen */
  initialMode?: 'random' | 'template'
}) {
  const cid = useApp((s) => s.campaignId)!
  const create = useCreateBuiltMap(cid)
  const createFloor = useCreateFloor()
  const [kind, setKind] = useState<GeneratorKind>('tavern')
  const [size, setSize] = useState<'s' | 'm' | 'l'>('m')
  const [density, setDensity] = useState<Density>(1)
  const [seed, setSeed] = useState(() => randomSeed())
  const [name, setName] = useState('')
  const [fog, setFog] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'random' | 'template'>(initialMode)
  const [category, setCategory] = useState<TemplateCategory>('taverne')
  const [tplKey, setTplKey] = useState(MAP_TEMPLATES[0]?.key ?? '')
  const [query, setQuery] = useState('')
  const info = GENERATORS.find((g) => g.kind === kind)!
  const preset = SIZES.find((s) => s.key === size)!
  const tpl = MAP_TEMPLATES.find((t) => t.key === tplKey) ?? MAP_TEMPLATES[0]
  const random = useMemo(
    () =>
      open && mode === 'random'
        ? generate(kind, {
            cols: preset.cols,
            rows: preset.rows,
            density,
            seed,
          })
        : null,
    [open, mode, kind, preset.cols, preset.rows, density, seed],
  )
  const layout = mode === 'template' ? (open && tpl ? tpl.build().layout : null) : random
  const useFog = fog ?? (mode === 'template' ? (tpl?.fog ?? false) : info.fog)
  const q = query.trim().toLowerCase()
  const shown = MAP_TEMPLATES.filter((t) => (q ? `${t.name} ${t.hint}`.toLowerCase().includes(q) : t.category === category))
  const defaultName = mode === 'template' ? (tpl?.name ?? 'Vorlage') : info.label.split(' /')[0]

  async function submit() {
    if (!layout) return
    setError(null)
    const time = new Date().toLocaleTimeString('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
    })
    try {
      const m = await create.mutateAsync({
        name: name.trim() || (mode === 'template' ? defaultName : `${defaultName} ${time}`),
        cols: layout.cols,
        rows: layout.rows,
        data: layout.data,
        fog_enabled: useFog,
        location_id: presetLocation,
      })
      // mehrstöckige Vorlage: Stockwerke nacheinander anlegen (oben aufsteigend, dann Keller absteigend)
      if (mode === 'template' && tpl?.floors) {
        const ordered = [...tpl.floors.filter((f) => f.level > 0).sort((a, b) => a.level - b.level), ...tpl.floors.filter((f) => f.level < 0).sort((a, b) => b.level - a.level)]
        for (const f of ordered)
          await createFloor.mutateAsync({ mapId: m.id, direction: f.level > 0 ? 'up' : 'down', name: `${m.name} – ${f.name}`, data: f.build().layout.data })
      }
      setName('')
      onClose()
      onCreated(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Anlegen fehlgeschlagen')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={mode === 'template' ? 'Karte aus Vorlage' : 'Schnellkarte'} className="max-w-5xl">
      <div
        className="grid gap-4 p-4 md:grid-cols-[18rem_minmax(0,1fr)]"
        onKeyDown={(e) => {
          if (mode === 'random' && e.key.toLowerCase() === 'r' && !(e.target as HTMLElement).closest('input')) {
            e.preventDefault()
            setSeed(randomSeed())
          }
        }}
      >
        <div className="space-y-4">
          <div className="flex gap-1" role="tablist" aria-label="Zufall oder Vorlage">
            {(
              [
                ['random', 'Zufallskarte'],
                ['template', 'Vorlage'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m)
                  setFog(null)
                }}
                className={cn('flex-1 rounded-md border px-2 py-1.5 text-sm font-medium', mode === m ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'template' ? (
            <TemplatePicker
              category={category}
              onCategory={(c) => {
                setCategory(c)
                setQuery('')
                const first = MAP_TEMPLATES.find((t) => t.category === c)
                if (first) setTplKey(first.key)
                setFog(null)
              }}
              query={query}
              onQuery={setQuery}
              templates={shown}
              selected={tpl?.key ?? ''}
              onSelect={(k) => {
                setTplKey(k)
                setFog(null)
              }}
            />
          ) : (
            <>
              <div>
                <Label>Art</Label>
                <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Art der Karte">
                  {GENERATORS.map((g) => (
                    <button
                      key={g.kind}
                      role="radio"
                      aria-checked={kind === g.kind}
                      title={g.hint}
                      onClick={() => {
                        setKind(g.kind)
                        setFog(null)
                      }}
                      className={cn('rounded-md border px-2 py-1.5 text-left text-sm', kind === g.kind ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted">{info.hint}</p>
              </div>
              <div>
                <Label>Größe</Label>
                <div className="flex gap-1" role="radiogroup" aria-label="Größe">
                  {SIZES.map((s) => (
                    <button
                      key={s.key}
                      role="radio"
                      aria-checked={size === s.key}
                      onClick={() => setSize(s.key)}
                      className={cn('flex-1 rounded-md border px-2 py-1 text-sm', size === s.key ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                {layout && (
                  <p className="mt-1 text-xs text-muted">
                    {layout.cols} × {layout.rows} Felder · {(layout.cols * 1.5).toLocaleString('de-DE')} × {(layout.rows * 1.5).toLocaleString('de-DE')} m
                  </p>
                )}
              </div>
              <div>
                <Label>Hindernisse und Einrichtung</Label>
                <div className="flex gap-1" role="radiogroup" aria-label="Dichte">
                  {DENSITY.map((d) => (
                    <button
                      key={d.value}
                      role="radio"
                      aria-checked={density === d.value}
                      onClick={() => setDensity(d.value)}
                      className={cn('flex-1 rounded-md border px-2 py-1 text-sm', density === d.value ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          <div>
            <Label htmlFor="qm-name">Name</Label>
            <Input id="qm-name" value={name} maxLength={200} placeholder={defaultName} onChange={(e) => setName(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={useFog} onChange={(e) => setFog(e.target.checked)} />
            Nebel: Spieler sehen nur Aufgedecktes
          </label>
          {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        </div>

        <div className="flex min-w-0 flex-col gap-2">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-md border border-border bg-[rgb(14,13,12)]" data-testid="quickmap-preview">
            {layout && (
              <svg viewBox={`0 0 ${layout.cols * 70} ${layout.rows * 70}`} className="absolute inset-0 size-full" aria-label={`Vorschau ${mode === 'template' ? (tpl?.name ?? '') : info.label}`}>
                <LayoutLayer layout={layout} cell={70} dm />
              </svg>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mode === 'random' ? (
              <>
                <Button onClick={() => setSeed(randomSeed())} title="Neue Variante (R)">
                  <Dices className="size-4" /> Neu würfeln <Kbd>R</Kbd>
                </Button>
                <span className="text-xs text-muted tabular-nums">Variante {seed}</span>
              </>
            ) : (
              tpl && (
                <span className="text-xs text-muted">
                  {tpl.cols} × {tpl.rows} Felder · {(tpl.cols * 1.5).toLocaleString('de-DE')} × {(tpl.rows * 1.5).toLocaleString('de-DE')} m · Licht {AMBIENT[tpl.ambient]}
                  {tpl.floors ? ` · ${tpl.floors.length + 1} Stockwerke (${[0, ...tpl.floors.map((f) => f.level)].sort((a, b) => b - a).map(levelLabel).join(', ')})` : ''}
                </span>
              )
            )}
            <div className="ml-auto flex gap-2">
              <Button onClick={onClose}>Abbrechen</Button>
              <Button variant="primary" onClick={() => void submit()} disabled={!layout || create.isPending}>
                {confirmLabel}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted">Danach frei im Kartenbau änderbar. Fallen, Schätze und Geheimtüren sind nur für dich sichtbar.</p>
        </div>
      </div>
    </Modal>
  )
}

const AMBIENT = { bright: 'hell', dim: 'dämmrig', dark: 'dunkel' } as const

/** Vorlagen nach Kategorie, mit Suche über Name und Hinweis. */
function TemplatePicker({
  category,
  onCategory,
  query,
  onQuery,
  templates,
  selected,
  onSelect,
}: {
  category: TemplateCategory
  onCategory: (c: TemplateCategory) => void
  query: string
  onQuery: (q: string) => void
  templates: typeof MAP_TEMPLATES
  selected: string
  onSelect: (key: string) => void
}) {
  return (
    <div className="space-y-2">
      <Input aria-label="Vorlagen durchsuchen" placeholder="Suchen: Schmiede, Höhle …" value={query} onChange={(e) => onQuery(e.target.value)} />
      {!query && (
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Kategorie">
          {TEMPLATE_CATEGORIES.filter((c) => MAP_TEMPLATES.some((t) => t.category === c.key)).map((c) => (
            <button
              key={c.key}
              role="radio"
              aria-checked={category === c.key}
              onClick={() => onCategory(c.key)}
              className={cn('rounded-md border px-2 py-0.5 text-xs', category === c.key ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <ul className="max-h-72 space-y-1 overflow-y-auto pr-1" aria-label="Vorlagen">
        {templates.map((t) => (
          <li key={t.key}>
            <button
              aria-pressed={selected === t.key}
              onClick={() => onSelect(t.key)}
              className={cn('w-full rounded-md border px-2 py-1.5 text-left', selected === t.key ? 'border-accent bg-panel-2' : 'border-border hover:bg-panel-2')}
            >
              <span className="block text-sm font-medium">{t.name}</span>
              <span className="block text-xs text-muted">{t.hint}</span>
            </button>
          </li>
        ))}
        {!templates.length && <li className="text-sm text-muted">Keine Vorlage gefunden.</li>}
      </ul>
    </div>
  )
}
