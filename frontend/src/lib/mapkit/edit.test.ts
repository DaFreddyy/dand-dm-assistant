import { describe, expect, it } from 'vitest'
import {
  addLabel,
  addObject,
  addRoom,
  addWall,
  brushCells,
  compactPalette,
  duplicateObjects,
  edgeAt,
  emptyLayout,
  eraseAt,
  floodFill,
  mergeWalls,
  moveObjects,
  objectAt,
  paintCells,
  rectCells,
  resize,
  rotateObjects,
  setDoor,
  snapLine,
  terrainAt,
  unitKey,
  wallContaining,
  wallMap,
} from './edit'
import { meshTerrain } from './mesh'

describe('Untergrund', () => {
  it('malt Felder und pflegt die Palette', () => {
    let l = emptyLayout(4, 3)
    l = paintCells(l, [{ col: 0, row: 0 }, { col: 1, row: 0 }], 'grass')
    expect(l.data.palette).toEqual(['grass'])
    expect(terrainAt(l, { col: 1, row: 0 })).toBe('grass')
    expect(terrainAt(l, { col: 2, row: 0 })).toBeNull()
    l = paintCells(l, [{ col: 0, row: 0 }, { col: 1, row: 0 }], 'sand')
    // Gras wird nicht mehr benutzt → aus der Palette entfernt
    expect(l.data.palette).toEqual(['sand'])
    expect(l.data.terrain?.slice(0, 2)).toEqual([0, 0])
  })

  it('ignoriert Felder außerhalb und gibt bei keiner Änderung dasselbe Objekt zurück', () => {
    const l = paintCells(emptyLayout(2, 2), [{ col: 0, row: 0 }], 'dirt')
    expect(paintCells(l, [{ col: 0, row: 0 }, { col: 5, row: 5 }], 'dirt')).toBe(l)
  })

  it('Pinsel und Rechteck', () => {
    expect(brushCells({ col: 5, row: 5 }, 3)).toHaveLength(9)
    expect(brushCells({ col: 5, row: 5 }, 1)).toEqual([{ col: 5, row: 5 }])
    expect(rectCells({ col: 2, row: 1 }, { col: 0, row: 0 })).toHaveLength(6)
  })

  it('füllt zusammenhängende Flächen', () => {
    let l = emptyLayout(5, 5, 'grass')
    // senkrechte Wasserlinie in Spalte 2 teilt die Fläche
    l = paintCells(l, rectCells({ col: 2, row: 0 }, { col: 2, row: 4 }), 'water_shallow')
    l = floodFill(l, { col: 0, row: 0 }, 'dirt')
    expect(terrainAt(l, { col: 1, row: 4 })).toBe('dirt')
    expect(terrainAt(l, { col: 2, row: 2 })).toBe('water_shallow')
    expect(terrainAt(l, { col: 4, row: 4 })).toBe('grass')
  })

  it('compactPalette bildet Indizes neu ab', () => {
    const d = compactPalette({ palette: ['a', 'b', 'c'], terrain: [2, 2, -1, 0] })
    expect(d.palette).toEqual(['a', 'c'])
    expect(d.terrain).toEqual([1, 1, -1, 0])
  })
})

describe('Wände', () => {
  it('rastet auf 0/45/90 Grad ein', () => {
    expect(snapLine({ x: 0, y: 0 }, { x: 5, y: 1 })).toEqual({ x: 5, y: 0 })
    expect(snapLine({ x: 0, y: 0 }, { x: 1, y: 5 })).toEqual({ x: 0, y: 5 })
    expect(snapLine({ x: 0, y: 0 }, { x: 3, y: -4 })).toEqual({ x: 4, y: -4 })
  })

  it('fasst Einheitsstücke zu Strecken zusammen', () => {
    let l = addWall(emptyLayout(10, 10), { x: 0, y: 0 }, { x: 3, y: 0 })
    l = addWall(l, { x: 3, y: 0 }, { x: 6, y: 0 })
    expect(l.data.walls).toHaveLength(1)
    expect(l.data.walls?.[0]).toMatchObject({ x1: 0, y1: 0, x2: 6, y2: 0, kind: 'wall' })
  })

  it('Tür in einer Wand teilt die Wand und lässt sich durchschalten', () => {
    let l = addWall(emptyLayout(10, 10), { x: 0, y: 2 }, { x: 5, y: 2 })
    const key = unitKey({ x1: 2, y1: 2, x2: 3, y2: 2 })
    l = setDoor(l, key, 'door')
    const kinds = (l.data.walls ?? []).map((w) => `${w.kind}:${w.x1}-${w.x2}`).sort()
    expect(kinds).toEqual(['door:2-3', 'wall:0-2', 'wall:3-5'])
    l = setDoor(l, key, 'door')
    expect(wallMap(l.data.walls ?? []).get(key)).toBe('door_open')
    expect(wallContaining(l, key)?.kind).toBe('door_open')
  })

  it('findet die Kante unter dem Zeiger', () => {
    const l = emptyLayout(5, 5)
    expect(edgeAt(l, { x: 2.5, y: 3.1 })).toBe('2,3,3,3')
    expect(edgeAt(l, { x: 1.95, y: 0.4 })).toBe('2,0,2,1')
    expect(edgeAt(l, { x: 2.5, y: 2.5 })).toBeNull()
  })

  it('Raum: Boden + Wände rundum, Innenwände weg, Türen bleiben', () => {
    let l = emptyLayout(10, 10)
    l = addWall(l, { x: 2, y: 3 }, { x: 4, y: 3 }) // liegt im späteren Rauminneren
    l = setDoor(l, unitKey({ x1: 1, y1: 1, x2: 2, y2: 1 }), 'door')
    l = addRoom(l, { col: 1, row: 1 }, { col: 4, row: 4 }, 'stone_floor')
    expect(terrainAt(l, { col: 4, row: 4 })).toBe('stone_floor')
    expect(terrainAt(l, { col: 5, row: 5 })).toBeNull()
    const m = wallMap(l.data.walls ?? [])
    expect(m.size).toBe(16) // Umfang 4×4
    expect(m.get('1,1,2,1')).toBe('door')
    expect(m.has('2,3,3,3')).toBe(false)
  })

  it('mergeWalls ist stabil bei Diagonalen', () => {
    const m = new Map([
      ['0,2,1,1', 'wall' as const],
      ['1,1,2,0', 'wall' as const],
    ])
    expect(mergeWalls(m)).toEqual([{ id: 'w0_2_2_0', x1: 0, y1: 2, x2: 2, y2: 0, kind: 'wall' }])
  })
})

