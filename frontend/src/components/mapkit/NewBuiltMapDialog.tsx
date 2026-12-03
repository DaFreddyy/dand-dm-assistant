import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useCreateBuiltMap } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { LocationSelect } from '@/components/LocationSelect'
import { Button, Input, Label, Modal } from '@/components/ui'
import { TERRAINS } from '@/lib/mapkit/catalog'
import { MAX_CELLS } from '@/lib/mapkit/edit'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const SIZES = [
  { key: 's', label: 'Klein', cols: 15, rows: 12 },
  { key: 'm', label: 'Mittel', cols: 25, rows: 20 },
  { key: 'l', label: 'Groß', cols: 40, rows: 30 },
] as const

/** Neue gebaute Karte anlegen und (standardmäßig) direkt im Kartenbau öffnen. */
export function NewBuiltMapDialog({
  open,
  onClose,
  presetLocation = null,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  presetLocation?: number | null
  /** statt zum Kartenbau zu wechseln */
  onCreated?: (map: GameMap) => void
}) {
  const cid = useApp((s) => s.campaignId)!
  const create = useCreateBuiltMap(cid)
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [size, setSize] = useState<'s' | 'm' | 'l' | 'custom'>('m')
  const [cols, setCols] = useState(25)
  const [rows, setRows] = useState(20)
  const [fill, setFill] = useState<string>('')
  const [fog, setFog] = useState(false)
  const [locationId, setLocationId] = useState<number | null>(presetLocation)
  const [error, setError] = useState<string | null>(null)

  const preset = SIZES.find((s) => s.key === size)
  const c = preset?.cols ?? cols
  const r = preset?.rows ?? rows
  const valid = c >= 1 && r >= 1 && c <= MAX_CELLS && r <= MAX_CELLS

  async function submit() {
    setError(null)
    try {
      const m = await create.mutateAsync({ name: name.trim() || 'Neue Karte', cols: c, rows: r, fill: fill || null, fog_enabled: fog, location_id: locationId })
      onClose()
      setName('')
      if (onCreated) onCreated(m)
      else navigate(`/karten/${m.id}/bauen`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Anlegen fehlgeschlagen')
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Karte bauen">
      <form
        className="space-y-4 p-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div>
          <Label htmlFor="nb-name">Name</Label>
          <Input id="nb-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Taverne „Zum Goldenen Krug“" maxLength={200} />
        </div>
        <div>
          <Label>Größe</Label>
          <div className="flex flex-wrap gap-1">
            {SIZES.map((s) => (
              <button type="button" key={s.key} onClick={() => setSize(s.key)} aria-pressed={size === s.key} className={cn('rounded-md border px-2.5 py-1 text-sm', size === s.key ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}>
                {s.label} <span className="opacity-75">{s.cols}×{s.rows}</span>
              </button>
            ))}
            <button type="button" onClick={() => setSize('custom')} aria-pressed={size === 'custom'} className={cn('rounded-md border px-2.5 py-1 text-sm', size === 'custom' ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}>
              Eigene
            </button>
          </div>
          {size === 'custom' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input aria-label="Breite in Feldern" type="number" min={1} max={MAX_CELLS} value={cols} onChange={(e) => setCols(Number(e.target.value))} />
              <Input aria-label="Höhe in Feldern" type="number" min={1} max={MAX_CELLS} value={rows} onChange={(e) => setRows(Number(e.target.value))} />
            </div>
          )}
          <p className="mt-1 text-xs text-muted">
            {c} × {r} Felder = {(c * 1.5).toLocaleString('de-DE')} × {(r * 1.5).toLocaleString('de-DE')} m (1 Feld = 1,5 m)
          </p>
        </div>
        <div>
          <Label htmlFor="nb-fill">Untergrund zu Beginn</Label>
          <select id="nb-fill" value={fill} onChange={(e) => setFill(e.target.value)} className="h-9 w-full rounded-md border border-border bg-panel px-2 text-sm">
            <option value="">leer (Räume selbst bauen)</option>
            {TERRAINS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="nb-loc">Ort (optional)</Label>
          <LocationSelect id="nb-loc" value={locationId} onChange={setLocationId} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={fog} onChange={(e) => setFog(e.target.checked)} />
          Nebel: Spieler sehen nur, was du aufdeckst
        </label>
        {error && <p className="text-sm text-red-700 dark:text-red-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" variant="primary" disabled={!valid || create.isPending}>
            Anlegen und bauen
          </Button>
        </div>
      </form>
    </Modal>
  )
}
