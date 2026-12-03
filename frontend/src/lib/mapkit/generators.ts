/**
 * Schnellkarten: Generatoren für typische Kampfgebiete. Alle sind deterministisch (Seed) und liefern
 * ein normales Layout, das danach frei im Kartenbau weiterbearbeitet werden kann.
 */
import type { Layout } from '@/api/mapkit'
import type { WallKind } from './catalog'
import { unitKey } from './edit'
import { Draft, type Rect, Rng, valueNoise } from './draft'

export type GeneratorKind = 'tavern' | 'dungeon' | 'cave' | 'forest' | 'field' | 'village' | 'town' | 'castle'
export type Density = 0 | 1 | 2
export type GenOptions = { cols: number; rows: number; density: Density; seed: number }

export const GENERATORS: { kind: GeneratorKind; label: string; hint: string; min: [number, number]; fog: boolean }[] = [
  { kind: 'tavern', label: 'Gebäude / Taverne', hint: 'Schankraum, Küche, Lager, Hof und Straße', min: [14, 12], fog: false },
  { kind: 'dungeon', label: 'Dungeon', hint: 'Räume und Gänge im Fels, Türen, Fallen', min: [16, 14], fog: true },
  { kind: 'cave', label: 'Höhle', hint: 'Verwinkelte Höhle mit Stalagmiten und Wasser', min: [14, 12], fog: true },
  { kind: 'forest', label: 'Wald', hint: 'Bäume, Unterholz, Lichtung und Weg', min: [12, 10], fog: false },
  { kind: 'field', label: 'Feld / Weide', hint: 'Offenes Gelände, hohes Gras, Zäune, Weg', min: [12, 10], fog: false },
  { kind: 'village', label: 'Dorf', hint: 'Dorfplatz mit Brunnen, Häuser, Feldwege', min: [20, 16], fog: false },
  { kind: 'town', label: 'Stadt', hint: 'Marktplatz, dichte Häuser, Pflasterstraßen', min: [20, 16], fog: false },
  { kind: 'castle', label: 'Burg mit Hof', hint: 'Ringmauer, Türme, Tor, Hof, Bergfried, Stall', min: [22, 20], fog: false },
]

const D = (d: Density) => [0.5, 1, 1.7][d]

export function generate(kind: GeneratorKind, opts: GenOptions): Layout {
  const info = GENERATORS.find((g) => g.kind === kind)!
  const cols = Math.max(info.min[0], opts.cols)
  const rows = Math.max(info.min[1], opts.rows)
  const o = { ...opts, cols, rows }
  switch (kind) {
    case 'cave':
      return cave(o)
    case 'dungeon':
      return dungeon(o)
    case 'tavern':
      return tavern(o)
    case 'forest':
      return wilderness(o, true)
    case 'field':
      return wilderness(o, false)
    case 'village':
      return settlement(o, false)
    case 'town':
      return settlement(o, true)
    case 'castle':
      return castle(o)
  }
}

export function randomSeed() {
  return Math.floor(Math.random() * 1_000_000)
}

// ------------------------------------------------------------------ Höhle

