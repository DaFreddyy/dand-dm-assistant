import { ImageDown, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { api, unwrap } from '@/api/client'
import { useMapFloors } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { Button, Modal } from '@/components/ui'
import { levelLabel } from '@/lib/mapkit/floors'
import { downloadBlob, fileName, fitCell, imageWithGrid, layoutToPng, PRINT_CELL, SCREEN_CELL } from '@/lib/mapkit/exportImage'
import { cn } from '@/lib/utils'

type Version = 'player' | 'dm'
type Size = 'screen' | 'print'

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { key: T; label: string; hint?: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-xs font-semibold text-muted">{label}</legend>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.key}
            role="radio"
            aria-checked={value === o.key}
            title={o.hint}
            onClick={() => onChange(o.key)}
            className={cn('rounded-md border px-2.5 py-1 text-sm', value === o.key ? 'border-accent bg-accent/15' : 'border-border text-muted hover:text-fg')}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * Karte als Bild speichern: gebaute Karten als Spieler- oder DM-Version, mit/ohne Raster, in
 * Bildschirm- oder Druckgröße, ein oder alle Stockwerke; Bildkarten mit eingezeichnetem Raster.
 */
export function MapImageDialog({ map, open, onClose }: { map: GameMap; open: boolean; onClose: () => void }) {
  const built = !!map.has_layout && !map.media_id
  const { data: floors = [] } = useMapFloors(built ? map.id : null)
  const [version, setVersion] = useState<Version>('player')
  const [grid, setGrid] = useState(true)
  const [size, setSize] = useState<Size>('screen')
  const [allFloors, setAllFloors] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setNote(null)
    try {
      if (!built) {
        if (!map.media_id) return
        const src = `/api/media/${map.media_id}/original`
        const g = map.grid_size_px
        const blob = grid && g ? await imageWithGrid(src, { size: g, offsetX: map.grid_offset_x ?? 0, offsetY: map.grid_offset_y ?? 0 }) : await (await fetch(src)).blob()
        downloadBlob(blob, fileName(map.name, grid && g ? '(mit Raster)' : ''))
        onClose()
        return
      }
      const targets = allFloors && floors.length > 1 ? floors : [{ id: map.id, name: map.name, level: map.level ?? 0 }]
      const notes: string[] = []
      for (const [i, f] of targets.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, 600)) // Browser: Downloads nicht gleichzeitig
        const layout = unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: f.id } } }))
        const fit = fitCell(layout.cols, layout.rows, size === 'print' ? PRINT_CELL : SCREEN_CELL)
        if (fit.scaled) notes.push(`„${f.name}“ ist sehr groß – auf ${fit.cell} Pixel je Feld verkleinert.`)
        const blob = await layoutToPng(layout, { dm: version === 'dm', grid, cell: fit.cell })
        const floor = targets.length > 1 ? ` ${levelLabel(f.level ?? 0)}` : ''
        downloadBlob(blob, fileName(`${f.name}${floor && !f.name.includes(levelLabel(f.level ?? 0)) ? floor : ''}`, version === 'dm' ? '(DM)' : '(Spieler)'))
      }
      if (notes.length) setNote(notes.join(' '))
      else onClose()
    } catch (e) {
      setNote(`Speichern fehlgeschlagen: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Karte als Bild speichern" className="max-w-lg">
      <div className="space-y-4 p-4 text-sm">
        {built ? (
          <>
            <Choice<Version>
              label="Version"
              value={version}
              onChange={setVersion}
              options={[
                { key: 'player', label: 'Spieler', hint: 'Ohne Geheimtüren, versteckte Gegenstände/Fallen und DM-Beschriftungen' },
                { key: 'dm', label: 'DM (alles)', hint: 'Mit Geheimtüren, Verborgenem und DM-Beschriftungen' },
              ]}
            />
            <Choice<Size>
              label="Größe"
              value={size}
              onChange={setSize}
              options={[
                { key: 'screen', label: 'Bildschirm', hint: `${SCREEN_CELL} Pixel je Feld` },
                { key: 'print', label: 'Druck (2,54 cm je Feld)', hint: `${PRINT_CELL} Pixel je Feld = 1 Zoll bei 150 dpi – passend für Miniaturen` },
              ]}
            />
            {floors.length > 1 && (
              <Choice<'one' | 'all'>
                label="Stockwerke"
                value={allFloors ? 'all' : 'one'}
                onChange={(v) => setAllFloors(v === 'all')}
                options={[
                  { key: 'one', label: `Nur ${levelLabel(map.level ?? 0)}` },
                  { key: 'all', label: `Alle ${floors.length} (je ein Bild)` },
                ]}
              />
            )}
          </>
        ) : (
          <p className="text-muted">Bildkarte: Das hochgeladene Bild in Originalgröße, auf Wunsch mit dem eingestellten Raster.</p>
        )}
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} disabled={!built && !map.grid_size_px} />
          Raster einzeichnen
          {!built && !map.grid_size_px && <span className="text-xs text-muted">(kein Raster eingestellt)</span>}
        </label>
        {note && (
          <p role="status" className="text-xs text-amber-500">
            {note}
          </p>
        )}
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="ghost" onClick={onClose}>
            Schließen
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={busy || (!built && !map.media_id)}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <ImageDown className="size-4" />}
            Als PNG speichern
          </Button>
        </div>
      </div>
    </Modal>
  )
}
