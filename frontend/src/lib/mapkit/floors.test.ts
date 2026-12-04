import { describe, expect, it } from 'vitest'
import { addObject, addRoom, emptyLayout, setDoor, unitKey, wallMap } from './edit'
import { floorOutline, indoorCells, levelLabel, levelName } from './floors'

const idx = (cols: number, c: number, r: number) => r * cols + c

describe('Stockwerke', () => {
  it('Bezeichnungen', () => {
    expect([levelLabel(2), levelLabel(0), levelLabel(-1)]).toEqual(['OG 2', 'EG', 'UG 1'])
    expect([levelName(1), levelName(-1), levelName(-2)]).toEqual(['1. Obergeschoss', 'Keller', '2. Untergeschoss'])
  })

  // Haus 3..6 × 1..3 auf Wiese, Eingangstür unten, Treppe hoch und Falltür drinnen
  let house = addRoom(emptyLayout(10, 6, 'grass'), { col: 3, row: 1 }, { col: 6, row: 3 }, 'wood_planks')
  house = setDoor(house, unitKey({ x1: 4, y1: 4, x2: 5, y2: 4 }), 'door')
  house = addObject(house, 'stairs_up', { col: 6, row: 1 }).layout
  house = addObject(house, 'trapdoor', { col: 3, row: 3 }).layout

  it('Innenräume: von außen nicht ohne Wand/Tür erreichbar', () => {
    const inside = indoorCells(house)
    expect(inside[idx(10, 4, 2)]).toBe(1)
    expect(inside[idx(10, 0, 0)]).toBe(0)
    expect(inside[idx(10, 4, 4)]).toBe(0)
  })

  it('darüber: Boden nur über dem Haus, Außentür wird Wand, Treppe abwärts an gleicher Stelle', () => {
    const up = floorOutline(house, 'up')
    expect(up.terrain![idx(10, 4, 2)]).toBe(0)
    expect(up.terrain![idx(10, 0, 0)]).toBe(-1)
    expect(wallMap(up.walls ?? []).get(unitKey({ x1: 4, y1: 4, x2: 5, y2: 4 }))).toBe('wall')
    expect(up.objects!.map((o) => [o.type, o.col, o.row])).toEqual([['stairs_down', 6, 1]])
    expect(up.ambient).toBe('bright')
  })

  it('darunter: Fels mit Kellerboden unter dem Haus, Leiter unter der Falltür, dunkel', () => {
    const down = floorOutline(house, 'down')
    expect(down.palette![down.terrain![idx(10, 4, 2)]]).toBe('stone_floor')
    expect(down.palette![down.terrain![idx(10, 0, 0)]]).toBe('rock_wall')
    expect(down.objects!.map((o) => [o.type, o.col, o.row])).toEqual([['ladder', 3, 3]])
    expect(down.ambient).toBe('dark')
  })
})

describe('Ebenenwechsel nur über Übergänge', () => {
  it('Treppe hoch, Falltür runter, Leiter beides, Geheimtür beides, sonst nichts', async () => {
    const { levelExits } = await import('./floors')
    let l = emptyLayout(12, 6, 'stone_floor')
    l = addObject(l, 'stairs_up', { col: 1, row: 1 }).layout // 1×2: Felder (1,1) und (1,2)
    l = addObject(l, 'trapdoor', { col: 6, row: 1 }).layout
    l = addObject(l, 'ladder', { col: 9, row: 4 }).layout
    l = setDoor(l, unitKey({ x1: 4, y1: 5, x2: 5, y2: 5 }), 'secret_door')
    expect(levelExits(l, 2, 2)).toEqual({ up: true, down: false, via: ['Treppe'] }) // daneben
    expect(levelExits(l, 6, 1)).toMatchObject({ up: false, down: true, via: ['Falltür'] })
    expect(levelExits(l, 9, 4)).toMatchObject({ up: true, down: true })
    expect(levelExits(l, 4, 4)).toMatchObject({ up: true, down: true, via: ['Geheimtür'] })
    expect(levelExits(l, 4, 1)).toEqual({ up: false, down: false, via: [] })
    // große Figur (2×2) reicht mit dem Rand an die Treppe
    expect(levelExits(l, 3, 1, 2).up).toBe(false)
    expect(levelExits(l, 2, 3, 2).up).toBe(true)
  })
})

describe('Übergänge zwischen Stockwerken (Pflicht)', () => {
  it('vollständig, fehlendes Gegenstück, kein Übergang', async () => {
    const { floorLink, hasExitTowards } = await import('./floors')
    const base = addObject(emptyLayout(8, 6, 'stone_floor'), 'stairs_up', { col: 2, row: 1 }).layout
    const upEmpty = emptyLayout(8, 6, 'wood_planks')
    const upOk = addObject(upEmpty, 'stairs_down', { col: 2, row: 1 }).layout
    expect(floorLink(base, upOk, 'up')).toEqual({ ok: true, missing: [] })
    expect(floorLink(base, upEmpty, 'up')).toEqual({ ok: false, missing: [{ type: 'stairs_up', col: 2, row: 1, twin: 'stairs_down' }] })
    expect(floorLink(upOk, base, 'down').ok).toBe(true)
    expect(hasExitTowards(base, 'up')).toBe(true)
    expect(hasExitTowards(base, 'down')).toBe(false)
    // Leiter unter einer Falltür
    const cellar = addObject(emptyLayout(8, 6, 'stone_floor'), 'ladder', { col: 5, row: 4 }).layout
    const ground = addObject(emptyLayout(8, 6, 'stone_floor'), 'trapdoor', { col: 5, row: 4 }).layout
    expect(floorLink(ground, cellar, 'down').ok).toBe(true)
    expect(floorLink(cellar, ground, 'up').ok).toBe(true)
  })
})