function cave({ cols, rows, density, seed }: GenOptions): Layout {
  const R = new Rng(seed)
  let solid: boolean[] = []
  for (let attempt = 0; attempt < 12; attempt++) {
    solid = Array.from({ length: cols * rows }, (_, i) => {
      const c = i % cols
      const r = Math.floor(i / cols)
      return c === 0 || r === 0 || c === cols - 1 || r === rows - 1 || R.chance(0.45)
    })
    const count = (c: number, r: number) => {
      let n = 0
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dc && !dr) continue
          const x = c + dc
          const y = r + dr
          if (x < 0 || y < 0 || x >= cols || y >= rows || solid[y * cols + x]) n++
        }
      return n
    }
    for (let it = 0; it < 5; it++) {
      solid = solid.map((s, i) => {
        const c = i % cols
        const r = Math.floor(i / cols)
        if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) return true
        const n = count(c, r)
        return n >= 5 ? true : n <= 3 ? false : s
      })
    }
    // größte zusammenhängende Höhle behalten
    const region = new Int32Array(cols * rows).fill(-1)
    let best = -1
    let bestSize = 0
    let id = 0
    for (let i = 0; i < cols * rows; i++) {
      if (solid[i] || region[i] >= 0) continue
      const stack = [i]
      region[i] = id
      let size = 0
      while (stack.length) {
        const j = stack.pop()!
        size++
        const c = j % cols
        const r = (j - c) / cols
        for (const [dc, dr] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const x = c + dc
          const y = r + dr
          const k = y * cols + x
          if (x >= 0 && y >= 0 && x < cols && y < rows && !solid[k] && region[k] < 0) {
            region[k] = id
            stack.push(k)
          }
        }
      }
      if (size > bestSize) {
        bestSize = size
        best = id
      }
      id++
    }
    solid = solid.map((s, i) => s || region[i] !== best)
    if (bestSize >= cols * rows * 0.38) break
  }
  const d = new Draft(cols, rows, 'rock_wall', R)
  for (let i = 0; i < cols * rows; i++) if (!solid[i]) d.terrain[i] = 'cave_floor'
  // Wasserlachen, Geröll, Moos
  const water = valueNoise(cols, rows, R, 5)
  const rubble = valueNoise(cols, rows, R, 3)
  for (let i = 0; i < cols * rows; i++) {
    if (solid[i]) continue
    if (water[i] > 0.78 - 0.04 * density) d.terrain[i] = water[i] > 0.9 ? 'water_deep' : 'water_shallow'
    else if (rubble[i] > 0.8) d.terrain[i] = 'rubble'
    else if (rubble[i] < 0.12) d.terrain[i] = 'moss'
  }
  const floor = cols * rows - solid.filter(Boolean).length
  const all: Rect = { c1: 1, r1: 1, c2: cols - 2, r2: rows - 2 }
  const k = D(density)
  const n = (rate: number) => Math.round(floor * rate * k)
  for (let i = 0; i < n(0.025); i++) d.scatter('stalagmite', all)
  for (let i = 0; i < n(0.012); i++) d.scatter('mushrooms', all)
  for (let i = 0; i < n(0.008); i++) d.scatter('rubble_pile', all)
  for (let i = 0; i < n(0.005); i++) d.scatter('bones', all)
  for (let i = 0; i < n(0.004); i++) d.scatter('web', all)
  if (R.chance(0.6)) d.scatter('rock_large', all)
  d.scatter('chest', all, { label: 'Schatz' })
  return d.toLayout()
}

// ------------------------------------------------------------------ Dungeon

type Room = Rect & { id: number }

