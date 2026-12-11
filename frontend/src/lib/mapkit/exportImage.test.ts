import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Layout } from '@/api/mapkit'
import { addObject, addWall, emptyLayout } from './edit'
import { fileName, fitCell, layoutSvg, playerLayout } from './exportImage'

function room(): Layout {
  let l = emptyLayout(6, 4, 'stone_floor')
  l = addWall(l, { x: 3, y: 0 }, { x: 3, y: 4 }, 'secret_door')
  l = addObject(l, 'chest', { col: 1, row: 1 }).layout
  const chest = l.data.objects![0]
  l = { ...l, data: { ...l.data, objects: [{ ...chest, hidden: true, label: 'Gift-Falle' }], labels: [{ id: 'a', col: 4, row: 2, text: 'Schatzkammer', dm_only: true }, { id: 'b', col: 0, row: 0, text: 'Eingang' }] } }
  return l
}

afterEach(() => vi.unstubAllGlobals())

describe('Karte als Bild', () => {
  it('Spieler-Version: Geheimtür wird Wand, Verborgenes und DM-Beschriftungen fehlen', () => {
    const p = playerLayout(room())
    expect(new Set(p.data.walls!.map((w) => w.kind))).toEqual(new Set(['wall']))
    expect(p.data.objects).toEqual([])
    expect(p.data.labels!.map((l) => l.text)).toEqual(['Eingang'])
  })

  it('SVG mit eingebetteten Texturen und Raster', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ blob: async () => new Blob(['x'], { type: 'image/webp' }) })))
    const player = await layoutSvg(room(), { dm: false, grid: true, cell: 70 })
    expect(player).toContain('width="420" height="280"')
    expect(player).toContain('href="data:image/webp;base64,')
    expect(player).not.toContain('Schatzkammer')
    expect(player).toContain('Eingang')
    expect(player).toContain('stroke="rgba(255,255,255,0.35)"')
    const dm = await layoutSvg(room(), { dm: true, grid: false, cell: 70 })
    expect(dm).toContain('Schatzkammer')
    expect(dm).not.toContain('rgba(255,255,255,0.35)')
  })

  it('Größe begrenzen, Dateinamen säubern', () => {
    expect(fitCell(30, 20, 150)).toEqual({ cell: 150, scaled: false })
    const big = fitCell(150, 150, 150)
    expect(big.scaled).toBe(true)
    expect(big.cell * 150).toBeLessThanOrEqual(16384)
    expect(fileName('Gruft: Ebene 1/2', '(Spieler)')).toBe('Gruft Ebene 1 2 (Spieler).png')
  })
})
