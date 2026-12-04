/**
 * Mitgelieferte Bausteine für den Kartenbau. Leere Felder (kein Untergrund) lassen beim Einsetzen
 * den vorhandenen Boden stehen – so passen Lagerfeuer oder Felsgruppe auf jede Wiese.
 */
import type { Layout } from '@/api/mapkit'
import { Draft, Rng } from './draft'

export type BuiltinStamp = { key: string; name: string; layout: Layout }

function make(cols: number, rows: number, build: (d: Draft) => void): Layout {
  const d = new Draft(cols, rows, null, new Rng(7))
  // Gegenstände brauchen begehbaren Boden – vorübergehend füllen, danach wieder leeren
  const temp = 'dirt'
  d.fill({ c1: 0, r1: 0, c2: cols - 1, r2: rows - 1 }, temp)
  const painted = new Set<number>()
  const origSet = d.set.bind(d)
  d.set = (c: number, r: number, id: string | null) => {
    origSet(c, r, id)
    if (d.inside(c, r)) painted.add(r * cols + c)
  }
  build(d)
  for (let i = 0; i < cols * rows; i++) if (!painted.has(i)) d.terrain[i] = null
  return d.toLayout()
}

export const BUILTIN_STAMPS: BuiltinStamp[] = [
  {
    key: 'camp',
    name: 'Lagerfeuer mit Zelten',
    layout: make(7, 6, (d) => {
      d.place('campfire', 3, 3)
      d.place('tent', 0, 0)
      d.place('tent', 5, 0, { rot: 90 })
      d.place('log', 2, 5)
      d.place('crate', 6, 4)
      d.place('barrel', 6, 5)
    }),
  },
  {
    key: 'market',
    name: 'Marktstand',
    layout: make(4, 3, (d) => {
      d.fill({ c1: 0, r1: 0, c2: 3, r2: 2 }, 'cobblestone')
      d.place('table_long', 1, 1)
      d.place('crate', 0, 0)
      d.place('barrel', 3, 0)
      d.place('crate', 3, 2)
    }),
  },
  {
    key: 'altar',
    name: 'Altarraum',
    layout: make(7, 6, (d) => {
      d.room({ c1: 0, r1: 0, c2: 6, r2: 5 }, 'tiles')
      d.fill({ c1: 2, r1: 1, c2: 4, r2: 5 }, 'carpet')
      d.place('altar', 2, 0)
      d.place('candelabra', 1, 0)
      d.place('candelabra', 5, 0)
      d.place('pillar', 1, 2)
      d.place('pillar', 5, 2)
      d.place('pillar', 1, 4)
      d.place('pillar', 5, 4)
      d.door(3, 6, 4, 6, 'door')
    }),
  },
  {
    key: 'guard',
    name: 'Wachstube',
    layout: make(5, 4, (d) => {
      d.room({ c1: 0, r1: 0, c2: 4, r2: 3 }, 'stone_floor')
      d.place('table_round', 2, 1)
      d.place('chair', 1, 1, { rot: 90 })
      d.place('chair', 3, 1, { rot: 270 })
      d.place('bench', 0, 3)
      d.place('barrel', 4, 0)
      d.place('chest', 4, 3, { label: 'Ausrüstung' })
      d.door(2, 0, 3, 0, 'door')
    }),
  },
  {
    key: 'well',
    name: 'Brunnenplatz',
    layout: make(4, 4, (d) => {
      d.fill({ c1: 0, r1: 0, c2: 3, r2: 3 }, 'cobblestone')
      d.place('well', 1, 1)
    }),
  },
  {
    key: 'pond',
    name: 'Kleiner Teich',
    layout: make(5, 4, (d) => {
      d.fill({ c1: 1, r1: 0, c2: 3, r2: 3 }, 'water_shallow')
      d.fill({ c1: 0, r1: 1, c2: 4, r2: 2 }, 'water_shallow')
      d.fill({ c1: 2, r1: 1, c2: 3, r2: 2 }, 'water_deep')
    }),
  },
  {
    key: 'rocks',
    name: 'Felsgruppe',
    layout: make(4, 4, (d) => {
      d.place('rock_large', 0, 0)
      d.place('rock_small', 2, 1)
      d.place('rock_small', 3, 3)
      d.place('rubble_pile', 1, 2)
      d.place('bush', 3, 0)
    }),
  },
  {
    key: 'crypt',
    name: 'Grabnische',
    layout: make(4, 4, (d) => {
      d.room({ c1: 0, r1: 0, c2: 3, r2: 3 }, 'stone_floor')
      d.place('sarcophagus', 1, 1)
      d.place('candelabra', 3, 0)
      d.place('bones', 0, 3)
      d.place('web', 3, 3)
      d.door(0, 2, 0, 3, 'secret_door')
    }),
  },
  {
    key: 'market_row',
    name: 'Marktstände',
    layout: make(8, 4, (d) => {
      d.place('market_stall', 0, 0)
      d.place('market_stall', 3, 0)
      d.place('market_stall', 6, 0)
      d.place('crate', 2, 3)
      d.place('sack', 5, 3)
      d.place('barrel', 0, 3)
    }),
  },
  {
    key: 'smithy',
    name: 'Schmiede-Ecke',
    layout: make(5, 4, (d) => {
      d.place('forge', 0, 0)
      d.place('anvil', 3, 1)
      d.place('workbench', 3, 3)
      d.place('weapon_rack', 0, 3)
      d.place('barrel', 4, 0)
    }),
  },
  {
    key: 'shrine',
    name: 'Altar mit Kohlebecken',
    layout: make(6, 4, (d) => {
      d.place('altar', 2, 0)
      d.place('brazier', 0, 0)
      d.place('brazier', 5, 0)
      d.place('candelabra', 1, 2)
      d.place('candelabra', 4, 2)
    }),
  },
  {
    key: 'cell',
    name: 'Gefängniszelle',
    layout: make(4, 4, (d) => {
      d.room({ c1: 0, r1: 0, c2: 3, r2: 3 }, 'stone_floor')
      d.door(1, 4, 2, 4, 'portcullis')
      d.door(2, 4, 3, 4, 'portcullis')
      d.place('bones', 0, 0)
      d.place('sack', 3, 0)
      d.place('bed', 0, 1)
    }),
  },
  {
    key: 'graves',
    name: 'Grabreihe',
    layout: make(7, 3, (d) => {
      d.place('gravestone', 0, 0)
      d.place('gravestone', 2, 0)
      d.place('gravestone', 4, 0)
      d.place('gravestone', 6, 0)
      d.place('grave', 2, 1)
      d.place('tree_dead', 4, 1, { keepConnected: false })
    }),
  },
]
