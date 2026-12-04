import { canvas, type Door, type Legend, type MapTemplate, organic, type Put, template } from './build'

const wood = (n: number) => ({ t: 'wood_planks', room: n })
const stone = (n: number) => ({ t: 'stone_floor', room: n })

/** Schiffsrumpf: Heck 3..7, Deck 8..26, Bug bis Spalte 29 (Zeilen 3..10) */
const HULL: [number, number, number, number, string][] = [
  [3, 3, 26, 10, '1'],
  [27, 4, 28, 9, '1'],
  [29, 5, 29, 8, '1'],
]

/** Runder Turm: Kreis um (8, 8) mit Radius 6,5 */
const TOWER_SHAPE = (fill: string, ch: string) => organic(16, 16, fill, [['oval', 8, 8, 6.6, 6.6, ch]])

export const SPECIAL: MapTemplate[] = [
  // ------------------------------------------------------------------ Schiff
  template(
    { key: 'ship_deck', name: 'Schiff (Deck)', category: 'besonders', hint: 'Segelschiff am Steg: Masten, Kanonen, Steuerrad, Kajüte; Laderaum darunter', fog: false, ambient: 'bright' },
    {
      legend: { '1': wood(1), '2': wood(2) },
      plan: canvas(30, 14, 'W', [[0, 0, 29, 1, 'h'], [14, 2, 15, 2, 'h'], ...HULL, [3, 4, 7, 9, '2']]),
      doors: [
        [14, 3, 'N', 'open'],
        [15, 3, 'N', 'open'],
        [7, 6, 'E', 'door'],
        [5, 4, 'N', 'window'],
        [5, 9, 'S', 'window'],
      ],
      objects: [
        ['mast', 13, 6],
        ['mast', 21, 6],
        ['ship_wheel', 9, 6],
        ['cannon', 11, 4],
        ['cannon', 18, 4],
        ['cannon', 24, 4],
        ['cannon', 11, 8],
        ['cannon', 18, 8],
        ['cannon', 24, 8],
        ['trapdoor', 17, 6],
        ['barrel', 9, 3],
        ['barrel', 9, 10],
        ['crate', 26, 3],
        ['sack', 27, 9],
        ['desk', 4, 5],
        ['chair', 4, 6],
        ['chest', 3, 9, { label: 'Kapitänstruhe' }],
        ['bed', 7, 4],
        ['candelabra', 3, 4],
        ['crate', 2, 0],
        ['barrel', 27, 0],
        ['lamp_post', 20, 0],
      ],
      labels: [
        [16, 9, 'Deck'],
        [4, 7, 'Kajüte'],
        [10, 0, 'Steg'],
      ],
    },
    [
      {
        level: -1,
        name: 'Laderaum',
        spec: {
          legend: { '1': wood(1), '2': wood(2) },
          plan: canvas(30, 14, ' ', [...HULL, [27, 4, 28, 9, '2'], [29, 5, 29, 8, '2']]),
          doors: [
            [27, 6, 'W', 'portcullis'],
            [27, 7, 'W', 'portcullis'],
          ],
          objects: [
            ['ladder', 17, 6],
            ['torch_wall', 16, 3],
            ...[9, 11, 13].map((c) => ['hammock', c, 4] as Put),
            ...[4, 5, 6].flatMap((c) => [['crate', c, 4] as Put, ['barrel', c, 9] as Put]),
            ['crate', 20, 9],
            ['crate', 21, 9],
            ['sack', 20, 3],
            ['sack', 21, 3],
            ['barrel', 8, 9],
            ['bones', 28, 5],
            ['hay', 29, 7],
          ],
          labels: [
            [9, 8, 'Laderaum'],
            [27, 8, 'Brigg'],
          ],
        },
      },
    ],
  ),

  // ------------------------------------------------------------------ Hafen
  template(
    { key: 'harbor', name: 'Hafen mit Piers', category: 'besonders', hint: 'Kaimauer, drei Stege mit Booten, Lagerschuppen, Kisten und Fässer', fog: false, ambient: 'bright' },
    {
      legend: { '1': wood(1), '2': wood(2) },
      plan: canvas(30, 22, '=', [
        [0, 14, 29, 21, 'W'],
        [0, 13, 29, 13, 'w'],
        [4, 13, 6, 20, 'h'],
        [15, 13, 17, 20, 'h'],
        [24, 13, 26, 18, 'h'],
        [2, 1, 9, 7, '1'],
        [20, 1, 28, 7, '2'],
      ]),
      doors: [
        [5, 7, 'S', 'door_open'],
        [6, 7, 'S', 'door_open'],
        [24, 7, 'S', 'door'],
      ],
      objects: [
        ['boat', 7, 15],
        ['boat', 12, 15],
        ['boat', 18, 16],
        ['crate', 2, 1],
        ['crate', 3, 1],
        ['crate', 2, 2],
        ['barrel', 8, 1],
        ['barrel', 9, 1],
        ['sack', 9, 6],
        ['desk', 21, 2],
        ['chest', 28, 1, { label: 'Hafenkasse' }],
        ['shelf', 25, 1],
        ['crate', 11, 10],
        ['crate', 12, 10],
        ['barrel', 13, 11],
        ['sack', 20, 11],
        ['crate', 27, 11],
        ['lamp_post', 3, 12],
        ['lamp_post', 14, 12],
        ['lamp_post', 23, 12],
        ['wagon', 14, 2],
      ],
      labels: [
        [3, 4, 'Lagerschuppen'],
        [21, 5, 'Hafenmeister'],
        [9, 9, 'Kai'],
      ],
    },
  ),

  // ------------------------------------------------------------------ Zauberturm
  template(
    { key: 'wizard_tower', name: 'Zauberturm', category: 'besonders', hint: 'Runder Turm über drei Ebenen: Bibliothek, Labor, Observatorium mit Teleskop', fog: false, ambient: 'dim' },
    {
      legend: { '1': stone(1) },
      plan: organic(16, 16, 'g', [
        ['oval', 8, 8, 6.6, 6.6, '1'],
        ['rect', 7, 15, 8, 15, 'd'],
      ]),
      doors: [
        [7, 14, 'S', 'door'],
        [8, 14, 'S', 'door'],
        [2, 7, 'W', 'window'],
        [13, 8, 'E', 'window'],
      ],
      objects: [
        ['stairs_up', 12, 6],
        ['bookshelf', 5, 2],
        ['bookshelf', 9, 2],
        ['bookshelf', 2, 5],
        ['desk', 6, 8],
        ['chair', 6, 9],
        ['candelabra', 4, 11],
        ['candelabra', 11, 11],
        ['display_case', 8, 11],
        ['statue', 3, 9],
      ],
      labels: [[7, 6, 'Bibliothek']],
    },
    [
      {
        level: 1,
        name: 'Labor',
        spec: {
          legend: { '1': stone(1) },
          plan: TOWER_SHAPE(' ', '1'),
          doors: [
            [2, 7, 'W', 'window'],
            [13, 8, 'E', 'window'],
          ],
          objects: [
            ['stairs_down', 12, 6],
            ['stairs_up', 3, 8],
            ['alchemy_table', 6, 2],
            ['cauldron', 9, 7],
            ['alchemy_table', 6, 12],
            ['bookshelf', 9, 12],
            ['torch_wall', 4, 4],
            ['chest', 11, 3, { label: 'Reagenzien' }],
          ],
          labels: [[6, 5, 'Labor']],
        },
      },
      {
        level: 2,
        name: 'Observatorium',
        spec: {
          legend: { '1': stone(1) },
          plan: TOWER_SHAPE(' ', '1'),
          doors: [
            [2, 7, 'W', 'window'],
            [13, 8, 'E', 'window'],
            [8, 2, 'N', 'window'],
          ],
          objects: [
            ['stairs_down', 3, 8],
            ['telescope', 8, 3],
            ['magic_circle', 7, 7],
            ['desk', 10, 11],
            ['chest', 6, 12, { hidden: true, label: 'Zauberbuch' }],
            ['candelabra', 11, 5],
          ],
          labels: [[5, 5, 'Observatorium']],
        },
      },
    ],
  ),

  // ------------------------------------------------------------------ Arena
  template(
    { key: 'arena', name: 'Arena', category: 'besonders', hint: 'Sandfläche mit Mauer, Tore mit Fallgittern, Tribünen, Ehrenloge, Kämpferzellen', fog: false, ambient: 'bright' },
    {
      legend: { S: { t: 'sand', room: 1 }, '2': stone(2), '3': stone(3) },
      plan: organic(30, 24, 'p', [
        ['oval', 15, 12, 11, 8, 'S'],
        ['rect', 1, 19, 5, 22, '2'],
        ['rect', 24, 19, 28, 22, '3'],
      ]),
      doors: [
        [14, 4, 'N', 'portcullis'],
        [15, 4, 'N', 'portcullis'],
        [14, 19, 'S', 'portcullis'],
        [15, 19, 'S', 'portcullis'],
        [5, 20, 'E', 'door'],
        [24, 20, 'W', 'door'],
      ],
      objects: [
        ['throne', 15, 1, { label: 'Ehrenloge' }],
        ['throne', 14, 1],
        ...[3, 8, 19, 24].map((c) => ['pew', c, 1] as Put),
        ...[8, 19].map((c) => ['pew', c, 22] as Put),
        ['brazier', 4, 4],
        ['brazier', 25, 4],
        ['brazier', 4, 19],
        ['brazier', 25, 19],
        ['statue', 1, 11],
        ['statue', 28, 11],
        ['weapon_rack', 1, 19],
        ['armor_stand', 4, 22],
        ['weapon_rack', 26, 19],
        ['bed', 28, 21],
        ['rock_small', 11, 9],
        ['rock_large', 18, 13],
        ['bones', 9, 14],
      ],
      labels: [
        [13, 11, 'Kampfplatz'],
        [12, 2, 'Ehrenloge'],
        [2, 21, 'Zellen'],
        [25, 21, 'Zellen'],
      ],
    },
  ),

  // ------------------------------------------------------------------ Bibliothek
  template(
    { key: 'library', name: 'Bibliothek', category: 'besonders', hint: 'Regalreihen (Sichtschutz), Lesetische, verbotene Abteilung, Bibliothekarsstube', fog: false, ambient: 'dim' },
    {
      legend: { '1': wood(1), '2': { t: 'carpet', room: 2 }, '3': wood(3) },
      plan: canvas(24, 18, 'g', [
        [1, 1, 22, 12, '1'],
        [1, 13, 10, 16, '2'],
        [11, 13, 22, 16, '3'],
      ]),
      doors: [
        [1, 6, 'W', 'door'],
        [5, 12, 'S', 'door_locked'],
        [16, 12, 'S', 'door'],
        ...[4, 9, 14, 19].map((c) => [c, 1, 'N', 'window'] as Door),
        [22, 6, 'E', 'window'],
      ],
      objects: [
        ...[2, 4, 6, 8, 10].flatMap((r) => [['bookshelf', 3, r] as Put, ['bookshelf', 5, r] as Put, ['bookshelf', 16, r] as Put, ['bookshelf', 18, r] as Put]),
        ['table_long', 10, 4],
        ['table_long', 10, 8],
        ['chair', 10, 3],
        ['chair', 11, 5, { rot: 180 }],
        ['chair', 10, 9, { rot: 180 }],
        ['candelabra', 12, 6],
        ['candelabra', 9, 6],
        ['candelabra', 21, 11],
        ['statue', 22, 1],
        ['bookshelf', 1, 13],
        ['bookshelf', 7, 13],
        ['display_case', 7, 15],
        ['magic_circle', 2, 14],
        ['chest', 10, 16, { hidden: true, label: 'Verbotenes Buch' }],
        ['desk', 13, 14],
        ['chair', 13, 15],
        ['bookshelf', 19, 13],
        ['bed', 22, 15],
        ['candelabra', 11, 16],
      ],
      labels: [
        [7, 11, 'Lesesaal'],
        [3, 16, 'Verbotene Abteilung'],
        [16, 15, 'Bibliothekar'],
      ],
    },
  ),

  // ------------------------------------------------------------------ Steinkreis
  template(
    { key: 'stone_circle', name: 'Steinkreis', category: 'besonders', hint: 'Menhire im Kreis um einen Opferstein, Zauberkreis, heilige Bäume, Quelle', fog: false, ambient: 'dim' },
    {
      plan: organic(24, 20, 'g', [
        ['ellipse', 12, 10, 8, 7, 'G'],
        ['oval', 12, 10, 6, 5.5, 'g'],
        ['ellipse', 19, 16, 2.5, 1.8, 'w'],
        ['line', 12, 16, 12, 19, 2, 'd'],
      ], 29),
      objects: [
        ...Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * 2 * Math.PI
          return ['menhir', Math.round(11.5 + 6.5 * Math.cos(a)), Math.round(9.5 + 6 * Math.sin(a))] as Put
        }).filter(([, c, r]) => !(c === 12 && r === 16) && !(c === 11 && r === 16)),
        ['magic_circle', 10, 8],
        ['altar', 11, 11],
        ['tree_oak', 1, 1],
        ['tree_oak', 20, 1],
        ['tree_pine', 1, 15],
        ['tree_oak', 21, 9],
        ['bush', 4, 9],
        ['mushrooms', 17, 4],
        ['mushrooms', 6, 15],
      ],
      labels: [
        [11, 7, 'Steinkreis'],
        [18, 18, 'Quelle'],
      ],
    },
  ),

  // ------------------------------------------------------------------ Zwergenhalle
  template(
    { key: 'dwarf_hall', name: 'Zwergenhalle', category: 'besonders', hint: 'Säulenhalle im Fels, Lavarinne mit Brücke, Thron, Esse, großes Tor', fog: true, ambient: 'dim' },
    {
      legend: { '1': stone(1), H: { t: 'wood_planks', room: 1 }, R: { t: 'lava', room: 1 }, T: { t: 'tiles', room: 1 } },
      plan: canvas(30, 22, '#', [
        [3, 3, 26, 18, '1'],
        [11, 3, 18, 5, 'T'],
        [4, 10, 25, 11, 'R'],
        [14, 10, 15, 11, 'H'],
        [14, 19, 15, 21, 'p'],
      ]),
      doors: [
        [14, 18, 'S', 'door'],
        [15, 18, 'S', 'door'],
      ],
      objects: [
        ['throne', 14, 3],
        ['brazier', 12, 4],
        ['brazier', 17, 4],
        ['statue', 11, 3],
        ['statue', 18, 3],
        ...[8, 21].flatMap((c) => [['pillar', c, 7] as Put, ['pillar', c, 14] as Put]),
        ...[5, 24].flatMap((c) => [['pillar', c, 7] as Put, ['pillar', c, 14] as Put]),
        ['forge', 3, 15],
        ['anvil', 6, 16],
        ['workbench', 3, 12],
        ['weapon_rack', 23, 17],
        ['armor_stand', 26, 15],
        ['chest', 26, 3, { label: 'Schatz der Ahnen' }],
        ['table_long', 20, 15],
        ['bench', 20, 16],
        ['barrel', 26, 18],
      ],
      labels: [
        [13, 6, 'Thron'],
        [9, 12, 'Lavarinne'],
        [3, 17, 'Schmiede'],
      ],
    },
  ),

  // ------------------------------------------------------------------ Kaserne
  template(
    { key: 'barracks', name: 'Kaserne', category: 'besonders', hint: 'Schlafsaal, Waffenkammer, Speisesaal, Übungsplatz mit Puppen', fog: false, ambient: 'bright' },
    {
      legend: { '1': wood(1), '2': stone(2), '3': wood(3) },
      plan: canvas(24, 18, 'd', [
        [1, 1, 12, 9, '1'],
        [13, 1, 22, 5, '2'],
        [13, 6, 22, 9, '3'],
        [0, 17, 23, 17, 'g'],
      ]),
      doors: [
        [6, 9, 'S', 'door'],
        [12, 7, 'E', 'door'],
        [17, 5, 'S', 'door'],
        [18, 9, 'S', 'door'],
        ...[3, 9].map((c) => [c, 1, 'N', 'window'] as Door),
        [16, 1, 'N', 'window'],
      ],
      objects: [
        ...[1, 3, 5, 7, 9, 11].flatMap((c) => [['bed', c, 1] as Put, ['bed', c, 6] as Put]),
        ['chest', 2, 3],
        ['chest', 8, 3],
        ['weapon_rack', 13, 1],
        ['weapon_rack', 16, 1],
        ['weapon_rack', 20, 1],
        ['armor_stand', 22, 3],
        ['armor_stand', 13, 4],
        ['chest', 22, 5, { label: 'Sold' }],
        ['table_long', 15, 7],
        ['table_long', 19, 7],
        ['bench', 15, 8],
        ['bench', 19, 8],
        ['fireplace', 21, 6],
        ...[4, 8, 12, 16, 20].map((c) => ['training_dummy', c, 13] as Put),
        ['weapon_rack', 1, 11],
        ['barrel', 22, 11],
        ['hay', 2, 15],
        ...[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22].map((c) => ['fence', c, 16] as Put),
      ],
      labels: [
        [4, 4, 'Schlafsaal'],
        [15, 3, 'Waffenkammer'],
        [15, 9, 'Speisesaal'],
        [8, 12, 'Übungsplatz'],
      ],
    },
  ),

  // ------------------------------------------------------------------ Badehaus
  template(
    { key: 'bathhouse', name: 'Badehaus', category: 'besonders', hint: 'Säulenhalle mit Becken, Umkleiden, Dampfraum', fog: false, ambient: 'dim' },
    {
      legend: { '1': { t: 'tiles', room: 1 }, B: { t: 'water_shallow', room: 1 }, D: { t: 'water_deep', room: 1 }, '2': wood(2), '3': wood(3), '4': stone(4) } as Legend,
      plan: canvas(22, 16, '=', [
        [1, 1, 20, 14, '1'],
        [6, 4, 15, 10, 'B'],
        [8, 6, 13, 8, 'D'],
        [1, 11, 5, 14, '2'],
        [16, 11, 20, 14, '3'],
        [16, 1, 20, 5, '4'],
      ]),
      doors: [
        [10, 14, 'S', 'door'],
        [11, 14, 'S', 'door'],
        [5, 12, 'E', 'curtain'],
        [16, 12, 'W', 'curtain'],
        [16, 3, 'W', 'door'],
      ],
      objects: [
        ...[4, 17].flatMap((c) => [['pillar', c, 3] as Put, ['pillar', c, 8] as Put]),
        ['bench', 7, 2],
        ['bench', 12, 2],
        ['bench', 7, 12],
        ['candelabra', 1, 1],
        ['candelabra', 14, 12],
        ['bench', 1, 11],
        ['shelf', 3, 14],
        ['bench', 19, 11],
        ['shelf', 17, 14],
        ['brazier', 18, 3],
        ['bench', 17, 1],
        ['barrel', 20, 5],
      ],
      labels: [
        [9, 5, 'Becken'],
        [2, 13, 'Umkleide'],
        [17, 13, 'Umkleide'],
        [17, 4, 'Dampfraum'],
      ],
    },
  ),
]