function dungeon({ cols, rows, density, seed }: GenOptions): Layout {
  const R = new Rng(seed)
  const rooms: Room[] = []
  // BSP: Fläche teilen, bis die Teile klein genug sind; in jedem Blatt ein Raum
  const split = (x: number, y: number, w: number, h: number, depth: number) => {
    const canH = w >= 14
    const canV = h >= 12
    if (depth > 5 || (!canH && !canV) || (depth > 2 && R.chance(0.15))) {
      const rw = R.int(Math.min(4, w - 2), Math.min(10, w - 2))
      const rh = R.int(Math.min(3, h - 2), Math.min(8, h - 2))
      if (rw < 3 || rh < 3) return
      const rx = x + R.int(1, Math.max(1, w - rw - 1))
      const ry = y + R.int(1, Math.max(1, h - rh - 1))
      rooms.push({ id: rooms.length + 1, c1: rx, r1: ry, c2: rx + rw - 1, r2: ry + rh - 1 })
      return
    }
    if (canH && (!canV || w > h * 1.2 || (w >= h && R.chance(0.6)))) {
      const s = R.int(Math.floor(w * 0.35), Math.ceil(w * 0.65))
      split(x, y, s, h, depth + 1)
      split(x + s, y, w - s, h, depth + 1)
    } else {
      const s = R.int(Math.floor(h * 0.35), Math.ceil(h * 0.65))
      split(x, y, w, s, depth + 1)
      split(x, y + s, w, h - s, depth + 1)
    }
  }
  split(0, 0, cols, rows, 0)

  // Bereich je Feld: Raum-ID, 0 = Gang, null = Fels
  const region: (number | null)[] = Array(cols * rows).fill(null)
  for (const room of rooms) for (let r = room.r1; r <= room.r2; r++) for (let c = room.c1; c <= room.c2; c++) region[r * cols + c] = room.id
  const openings = new Map<string, WallKind>()
  const center = (rm: Rect) => ({ c: Math.floor((rm.c1 + rm.c2) / 2), r: Math.floor((rm.r1 + rm.r2) / 2) })
  const doorKind = (): WallKind => {
    const x = R.next()
    return x < 0.62 ? 'door' : x < 0.8 ? 'door_open' : x < 0.93 ? 'door_locked' : 'secret_door'
  }
  // Gänge: jeder Raum mit seinem Nachbarn in Entstehungsreihenfolge (BSP-Geschwister liegen nebeneinander)
  const carve = (a: Rect, b: Rect) => {
    const p = center(a)
    const q = center(b)
    const path: { c: number; r: number }[] = []
    let { c, r } = p
    const horizontalFirst = R.chance(0.5)
    const stepTo = (tc: number, tr: number) => {
      while (c !== tc || r !== tr) {
        if (c !== tc) c += Math.sign(tc - c)
        else r += Math.sign(tr - r)
        path.push({ c, r })
      }
    }
    if (horizontalFirst) {
      stepTo(q.c, r)
      stepTo(q.c, q.r)
    } else {
      stepTo(c, q.r)
      stepTo(q.c, q.r)
    }
    let prev = p
    let prevRegion = region[p.r * cols + p.c]
    for (const cell of path) {
      const i = cell.r * cols + cell.c
      if (region[i] === null) region[i] = 0
      const cur = region[i]
      if (cur !== prevRegion) {
        // Übergang Raum ↔ Gang: Tür
        const k =
          cell.c !== prev.c
            ? unitKey({ x1: Math.max(cell.c, prev.c), y1: cell.r, x2: Math.max(cell.c, prev.c), y2: cell.r + 1 })
            : unitKey({ x1: cell.c, y1: Math.max(cell.r, prev.r), x2: cell.c + 1, y2: Math.max(cell.r, prev.r) })
        if (!openings.has(k)) openings.set(k, cur === 0 || prevRegion === 0 ? doorKind() : 'door_open')
      }
      prev = cell
      prevRegion = cur
    }
  }
  for (let i = 1; i < rooms.length; i++) carve(rooms[i - 1], rooms[i])
  if (rooms.length > 3 && R.chance(0.5)) carve(rooms[0], rooms[rooms.length - 1]) // Rundweg

  const d = new Draft(cols, rows, 'rock_wall', R)
  for (let i = 0; i < cols * rows; i++) if (region[i] !== null) d.terrain[i] = 'stone_floor'
  // Gänge, die an Räumen entlanglaufen, bekommen Wände – nur die Türen verbinden
  d.autoWalls((c, r) => region[r * cols + c], openings)

  const k = D(density)
  const themes = ['crypt', 'store', 'temple', 'guard', 'empty', 'empty'] as const
  rooms.forEach((rm, i) => {
    const inner: Rect = rm
    const area = (rm.c2 - rm.c1 + 1) * (rm.r2 - rm.r1 + 1)
    if (i === 0) {
      d.scatter('stairs_up', inner)
      d.label(rm.c1, rm.r1, 'Eingang')
      return
    }
    if (i === rooms.length - 1) {
      d.scatter('stairs_down', inner)
      d.scatter('chest', inner, { label: 'Schatz' })
      d.scatter('trap', inner, { hidden: true, label: 'Falle' })
    }
    const theme = R.pick(themes)
    const count = Math.max(1, Math.round((area / 8) * k))
    if (theme === 'crypt') {
      for (let j = 0; j < count; j++) d.scatter('sarcophagus', inner)
      d.scatter('candelabra', inner)
      for (let j = 0; j < count; j++) d.scatter('bones', inner)
    } else if (theme === 'store') {
      for (let j = 0; j < count * 2; j++) d.scatter(R.pick(['crate', 'barrel']), inner)
      d.scatter('shelf', inner)
    } else if (theme === 'temple') {
      d.fill(inner, 'tiles')
      d.scatter('altar', inner)
      if (rm.c2 - rm.c1 >= 4 && rm.r2 - rm.r1 >= 3) {
        d.place('pillar', rm.c1 + 1, rm.r1 + 1)
        d.place('pillar', rm.c2 - 1, rm.r1 + 1)
        d.place('pillar', rm.c1 + 1, rm.r2 - 1)
        d.place('pillar', rm.c2 - 1, rm.r2 - 1)
      }
      d.scatter('statue', inner)
    } else if (theme === 'guard') {
      d.scatter('table_round', inner)
      for (let j = 0; j < 2; j++) d.scatter('chair', inner)
      d.scatter('bench', inner)
      d.scatter('barrel', inner)
    } else {
      for (let j = 0; j < count; j++) d.scatter(R.pick(['rubble_pile', 'web', 'bones']), inner)
      if (R.chance(0.3)) d.fill({ c1: rm.c1, r1: rm.r1, c2: Math.min(rm.c2, rm.c1 + 1), r2: rm.r2 }, 'moss')
    }
  })
  // Fallen in Gängen
  for (let j = 0; j < Math.round(2 * k); j++) {
    for (let t = 0; t < 40; t++) {
      const c = R.int(0, cols - 1)
      const r = R.int(0, rows - 1)
      if (region[r * cols + c] === 0 && d.place('trap', c, r, { hidden: true, label: 'Falle', allowReserved: false })) break
    }
  }
  return d.toLayout()
}

