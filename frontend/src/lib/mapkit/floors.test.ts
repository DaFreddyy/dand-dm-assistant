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