describe('Objekte und Beschriftungen', () => {
  it('platziert, findet, verschiebt und dreht', () => {
    let l = emptyLayout(10, 10)
    const r = addObject(l, 'table_long', { col: 9, row: 3 }) // 2×1 → an den Rand geschoben
    l = r.layout
    const o = l.data.objects![0]
    expect([o.col, o.row, o.w, o.h]).toEqual([8, 3, 2, 1])
    expect(objectAt(l, { col: 9, row: 3 })?.id).toBe(r.id)
    l = moveObjects(l, new Set([r.id]), -3, 2)
    expect([l.data.objects![0].col, l.data.objects![0].row]).toEqual([5, 5])
    l = rotateObjects(l, new Set([r.id]))
    const t = l.data.objects![0]
    expect([t.w, t.h, t.rot]).toEqual([1, 2, 90])
    l = rotateObjects(l, new Set([r.id]), -1)
    expect(l.data.objects![0].rot).toBe(0)
  })

  it('Falle ist standardmäßig verborgen; Duplizieren verschiebt um ein Feld', () => {
    let l = emptyLayout(5, 5)
    const r = addObject(l, 'trap', { col: 1, row: 1 })
    l = r.layout
    expect(l.data.objects![0].hidden).toBe(true)
    const d = duplicateObjects(l, new Set([r.id]))
    expect(d.layout.data.objects).toHaveLength(2)
    expect(d.layout.data.objects![1]).toMatchObject({ col: 2, row: 2 })
  })

  it('Radierer: Wand an der Kante, sonst Beschriftung, Objekt, Untergrund', () => {
    let l = emptyLayout(5, 5, 'grass')
    l = addWall(l, { x: 0, y: 2 }, { x: 5, y: 2 })
    l = addObject(l, 'barrel', { col: 1, row: 0 }).layout
    l = addLabel(l, { col: 3, row: 3 }, 'Hier').layout
    l = eraseAt(l, { x: 0.5, y: 2.05 })
    expect(wallMap(l.data.walls ?? []).has('0,2,1,2')).toBe(false)
    l = eraseAt(l, { x: 3.5, y: 3.5 })
    expect(l.data.labels).toHaveLength(0)
    l = eraseAt(l, { x: 1.5, y: 0.5 })
    expect(l.data.objects).toHaveLength(0)
    l = eraseAt(l, { x: 1.5, y: 0.5 })
    expect(terrainAt(l, { col: 1, row: 0 })).toBeNull()
  })
})

describe('Größe ändern', () => {
  it('fügt links/oben Rand an und verschiebt alles', () => {
    let l = emptyLayout(3, 3)
    l = paintCells(l, [{ col: 0, row: 0 }], 'grass')
    l = addWall(l, { x: 0, y: 1 }, { x: 3, y: 1 })
    l = addObject(l, 'barrel', { col: 2, row: 2 }).layout
    l = resize(l, 5, 4, 2, 1)
    expect([l.cols, l.rows]).toEqual([5, 4])
    expect(terrainAt(l, { col: 2, row: 1 })).toBe('grass')
    expect(l.data.walls?.[0]).toMatchObject({ x1: 2, y1: 2, x2: 5, y2: 2 })
    expect(l.data.objects?.[0]).toMatchObject({ col: 4, row: 3 })
  })

  it('schneidet ab, was nicht mehr passt', () => {
    let l = emptyLayout(6, 6, 'grass')
    l = addObject(l, 'barrel', { col: 5, row: 5 }).layout
    l = addWall(l, { x: 0, y: 5 }, { x: 6, y: 5 })
    l = resize(l, 4, 4)
    expect(l.data.objects).toHaveLength(0)
    expect(l.data.walls).toHaveLength(0)
    expect(l.data.terrain).toHaveLength(16)
  })
})