// ------------------------------------------------------------------ Gebäude / Taverne

function tavern({ cols, rows, density, seed }: GenOptions): Layout {
  const R = new Rng(seed)
  const d = new Draft(cols, rows, 'grass', R)
  const k = D(density)
  // Straße unten
  const roadH = rows >= 14 ? 3 : 2
  d.fill({ c1: 0, r1: rows - roadH, c2: cols - 1, r2: rows - 1 }, 'cobblestone')
  // Gebäude: höchstens 26 × 16, mittig oben
  const bw = Math.min(cols - 4, 26)
  const bh = Math.min(rows - roadH - 3, 16)
  const bx = Math.floor((cols - bw) / 2)
  const by = 1
  const hallW = Math.max(6, Math.round(bw * 0.62))
  const hall: Rect = { c1: bx, r1: by, c2: bx + hallW - 1, r2: by + bh - 1 }
  const sideX = hall.c2 + 1
  const kitchenH = Math.max(3, Math.floor(bh / 2))
  const kitchen: Rect = { c1: sideX, r1: by, c2: bx + bw - 1, r2: by + kitchenH - 1 }
  const store: Rect = { c1: sideX, r1: by + kitchenH, c2: bx + bw - 1, r2: by + bh - 1 }
  d.room(hall, 'wood_planks')
  d.room(kitchen, 'tiles')
  d.room(store, 'stone_floor')
  const midC = Math.floor((hall.c1 + hall.c2) / 2)
  // Türen
  d.door(midC, hall.r2 + 1, midC + 1, hall.r2 + 1, 'door') // Eingang
  const kd = R.int(kitchen.r1 + 1, kitchen.r2 - 1)
  d.door(sideX, kd, sideX, kd + 1, 'door_open')
  const sd = R.int(store.c1, store.c2 - 1)
  d.door(sd, store.r1, sd + 1, store.r1, 'door')
  const bd = R.int(store.r1 + 1, store.r2 - 1)
  d.door(store.c2 + 1, bd, store.c2 + 1, bd + 1, 'door_locked') // Hintertür
  // Fenster in der oberen Außenwand
  for (let c = hall.c1 + 2; c < hall.c2 - 1; c += 4) d.door(c, by, c + 1, by, 'window')
  for (let c = kitchen.c1 + 1; c < kitchen.c2; c += 4) d.door(c, by, c + 1, by, 'window')
  // Weg zur Tür frei halten
  for (let r = hall.r2 - 1; r <= hall.r2; r++) d.reserve(midC, r)
  for (let r = hall.r2 + 1; r < rows - roadH; r++) {
    d.set(midC, r, 'road')
    d.reserve(midC, r)
  }
  // Schankraum
  d.place('fireplace', hall.c1 + 1, hall.r1)
  if (!d.place('counter', hall.c2 - 3, hall.r1 + 1)) d.scatter('counter', { ...hall, r2: hall.r1 + 3 })
  d.scatter('barrel', { c1: hall.c2 - 3, r1: hall.r1, c2: hall.c2, r2: hall.r1 })
  d.scatter('barrel', { c1: hall.c2 - 3, r1: hall.r1, c2: hall.c2, r2: hall.r1 })
  d.label(Math.floor((hall.c1 + hall.c2) / 2) - 1, hall.r1 + 2, 'Schankraum', false)
  const tables = Math.max(2, Math.round(((hallW * bh) / 22) * k))
  for (let i = 0; i < tables; i++) {
    for (let t = 0; t < 20; t++) {
      const c = R.int(hall.c1 + 1, hall.c2 - 2)
      const r = R.int(hall.r1 + 3, hall.r2 - 1)
      if (d.place(R.chance(0.7) ? 'table_round' : 'table_long', c, r)) {
        d.place('chair', c - 1, r, { rot: 90, keepConnected: false })
        d.place('chair', c + (R.chance(0.5) ? 1 : 2), r, { rot: 270, keepConnected: false })
        break
      }
    }
  }
  // Küche
  d.scatter('table_long', kitchen)
  d.scatter('barrel', kitchen)
  d.scatter('shelf', kitchen)
  if (kitchen.c2 - kitchen.c1 >= 3) d.place('fireplace', kitchen.c2 - 1, kitchen.r1)
  // Lager
  for (let i = 0; i < Math.round(4 * k); i++) d.scatter(R.pick(['crate', 'barrel', 'crate']), store)
  d.scatter('chest', store, { label: 'Kasse' })
  // Draußen
  const yard: Rect = { c1: 0, r1: by + bh + 1, c2: cols - 1, r2: rows - roadH - 1 }
  if (yard.r2 >= yard.r1 + 1) {
    d.scatter('well', yard)
    d.scatter('wagon', { c1: 0, r1: rows - roadH, c2: cols - 1, r2: rows - 1 }, { rot: 90 })
  }
  const outside: Rect = { c1: 0, r1: 0, c2: cols - 1, r2: rows - roadH - 1 }
  for (let i = 0; i < Math.round(3 * k); i++) d.scatter(R.pick(['tree_oak', 'bush', 'bush', 'tree_pine']), outside, { on: ['grass'] })
  return d.toLayout()
}

