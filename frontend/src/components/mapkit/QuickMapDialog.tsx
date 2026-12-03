import { Dices } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useCreateBuiltMap } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { Button, Input, Kbd, Label, Modal } from '@/components/ui'
import { type Density, GENERATORS, type GeneratorKind, generate, randomSeed } from '@/lib/mapkit/generators'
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
 * Schnellkarte: Art, Größe und Dichte wählen, Vorschau ansehen, neu würfeln, übernehmen.
 * Die Karte wird als normale gebaute Karte angelegt und lässt sich danach im Kartenbau ändern.
 */
export function QuickMapDialog({
  open,
  onClose,
  onCreated,
  confirmLabel = 'Übernehmen',
  presetLocation = null,
}: {
  open: boolean
  onClose: () => void
  onCreated: (map: GameMap) => void
  confirmLabel?: string
  presetLocation?: number | null
}) {
  const cid = useApp((s) => s.campaignId)!
  const create = useCreateBuiltMap(cid)
  const [kind, setKind] = useState<GeneratorKind>('tavern')
  const [size, setSize] = useState<'s' | 'm' | 'l'>('m')
  const [density, setDensity] = useState<Density>(1)
  const [seed, setSeed] = useState(() => randomSeed())
  const [name, setName] = useState('')
  const [fog, setFog] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const info = GENERATORS.find((g) => g.kind === kind)!
  const preset = SIZES.find((s) => s.key === size)!
  const layout = useMemo(() => (open ? generate(kind, { cols: preset.cols, rows: preset.rows, density, seed }) : null), [open, kind, preset.cols, preset.rows, density, seed])
  const useFog = fog ?? info.fog

  async function submit() {
    if (!layout) return
    setError(null)
    const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    try {
      const m = await create.mutateAsync({ name: name.trim() || `${info.label.split(' /')[0]} ${time}`, cols: layout.cols, rows: layout.rows, data: layout.data, fog_enabled: useFog, location_id: presetLocation })
      setName('')
      onClose()
      onCreated(m)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Anlegen fehlgeschlagen')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Schnellkarte" className="max-w-5xl">
      <div
        className="grid gap-4 p-4 md:grid-cols-[18rem_minmax(0,1fr)]"
        onKeyDown={(e) => {
          if (e.key.toLowerCase() === 'r' && !(e.target as HTMLElement).closest('input')) {
            e.preventDefault()
            setSeed(randomSeed())
          }
        }}
      >
        <div className="space-y-4">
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
                <button key={s.key} role="radio" aria-checked={size === s.key} onClick={() => setSize(s.key)} className={cn('flex-1 rounded-md border px-2 py-1 text-sm', size === s.key ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}>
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
                <button key={d.value} role="radio" aria-checked={density === d.value} onClick={() => setDensity(d.value)} className={cn('flex-1 rounded-md border px-2 py-1 text-sm', density === d.value ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label htmlFor="qm-name">Name</Label>
            <Input id="qm-name" value={name} maxLength={200} placeholder={info.label.split(' /')[0]} onChange={(e) => setName(e.target.value)} />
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
              <svg viewBox={`0 0 ${layout.cols * 70} ${layout.rows * 70}`} className="absolute inset-0 size-full" aria-label={`Vorschau ${info.label}`}>
                <LayoutLayer layout={layout} cell={70} dm />
              </svg>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setSeed(randomSeed())} title="Neue Variante (R)">
              <Dices className="size-4" /> Neu würfeln <Kbd>R</Kbd>
            </Button>
            <span className="text-xs text-muted tabular-nums">Variante {seed}</span>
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
