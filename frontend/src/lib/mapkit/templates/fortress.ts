import { canvas, type Legend, type MapTemplate, organic, type Put, template } from './build'

const STONE: Legend = { '1': { t: 'stone_floor', room: 1 }, '2': { t: 'stone_floor', room: 2 } }

/** Wachturm 6 × 6 in einer 16 × 16-Karte, Feld 5..10 */
const TOWER = canvas(16, 16, ' ', [[5, 5, 10, 10, '1']])

export const FORTRESS: MapTemplate[] = [
  template(
    { key: 'watchtower', name: 'Wachturm', category: 'befestigung', hint: 'Turm über drei Ebenen mit Palisade, Wachstube, Schlafraum, Plattform mit Signalfeuer', fog: false, ambient: 'bright' },
    {
      legend: STONE,
      plan: organic(16, 16, 'g', [
        ['rect', 5, 5, 10, 10, '1'],
        ['rect', 7, 11, 8, 15, 'd'],
        ['ellipse', 3, 13, 2, 1.5, 'd'],
      ]),
      doors: [
        [7, 10, 'S', 'door'],
        [5, 7, 'W', 'window'],
        [10, 8, 'E', 'window'],
        [8, 5, 'N', 'window'],
      ],
      objects: [
        ['stairs_up', 10, 5],
        ['weapon_rack', 5, 5],
        ['barrel', 5, 9],
        ['barrel', 5, 10],
        ['table_round', 7, 7],
        ['chair', 8, 7, { rot: 270 }],
        ['torch_wall', 9, 10],
        ...[1, 3, 5, 9, 11, 13].flatMap((c) => [['fence', c, 2] as Put]),
        ...[3, 5, 7, 9, 11].flatMap((r) => [['fence', 2, r] as Put, ['fence', 13, r] as Put]),
        ['campfire', 3, 13],
        ['log', 0, 14],
        ['tent', 11, 12],
        ['crate', 12, 4],
      ],
      labels: [
        [6, 8, 'Wachstube'],
        [2, 12, 'Lagerplatz'],
      ],
    },
    [
      {
        level: 1,
        name: '1. Obergeschoss',
        spec: {
          legend: STONE,
          plan: TOWER,
          doors: [
            [5, 7, 'W', 'window'],
            [10, 8, 'E', 'window'],
            [8, 5, 'N', 'window'],
            [7, 10, 'S', 'window'],
          ],
          objects: [
            ['stairs_down', 10, 5],
            ['stairs_up', 5, 9],
            ['bed', 6, 5],
            ['bed', 7, 5],
            ['chest', 8, 5],
            ['table_round', 8, 8],
            ['candelabra', 10, 10],
          ],
          labels: [[7, 7, 'Schlafraum']],
        },
      },
      {
        level: 2,
        name: 'Plattform',
        spec: {
          legend: { '1': { t: 'stone_floor' } },
          plan: TOWER,
          walls: [
            [5, 5, 11, 5, 'window'],
            [11, 5, 11, 11, 'window'],
            [5, 11, 11, 11, 'window'],
            [5, 5, 5, 11, 'window'],
          ],
          objects: [
            ['stairs_down', 5, 9],
            ['brazier', 8, 7, { label: 'Signalfeuer' }],
            ['crate', 10, 10],
          ],
          labels: [[7, 9, 'Plattform']],
        },
      },
    ],
  ),

  template(
    { key: 'throne_room', name: 'Thronsaal', category: 'befestigung', hint: 'Säulenhalle mit Thron auf dem Podest, Teppich, Kohlebecken, Seitentüren', fog: false, ambient: 'dim' },
    {
      legend: { '1': { t: 'stone_floor', room: 1 }, K: { t: 'carpet', room: 1 }, T: { t: 'tiles', room: 1 } },
      plan: canvas(22, 18, '#', [
        [1, 1, 20, 16, '1'],
        [7, 1, 14, 3, 'T'],
        [9, 4, 12, 16, 'K'],
        [10, 17, 11, 17, 'p'],
        [0, 8, 0, 8, 'p'],
        [21, 8, 21, 8, 'p'],
      ]),
      doors: [
        [10, 16, 'S', 'door'],
        [11, 16, 'S', 'door'],
        [1, 8, 'W', 'door'],
        [20, 8, 'E', 'door_locked'],
      ],
      objects: [
        ['throne', 10, 1],
        ['throne', 11, 1],
        ['brazier', 8, 2],
        ['brazier', 13, 2],
        ['statue', 1, 1],
        ['statue', 20, 1],
        ...[4, 7, 10, 13].flatMap((r) => [['pillar', 4, r] as Put, ['pillar', 17, r] as Put]),
        ['candelabra', 6, 15],
        ['candelabra', 15, 15],
        ['bench', 2, 11],
        ['bench', 18, 11],
        ['chest', 14, 1, { label: 'Tribut' }],
      ],
      labels: [
        [9, 3, 'Podest'],
        [5, 9, 'Thronsaal'],
      ],
    },
  ),
]
