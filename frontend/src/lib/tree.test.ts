import { describe, expect, it } from 'vitest'
import { locationPath, type Location } from '@/api/world'
import { treeOrder } from '@/lib/tree'

const loc = (id: number, name: string, parent_id: number | null = null) =>
  ({ id, name, parent_id, campaign_id: 1, created_at: '', updated_at: '' }) as Location

describe('Ortsbaum', () => {
  const all = [loc(3, 'Gasthaus', 2), loc(1, 'Schwertküste'), loc(2, 'Phandalin', 1), loc(4, 'Waise', 99)]

  it('ordnet in Baumreihenfolge mit Tiefe', () => {
    expect(treeOrder(all).map((o) => `${o.depth}:${o.loc.name}`)).toEqual([
      '0:Schwertküste',
      '1:Phandalin',
      '2:Gasthaus',
      '0:Waise', // Elternort fehlt → oberste Ebene
    ])
  })

  it('liefert den Pfad und übersteht Zyklen', () => {
    expect(locationPath(all, 3).map((l) => l.name)).toEqual(['Schwertküste', 'Phandalin', 'Gasthaus'])
    const cyclic = [loc(1, 'A', 2), loc(2, 'B', 1)]
    expect(locationPath(cyclic, 1)).toHaveLength(2)
    expect(treeOrder(cyclic)).toEqual([])
  })
})