// ------------------------------------------------------------------ Wald / Feld

function wilderness({ cols, rows, density, seed }: GenOptions, forest: boolean): Layout {
  const R = new Rng(seed)
  const d = new Draft(cols, rows, 'grass', R)
  const k = D(density)
  const lush = valueNoise(cols, rows, R, forest ? 4 : 6)
  const wet = valueNoise(cols, rows, R, 7)
  for (let i = 0; i < cols * rows; i++) {
    if (forest && lush[i] > 0.45) d.terrain[i] = 'forest_floor'
    if (lush[i] > (forest ? 0.78 : 0.62)) d.terrain[i] = 'tall_grass'
    if (!forest && wet[i] > 0.86) d.terrain[i] = wet[i] > 0.93 ? 'water_deep' : 'water_shallow'
  }
  // Weg von links nach rechts (Zufallslauf, 1–2 Felder breit)
  let r = R.int(Math.floor(rows / 3), Math.ceil((rows * 2) / 3))
  const wide = !forest || R.chance(0.5)
  for (let c = 0; c < cols; c++) {
    for (const y of wide ? [r, r + 1] : [r]) {
      if (y >= 0 && y < rows) {
        d.set(c, y, 'road')
        d.reserve(c, y)
      }
    }
    if (R.chance(0.35)) r = Math.max(1, Math.min(rows - 3, r + (R.chance(0.5) ? 1 : -1)))
  }
  const all: Rect = { c1: 0, r1: 0, c2: cols - 1, r2: rows - 1 }
  if (forest) {
    // Lichtung in der Mitte frei halten
    const cc = Math.floor(cols / 2)
    const cr = Math.floor(rows / 2)
    const rad = Math.max(2, Math.floor(Math.min(cols, rows) / 6))
    for (let y = cr - rad; y <= cr + rad; y++) for (let x = cc - rad; x <= cc + rad; x++) if ((x - cc) ** 2 + (y - cr) ** 2 <= rad * rad) d.reserve(x, y)
    const trees = Math.round(((cols * rows) / 14) * k)
    for (let i = 0; i < trees; i++) d.scatter(R.chance(0.55) ? 'tree_oak' : 'tree_pine', all, { tries: 8 })
    for (let i = 0; i < Math.round(((cols * rows) / 30) * k); i++) d.scatter('bush', all, { tries: 6 })
    for (let i = 0; i < Math.round(3 * k); i++) d.scatter(R.pick(['log', 'rock_small', 'mushrooms', 'rock_large']), all)
    if (R.chance(0.5)) d.place('campfire', cc, cr, { allowReserved: true })
  } else {
    // Zäune entlang einer Weide
    const fy = R.chance(0.5) ? 1 : rows - 3
    const fx1 = R.int(1, Math.floor(cols / 3))
    const fx2 = Math.min(cols - 2, fx1 + R.int(5, Math.floor(cols / 2)))
    for (let x = fx1; x <= fx2; x++) d.place('fence', x, fy, { keepConnected: false })
    for (let i = 0; i < Math.round(((cols * rows) / 70) * k); i++) d.scatter(R.chance(0.6) ? 'tree_oak' : 'bush', all, { tries: 8 })
    for (let i = 0; i < Math.round(3 * k); i++) d.scatter(R.pick(['rock_small', 'rock_large', 'log']), all)
    if (R.chance(0.6)) d.scatter('wagon', all, { rot: 90, allowReserved: true, on: ['grass', 'road', 'tall_grass'] })
  }
  return d.toLayout()
}