describe('meshTerrain', () => {
  it('fasst gleiche Flächen zu Rechtecken zusammen', () => {
    // 4×3: links 2 Spalten Gras, rechts Wasser, unten rechts leer
    const t = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0, -1, -1]
    const rects = meshTerrain(t, 4, 3)
    expect(rects).toContainEqual({ t: 0, x: 0, y: 0, w: 2, h: 3 })
    expect(rects).toContainEqual({ t: 1, x: 2, y: 0, w: 2, h: 2 })
    expect(rects).toHaveLength(2)
    // Fläche bleibt vollständig abgedeckt
    expect(rects.reduce((s, r) => s + r.w * r.h, 0)).toBe(10)
  })

  it('liefert nichts bei falscher Länge', () => {
    expect(meshTerrain([0, 0], 3, 3)).toEqual([])
  })
})

describe('Ausschnitte und Bausteine', () => {
  it('kopiert einen Bereich und setzt ihn verschoben wieder ein', async () => {
    const { extractRegion, pasteRegion, clearRegion } = await import('./edit')
    let l = emptyLayout(10, 8, 'grass')
    l = addRoom(l, { col: 1, row: 1 }, { col: 3, row: 2 }, 'stone_floor')
    l = setDoor(l, unitKey({ x1: 2, y1: 3, x2: 3, y2: 3 }), 'door')
    l = addObject(l, 'barrel', { col: 2, row: 1 }).layout
    l = addObject(l, 'tree_oak', { col: 3, row: 2 }).layout // ragt hinaus → nicht dabei
    const part = extractRegion(l, { c1: 1, r1: 1, c2: 3, r2: 2 })
    expect([part.cols, part.rows]).toEqual([3, 2])
    expect(part.data.objects?.map((o) => o.type)).toEqual(['barrel'])
    expect(wallMap(part.data.walls ?? []).size).toBe(10)
    expect(wallMap(part.data.walls ?? []).get('1,2,2,2')).toBe('door')

    const pasted = pasteRegion(l, part, { col: 6, row: 5 })
    expect(terrainAt(pasted, { col: 8, row: 6 })).toBe('stone_floor')
    expect(wallMap(pasted.data.walls ?? []).get('7,7,8,7')).toBe('door')
    expect(pasted.data.objects?.filter((o) => o.type === 'barrel').map((o) => [o.col, o.row])).toEqual([
      [2, 1],
      [7, 5],
    ])
    // neue IDs
    expect(new Set(pasted.data.objects?.map((o) => o.id)).size).toBe(pasted.data.objects?.length)

    const cleared = clearRegion(l, { c1: 1, r1: 1, c2: 3, r2: 2 })
    expect(terrainAt(cleared, { col: 2, row: 1 })).toBeNull()
    expect(cleared.data.objects).toHaveLength(0) // Baum ragte hinein → ebenfalls entfernt
    expect(wallMap(cleared.data.walls ?? []).size).toBe(0)
  })

  it('leere Felder eines Bausteins lassen den Untergrund stehen', async () => {
    const { pasteRegion } = await import('./edit')
    const stamp = { cols: 2, rows: 1, data: { palette: ['water_shallow'], terrain: [0, -1], walls: [], objects: [], labels: [] } }
    const l = pasteRegion(emptyLayout(4, 4, 'grass'), stamp, { col: 1, row: 1 })
    expect(terrainAt(l, { col: 1, row: 1 })).toBe('water_shallow')
    expect(terrainAt(l, { col: 2, row: 1 })).toBe('grass')
  })

  it('mitgelieferte Bausteine sind gültig', async () => {
    const { BUILTIN_STAMPS } = await import('./stamps')
    for (const b of BUILTIN_STAMPS) {
      expect(b.layout.cols).toBeLessThanOrEqual(40)
      expect(b.layout.data.terrain).toHaveLength(b.layout.cols * b.layout.rows)
      const content = (b.layout.data.objects ?? []).length + (b.layout.data.walls ?? []).length + (b.layout.data.terrain ?? []).filter((t) => t >= 0).length
      expect(content, b.name).toBeGreaterThan(0)
      for (const o of b.layout.data.objects ?? []) expect(o.col + (o.w ?? 1) <= b.layout.cols && o.row + (o.h ?? 1) <= b.layout.rows, `${b.name}: ${o.type}`).toBe(true)
    }
    // Lagerfeuer lässt den Boden frei
    const camp = BUILTIN_STAMPS.find((b) => b.key === 'camp')!
    expect(camp.layout.data.terrain?.every((t) => t === -1)).toBe(true)
  })
})
