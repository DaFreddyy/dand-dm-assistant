import { type MapTemplate, template } from './build'

const CAVE = { '.': { t: 'cave_floor' } }

export const CAVES: MapTemplate[] = [
  template(
    { key: 'cave_small', name: 'Kleine Höhle (Unterschlupf)', category: 'hoehle', hint: 'Drei Kammern, Lagerfeuer, Schlafplatz, Wasserstelle, enger Eingang', fog: true, ambient: 'dark' },
    {
      legend: CAVE,
      plan: [
        '##################',
        '#####....#####..##',
        '###.......###....#',
        '##........##.....#',
        '##...............#',
        '###.......##.....#',
        '####.....####..###',
        '#####...######.###',
        '####.....####...##',
        '###.......##.....#',
        '###.......#..www.#',
        '####.....#...wW..#',
        '#####...######..##',
        '######ddd#########',
      ],
      objects: [
        ['campfire', 5, 3],
        ['log', 3, 4],
        ['rock_small', 7, 4],
        ['crate', 15, 2],
        ['chest', 16, 3, { label: 'Beute' }],
        ['bed', 14, 1],
        ['stalagmite', 16, 5],
        ['stalagmite', 12, 5],
        ['bones', 4, 9],
        ['rubble_pile', 8, 10],
        ['mushrooms', 11, 11],
        ['stalagmite', 16, 9],
        ['trap', 6, 12, { hidden: true, label: 'Stolperdraht' }],
        ['web', 5, 7],
      ],
      labels: [
        [4, 2, 'Lagerplatz'],
        [13, 3, 'Schlafplatz'],
        [12, 9, 'Wasserstelle'],
        [5, 9, 'Vorkammer'],
      ],
    },
  ),
]