// ------------------------------------------------------------------ Dorf / Stadt

function settlement({ cols, rows, density, seed }: GenOptions, town: boolean): Layout {
  const R = new Rng(seed)
  const d = new Draft(cols, rows, town ? 'dirt' : 'grass', R)
  const k = D(density)
  const street = town ? 'cobblestone' : 'road'
  // Platz in der Mitte
  const pw = Math.max(5, Math.round(cols * (town ? 0.32 : 0.28)))
  const ph = Math.max(4, Math.round(rows * (town ? 0.3 : 0.26)))
  const px = Math.floor((cols - pw) / 2)
  const py = Math.floor((rows - ph) / 2)
  const square: Rect = { c1: px, r1: py, c2: px + pw - 1, r2: py + ph - 1 }
  d.fill(square, 'cobblestone')
  // Straßen vom Platz zu allen vier Rändern
  const sx = Math.floor(cols / 2) - 1
  const sy = Math.floor(rows / 2) - 1
  const streets: Rect[] = [
    { c1: sx, r1: 0, c2: sx + 1, r2: rows - 1 },
    { c1: 0, r1: sy, c2: cols - 1, r2: sy + 1 },
  ]
  for (const s of streets) {
    d.fill(s, street)
    d.reserveRect(s)
  }
  if (!d.place('well', Math.floor((square.c1 + square.c2) / 2) - 1, square.r1)) d.scatter('well', square)
  for (let i = 0; i < Math.round(3 * k); i++) {
    if (d.scatter('table_long', square)) d.scatter('crate', square)
  }
  // Häuser in den vier Vierteln
  const quarters: Rect[] = [
    { c1: 0, r1: 0, c2: sx - 1, r2: sy - 1 },
    { c1: sx + 2, r1: 0, c2: cols - 1, r2: sy - 1 },
    { c1: 0, r1: sy + 2, c2: sx - 1, r2: rows - 1 },
    { c1: sx + 2, r1: sy + 2, c2: cols - 1, r2: rows - 1 },
  ]
  const taken: Rect[] = [square]
  const overlaps = (a: Rect, b: Rect, gap: number) => a.c1 - gap <= b.c2 && a.c2 + gap >= b.c1 && a.r1 - gap <= b.r2 && a.r2 + gap >= b.r1
  for (const q of quarters) {
    const houses = Math.round((town ? 4 : 2) * k) + 1
    for (let h = 0; h < houses; h++) {
      for (let t = 0; t < 30; t++) {
        const w = R.int(4, town ? 6 : 7)
        const hh = R.int(3, town ? 5 : 6)
        const c1 = R.int(q.c1 + 1, Math.max(q.c1 + 1, q.c2 - w))
        const r1 = R.int(q.r1 + 1, Math.max(q.r1 + 1, q.r2 - hh))
        const house: Rect = { c1, r1, c2: c1 + w - 1, r2: r1 + hh - 1 }
        if (house.c2 > q.c2 - 1 || house.r2 > q.r2 - 1) continue
        if (taken.some((x) => overlaps(house, x, 1))) continue
        taken.push(house)
        d.room(house, R.chance(0.6) ? 'wood_planks' : 'stone_floor')
        if (w >= 5) d.door(house.c1 + 1, house.r1, house.c1 + 2, house.r1, 'window')
        // Tür zur nächsten Straße
        const toStreetX = Math.abs((house.c1 + house.c2) / 2 - sx) < Math.abs((house.r1 + house.r2) / 2 - sy)
        if (toStreetX) {
          const dy = R.int(house.r1, house.r2)
          const x = house.c2 < sx ? house.c2 + 1 : house.c1
          d.door(x, dy, x, dy + 1, 'door')
        } else {
          const dx = R.int(house.c1, house.c2)
          const y = house.r2 < sy ? house.r2 + 1 : house.r1
          d.door(dx, y, dx + 1, y, 'door')
        }
        d.scatter(R.pick(['table_round', 'table_long']), house)
        d.scatter('bed', house)
        d.scatter(R.pick(['chest', 'barrel', 'shelf']), house)
        break
      }
    }
  }
  if (!town) {
    const all: Rect = { c1: 0, r1: 0, c2: cols - 1, r2: rows - 1 }
    for (let i = 0; i < Math.round(((cols * rows) / 60) * k); i++) d.scatter(R.pick(['tree_oak', 'bush', 'tree_pine']), all, { tries: 8, on: ['grass'] })
    d.scatter('wagon', all, { rot: 90, allowReserved: true, on: ['grass', 'road'] })
  } else {
    for (let i = 0; i < Math.round(4 * k); i++) d.scatter(R.pick(['barrel', 'crate']), { c1: 0, r1: 0, c2: cols - 1, r2: rows - 1 }, { on: ['dirt', 'cobblestone'] })
  }
  return d.toLayout()
}

