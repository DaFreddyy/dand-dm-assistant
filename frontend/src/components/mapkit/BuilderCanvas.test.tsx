import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Layout } from '@/api/mapkit'
import { emptyLayout, objectAt, terrainAt, wallMap } from '@/lib/mapkit/edit'
import { BuilderCanvas, type BuilderTool } from './BuilderCanvas'

// jsdom kennt keine PointerEvents
beforeAll(() => {
  if (!('PointerEvent' in window)) {
    class PE extends MouseEvent {
      pointerId: number
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init)
        this.pointerId = init.pointerId ?? 1
      }
    }
    // @ts-expect-error Polyfill für Tests
    window.PointerEvent = PE
  }
})
afterEach(cleanup)

const CELL = 70
const COLS = 10
const ROWS = 8
// Ansicht wie in fit(): jsdom-Box 800×600
const scale = Math.min(800 / (COLS * CELL), 600 / (ROWS * CELL)) * 0.94
const ox = (800 - COLS * CELL * scale) / 2
const oy = (600 - ROWS * CELL * scale) / 2
/** Bildschirmpunkt zu Feldkoordinaten (Bruchteile erlaubt: 2.5 = Feldmitte, 3 = Rasterlinie) */
const at = (x: number, y: number) => ({ clientX: ox + x * CELL * scale, clientY: oy + y * CELL * scale })

function setup(tool: BuilderTool, opts: { terrain?: string; objectType?: string; start?: Layout } = {}) {
  const result: { layout: Layout; strokes: number } = { layout: opts.start ?? emptyLayout(COLS, ROWS), strokes: 0 }
  function Harness() {
    const [layout, setLayout] = useState<Layout>(result.layout)
    const [selection, setSelection] = useState<Set<string>>(new Set())
    return (
      <BuilderCanvas
        layout={layout}
        cell={CELL}
        tool={tool}
        brushSize={1}
        terrain={opts.terrain ?? 'stone_floor'}
        wallKind="door"
        objectType={opts.objectType ?? 'barrel'}
        objectRot={0}
        selection={selection}
        onSelect={setSelection}
        apply={(fn) =>
          setLayout((l) => {
            result.layout = fn(l)
            return result.layout
          })
        }
        beginStroke={() => result.strokes++}
        endStroke={() => {}}
      />
    )
  }
  render(<Harness />)
  return { svg: screen.getByTestId('builder-canvas'), result }
}

describe('BuilderCanvas', () => {
  it('Raum-Werkzeug: Rechteck ziehen legt Boden und Wände an', () => {
    const { svg, result } = setup('room')
    fireEvent.pointerDown(svg, { ...at(1.5, 1.5), button: 0, pointerId: 1 })
    fireEvent.pointerMove(svg, { ...at(4.5, 3.5), pointerId: 1 })
    expect(screen.getByText(/4 × 3 Felder · 6 × 4,5 m/)).toBeTruthy()
    fireEvent.pointerUp(svg, { ...at(4.5, 3.5), pointerId: 1 })
    expect(terrainAt(result.layout, { col: 4, row: 3 })).toBe('stone_floor')
    expect(terrainAt(result.layout, { col: 5, row: 3 })).toBeNull()
    expect(wallMap(result.layout.data.walls ?? []).size).toBe(14) // Umfang 4×3
  })

  it('Pinsel malt beim Ziehen als ein Strich', () => {
    const { svg, result } = setup('brush', { terrain: 'grass' })
    fireEvent.pointerDown(svg, { ...at(0.5, 0.5), button: 0, pointerId: 2 })
    fireEvent.pointerMove(svg, { ...at(1.5, 0.5), pointerId: 2 })
    fireEvent.pointerMove(svg, { ...at(2.5, 0.5), pointerId: 2 })
    fireEvent.pointerUp(svg, { ...at(2.5, 0.5), pointerId: 2 })
    expect([0, 1, 2].map((col) => terrainAt(result.layout, { col, row: 0 }))).toEqual(['grass', 'grass', 'grass'])
    expect(result.strokes).toBe(1)
  })

  it('Wand-Werkzeug rastet auf Rasterpunkte und gerade Linien ein', () => {
    const { svg, result } = setup('wall')
    fireEvent.pointerDown(svg, { ...at(1.1, 2.1), button: 0, pointerId: 3 })
    fireEvent.pointerMove(svg, { ...at(5.2, 2.4), pointerId: 3 })
    fireEvent.pointerUp(svg, { ...at(5.2, 2.4), pointerId: 3 })
    expect(result.layout.data.walls).toEqual([expect.objectContaining({ x1: 1, y1: 2, x2: 5, y2: 2, kind: 'wall' })])
  })

  it('Tür-Werkzeug setzt eine Tür auf die Kante unter dem Zeiger', () => {
    const { svg, result } = setup('door')
    fireEvent.pointerDown(svg, { ...at(3.5, 4.05), button: 0, pointerId: 4 })
    expect(wallMap(result.layout.data.walls ?? []).get('3,4,4,4')).toBe('door')
  })

  it('Gegenstand wird mittig unter dem Zeiger platziert und ausgewählt', () => {
    const { svg, result } = setup('object', { objectType: 'table_long' })
    fireEvent.pointerDown(svg, { ...at(5, 2.5), button: 0, pointerId: 5 })
    const obj = objectAt(result.layout, { col: 4, row: 2 })
    expect(obj).toMatchObject({ type: 'table_long', col: 4, row: 2, w: 2, h: 1 })
    expect(screen.getByTestId(`object-${obj!.id}`)).toBeTruthy()
  })

  it('Auswahl: Gegenstand ziehen verschiebt ihn', () => {
    let start = emptyLayout(COLS, ROWS)
    start = { ...start, data: { ...start.data, objects: [{ id: 'b1', type: 'barrel', col: 1, row: 1, w: 1, h: 1, rot: 0 }] } }
    const { svg, result } = setup('select', { start })
    fireEvent.pointerDown(svg, { ...at(1.5, 1.5), button: 0, pointerId: 6 })
    fireEvent.pointerMove(svg, { ...at(3.5, 4.5), pointerId: 6 })
    fireEvent.pointerUp(svg, { ...at(3.5, 4.5), pointerId: 6 })
    expect(result.layout.data.objects?.[0]).toMatchObject({ col: 3, row: 4 })
  })

  it('Radierer entfernt Gegenstand, dann Untergrund', () => {
    let start = emptyLayout(COLS, ROWS, 'grass')
    start = { ...start, data: { ...start.data, objects: [{ id: 'b1', type: 'barrel', col: 2, row: 2, w: 1, h: 1, rot: 0 }] } }
    const { svg, result } = setup('erase', { start })
    fireEvent.pointerDown(svg, { ...at(2.5, 2.5), button: 0, pointerId: 7 })
    fireEvent.pointerUp(svg, { ...at(2.5, 2.5), pointerId: 7 })
    expect(result.layout.data.objects).toHaveLength(0)
    expect(terrainAt(result.layout, { col: 2, row: 2 })).toBe('grass')
    fireEvent.pointerDown(svg, { ...at(2.5, 2.5), button: 0, pointerId: 8 })
    fireEvent.pointerUp(svg, { ...at(2.5, 2.5), pointerId: 8 })
    expect(terrainAt(result.layout, { col: 2, row: 2 })).toBeNull()
  })
})
