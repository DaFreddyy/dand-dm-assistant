import { describe, expect, it } from 'vitest'
import { addObject, addRoom, emptyLayout, paintCells, setDoor, unitKey } from './edit'
import { cellFrac, cellRevealed, lightLevels, lightSources, visibleCells } from './vision'

const idx = (cols: number, c: number, r: number) => r * cols + c

describe('Sichtlinien', () => {
  it('freie Fläche: alles sichtbar, Sichtweite begrenzt', () => {
    const l = emptyLayout(8, 6, 'grass')
    expect(visibleCells(l, [{ col: 0, row: 0, size: 1 }]).size).toBe(48)
    const near = visibleCells(l, [{ col: 0, row: 0, size: 1 }], 2)
    expect(near.has(idx(8, 2, 2))).toBe(true)
    expect(near.has(idx(8, 3, 0))).toBe(false)
  })

  it('Raum: von außen sieht man nicht hinein, durch die offene Tür schon', () => {
    // Raum Felder 2..5 × 2..5 mit Wänden rundum
    let l = addRoom(emptyLayout(10, 10, 'grass'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const outside = { col: 3, row: 0, size: 1 }
    let seen = visibleCells(l, [outside])
    expect(seen.has(idx(10, 3, 3))).toBe(false) // Innenraum
    expect(seen.has(idx(10, 3, 1))).toBe(true) // davor
    expect(seen.has(idx(10, 3, 8))).toBe(false) // hinter dem Raum
    // geschlossene Tür blockiert, offene nicht
    l = setDoor(l, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'door')
    expect(visibleCells(l, [outside]).has(idx(10, 3, 3))).toBe(false)
    l = setDoor(l, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'door_open')
    seen = visibleCells(l, [outside])
    expect(seen.has(idx(10, 3, 3))).toBe(true)
    expect(seen.has(idx(10, 3, 4))).toBe(true)
    // Fenster lassen durchsehen
    let w = addRoom(emptyLayout(10, 10, 'grass'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    w = setDoor(w, unitKey({ x1: 3, y1: 2, x2: 4, y2: 2 }), 'window')
    expect(visibleCells(w, [outside]).has(idx(10, 3, 3))).toBe(true)
  })

  it('Säule und Fels werfen Schatten, sind aber selbst sichtbar', () => {
    let l = emptyLayout(9, 3, 'stone_floor')
    l = addObject(l, 'pillar', { col: 3, row: 1 }).layout
    const seen = visibleCells(l, [{ col: 0, row: 1, size: 1 }])
    expect(seen.has(idx(9, 3, 1))).toBe(true)
    expect(seen.has(idx(9, 8, 1))).toBe(false) // genau dahinter
    expect(seen.has(idx(9, 8, 0))).toBe(true) // seitlich vorbei
    const rock = paintCells(emptyLayout(9, 3, 'grass'), [{ col: 4, row: 0 }, { col: 4, row: 1 }, { col: 4, row: 2 }], 'rock_wall')
    const behind = visibleCells(rock, [{ col: 0, row: 1, size: 1 }])
    expect(behind.has(idx(9, 4, 1))).toBe(true)
    expect(behind.has(idx(9, 6, 1))).toBe(false)
  })

  it('mehrere SC zusammen; aufgedeckte Rechtecke', () => {
    const l = addRoom(emptyLayout(10, 10, 'grass'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const both = visibleCells(l, [
      { col: 3, row: 0, size: 1 },
      { col: 3, row: 3, size: 1 },
    ])
    expect(both.has(idx(10, 4, 4))).toBe(true) // innen über den zweiten SC
    expect(both.has(idx(10, 0, 0))).toBe(true)
    expect(cellRevealed([{ x1: 0, y1: 0, x2: 0.5, y2: 0.5 }], 10, 10, 4, 4)).toBe(true)
    expect(cellRevealed([{ x1: 0, y1: 0, x2: 0.5, y2: 0.5 }], 10, 10, 5, 4)).toBe(false)
  })
})

describe('Wirkungsbereiche an Wänden', () => {
  it('Feuerball im Raum erreicht nichts hinter der Wand, durch die offene Tür schon', async () => {
    const { effectReach } = await import('./vision')
    const { affected } = await import('@/lib/areas')
    // Raum 2..5 × 2..5, Ursprung mitten im Raum
    let l = addRoom(emptyLayout(10, 10, 'stone_floor'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    const reach = effectReach(l, 4, 4)
    expect(reach(3, 3)).toBe(true)
    expect(reach(1, 4)).toBe(false) // hinter der linken Wand
    const ball = { shape: 'sphere', origin_x: 4, origin_y: 4, direction: 0, size_m: 6, width_m: 1.5 }
    const tokens = [
      { id: 1, col: 3, row: 3, size: 'medium' as const },
      { id: 2, col: 0, row: 4, size: 'medium' as const },
      { id: 3, col: 7, row: 4, size: 'medium' as const },
    ]
    expect([...affected(ball, tokens)].sort()).toEqual([1, 2, 3]) // ohne Karte: alles im Radius
    expect([...affected(ball, tokens, reach)]).toEqual([1])
    // rechte Wand bekommt eine offene Tür auf Höhe der Figur 3
    l = setDoor(l, unitKey({ x1: 6, y1: 4, x2: 6, y2: 5 }), 'door_open')
    expect([...affected(ball, tokens, effectReach(l, 4, 4))].sort()).toEqual([1, 3])
    // Fenster halten die Wirkung auf
    l = setDoor(l, unitKey({ x1: 6, y1: 4, x2: 6, y2: 5 }), 'window')
    expect([...affected(ball, tokens, effectReach(l, 4, 4))]).toEqual([1])
  })

  it('Ursprung genau auf einer Wand: diese Wand zählt nicht', async () => {
    const { effectReach } = await import('./vision')
    const l = addRoom(emptyLayout(10, 10, 'stone_floor'), { col: 2, row: 2 }, { col: 5, row: 5 }, null)
    // Ursprung auf der oberen Wand (y = 2): beide Seiten erreichbar
    const reach = effectReach(l, 4, 2)
    expect(reach(4, 1)).toBe(true)
    expect(reach(4, 2)).toBe(true)
  })
})

describe('Licht und Dunkelsicht', () => {
  it('helles Umgebungslicht: alles hell, keine Einschränkung', () => {
    const l = emptyLayout(8, 6, 'grass')
    expect([...lightLevels(l, lightSources(l))].every((x) => x === 2)).toBe(true)
  })

  it('Dunkel: Lagerfeuer erhellt 6 m hell und 6 m dämmrig, Wände werfen Schatten', () => {
    let l = { ...emptyLayout(20, 5, 'stone_floor') }
    l = { ...l, data: { ...l.data, ambient: 'dark' as const } }
    l = addObject(l, 'campfire', { col: 2, row: 2 }).layout
    const lv = lightLevels(l, lightSources(l))
    expect(lv[idx(20, 6, 2)]).toBe(2) // 4 Felder Abstand = 6 m
    expect(lv[idx(20, 7, 2)]).toBe(1)
    expect(lv[idx(20, 10, 2)]).toBe(1) // 8 Felder = 12 m
    expect(lv[idx(20, 11, 2)]).toBe(0)
    // Raum daneben: hinter der Wand bleibt es dunkel
    const walled = addRoom(l, { col: 5, row: 0 }, { col: 9, row: 4 }, null)
    expect(lightLevels(walled, lightSources(walled))[idx(20, 6, 2)]).toBe(0)
  })

  it('getragenes Licht und Dunkelsicht bestimmen, was SC im Dunkeln sehen', () => {
    let l = emptyLayout(30, 3, 'stone_floor')
    l = { ...l, data: { ...l.data, ambient: 'dark' as const } }
    const light = lightLevels(l, lightSources(l, [{ col: 0, row: 1, size: 1, bright: 4 }]))
    // Mensch mit Fackel: sieht bis 12 m (8 Felder), dahinter nichts
    const human = visibleCells(l, [{ col: 0, row: 1, size: 1 }], Infinity, light)
    expect(human.has(idx(30, 8, 1))).toBe(true)
    expect(human.has(idx(30, 9, 1))).toBe(false)
    // Zwerg ohne Licht (Dunkelsicht 36 m = 24 Felder)
    const dark = lightLevels(l, lightSources(l))
    const dwarf = visibleCells(l, [{ col: 0, row: 1, size: 1, darkvision: 24 }], Infinity, dark)
    expect(dwarf.has(idx(30, 24, 1))).toBe(true)
    expect(dwarf.has(idx(30, 25, 1))).toBe(false)
  })
})

describe('Layout über einer Bildkarte', () => {
  // Bild 420×200 px, Feld 50 px, Raster 20 px nach rechts versetzt → 8×4 Felder
  const frame = { size: 50, offsetX: 20, offsetY: 0, width: 420, height: 200 }

  it('Felder liegen im Bildraster, nicht über das ganze Bild verteilt', () => {
    expect(cellFrac(8, 4, 0, 0, frame)).toEqual({ x: 20 / 420, y: 0 })
    expect(cellFrac(8, 4, 8, 4, frame)).toEqual({ x: 420 / 420, y: 1 })
    expect(cellFrac(8, 4, 4, 2)).toEqual({ x: 0.5, y: 0.5 })
  })

  it('Aufgedecktes prüft die Feldmitte im Bild', () => {
    const left = [{ x1: 0, y1: 0, x2: 0.2, y2: 1 }] // 0–84 px
    expect(cellRevealed(left, 8, 4, 0, 0, frame)).toBe(true) // Mitte bei 45 px
    expect(cellRevealed(left, 8, 4, 1, 0, frame)).toBe(false) // Mitte bei 95 px
    expect(cellRevealed(left, 8, 4, 1, 0)).toBe(true) // ohne Bildraster: 1,5/8 der Breite
  })
})