// ------------------------------------------------------------------ Burg mit Hof

function castle({ cols, rows, density, seed }: GenOptions): Layout {
  const R = new Rng(seed)
  const d = new Draft(cols, rows, 'grass', R)
  const k = D(density)
  const moat = cols >= 26 && rows >= 24
  const m = moat ? 3 : 1 // Rand bis zur Mauer
  if (moat) {
    const ring: Rect = { c1: 1, r1: 1, c2: cols - 2, r2: rows - 2 }
    for (let r = ring.r1; r <= ring.r2; r++)
      for (let c = ring.c1; c <= ring.c2; c++) if (c <= 2 || r <= 2 || c >= cols - 3 || r >= rows - 3) d.set(c, r, 'water_deep')
  }
  const yard: Rect = { c1: m + 1, r1: m + 1, c2: cols - m - 2, r2: rows - m - 2 }
  d.fill(yard, 'dirt')
  // Ringmauer als massiver Stein (1 Feld) mit Wänden
  const wall: Rect = { c1: m, r1: m, c2: cols - m - 1, r2: rows - m - 1 }
  for (let r = wall.r1; r <= wall.r2; r++) for (let c = wall.c1; c <= wall.c2; c++) if (c === wall.c1 || r === wall.r1 || c === wall.c2 || r === wall.r2) d.set(c, r, 'rock_wall')
  // Wände entlang der Ringmauer zum Hof hin
  d.wall(yard.c1, yard.r1, yard.c2 + 1, yard.r1, 'wall', false)
  d.wall(yard.c1, yard.r2 + 1, yard.c2 + 1, yard.r2 + 1, 'wall', false)
  d.wall(yard.c1, yard.r1, yard.c1, yard.r2 + 1, 'wall', false)
  d.wall(yard.c2 + 1, yard.r1, yard.c2 + 1, yard.r2 + 1, 'wall', false)
  // Ecktürme 3×3 (begehbar, mit Tür zum Hof)
  const towers: Rect[] = [
    { c1: wall.c1, r1: wall.r1, c2: wall.c1 + 2, r2: wall.r1 + 2 },
    { c1: wall.c2 - 2, r1: wall.r1, c2: wall.c2, r2: wall.r1 + 2 },
    { c1: wall.c1, r1: wall.r2 - 2, c2: wall.c1 + 2, r2: wall.r2 },
    { c1: wall.c2 - 2, r1: wall.r2 - 2, c2: wall.c2, r2: wall.r2 },
  ]
  for (const t of towers) d.room(t, 'stone_floor')
  d.door(towers[0].c2 + 1, towers[0].r1 + 1, towers[0].c2 + 1, towers[0].r1 + 2, 'door')
  d.door(towers[1].c1, towers[1].r1 + 1, towers[1].c1, towers[1].r1 + 2, 'door')
  d.door(towers[2].c2 + 1, towers[2].r1 + 1, towers[2].c2 + 1, towers[2].r1 + 2, 'door')
  d.door(towers[3].c1, towers[3].r1 + 1, towers[3].c1, towers[3].r1 + 2, 'door')
  for (const t of towers) d.scatter(R.pick(['barrel', 'crate', 'ladder']), t)
  // Tor unten in der Mitte: Mauerfeld öffnen, Fallgitter
  const gx = Math.floor(cols / 2) - 1
  for (const x of [gx, gx + 1]) {
    d.set(x, wall.r2, 'cobblestone')
    d.walls.set(unitKey({ x1: x, y1: wall.r2, x2: x + 1, y2: wall.r2 }), 'door_open')
    d.walls.set(unitKey({ x1: x, y1: wall.r2 + 1, x2: x + 1, y2: wall.r2 + 1 }), 'portcullis')
  }
  d.wall(gx, wall.r2, gx, wall.r2 + 1)
  d.wall(gx + 2, wall.r2, gx + 2, wall.r2 + 1)
  // Weg vom Tor zum Bergfried, Zugbrücke über den Graben
  for (let r = wall.r2 + 1; r < rows; r++) {
    for (const x of [gx, gx + 1]) {
      if (d.get(x, r) === 'water_deep') d.set(x, r, 'wood_planks')
      else d.set(x, r, 'road')
      d.reserve(x, r)
    }
  }
  // Bergfried hinten in der Mitte
  const kw = Math.min(9, Math.max(5, Math.floor((yard.c2 - yard.c1) / 3)))
  const kh = Math.min(7, Math.max(4, Math.floor((yard.r2 - yard.r1) / 3)))
  const kx = Math.floor((cols - kw) / 2)
  const keep: Rect = { c1: kx, r1: yard.r1, c2: kx + kw - 1, r2: yard.r1 + kh - 1 }
  d.room(keep, 'stone_floor')
  d.fill({ c1: keep.c1 + 1, r1: keep.r1 + 1, c2: keep.c2 - 1, r2: keep.r2 - 1 }, 'carpet')
  d.door(gx, keep.r2 + 1, gx + 1, keep.r2 + 1, 'door')
  d.door(gx + 1, keep.r2 + 1, gx + 2, keep.r2 + 1, 'door')
  d.place('throne', gx, keep.r1)
  d.place('candelabra', keep.c1, keep.r1, { keepConnected: false })
  d.place('candelabra', keep.c2, keep.r1, { keepConnected: false })
  d.label(keep.c1 + 1, keep.r2 - 1, 'Bergfried', false)
  for (let r = keep.r2 + 1; r <= yard.r2; r++) for (const x of [gx, gx + 1]) {
    d.set(x, r, 'cobblestone')
    d.reserve(x, r)
  }
  // Stall links, Lager rechts
  const sw = Math.min(6, Math.floor((kx - yard.c1) - 2))
  if (sw >= 3) {
    const stable: Rect = { c1: yard.c1 + 3, r1: Math.floor((yard.r1 + yard.r2) / 2), c2: yard.c1 + 3 + sw - 1, r2: Math.min(yard.r2 - 3, Math.floor((yard.r1 + yard.r2) / 2) + 3) }
    if (stable.r2 - stable.r1 >= 2) {
      d.room(stable, 'dirt')
      d.door(stable.c2 + 1, stable.r1 + 1, stable.c2 + 1, stable.r1 + 2, 'door_open')
      d.scatter('wagon', stable, { rot: 90 })
      d.scatter('barrel', stable)
      d.label(stable.c1, stable.r1, 'Stall', false)
    }
  }
  const yardFree: Rect = { c1: yard.c1 + 1, r1: keep.r2 + 2, c2: yard.c2 - 1, r2: yard.r2 - 1 }
  d.scatter('well', yardFree)
  for (let i = 0; i < Math.round(4 * k); i++) d.scatter(R.pick(['crate', 'barrel', 'table_round', 'campfire']), yardFree)
  // Draußen
  const outside: Rect = { c1: 0, r1: 0, c2: cols - 1, r2: rows - 1 }
  if (!moat) for (let i = 0; i < Math.round(2 * k); i++) d.scatter(R.pick(['tree_oak', 'bush']), outside, { on: ['grass'] })
  return d.toLayout()
}
