import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Combat, Combatant } from '@/api/combat'
import type { Layout } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { gridOf } from '@/lib/battle'
import { addObject, addWall, emptyLayout, paintCells, rectCells, setDoor, unitKey, wallMap } from '@/lib/mapkit/edit'
import { BattleMap } from './BattleMap'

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

// Gebaute Karte 10×8 Felder, 50 px je Feld
const map = { id: 3, campaign_id: 1, name: 'Gebaut', kind: 'battlemap', media_id: null, has_layout: true, width: 500, height: 400, grid_size_px: 50, grid_offset_x: 0, grid_offset_y: 0, show_grid: true, fog_enabled: false, pins: [], reveals: [] } as unknown as GameMap
const grid = gridOf(map)!
const scale = Math.min(800 / 500, 600 / 400) * 0.98
const ox = (800 - 500 * scale) / 2
const oy = (600 - 400 * scale) / 2
/** Feldmitte (col, row) bzw. beliebiger Punkt in Feldeinheiten */
const at = (col: number, row: number) => ({ clientX: ox + (col * 50 + 25) * scale, clientY: oy + (row * 50 + 25) * scale })
const point = (x: number, y: number) => ({ clientX: ox + x * 50 * scale, clientY: oy + y * 50 * scale })

function combatant(id: number, over: Partial<Combatant>): Combatant {
  return {
    id, kind: 'npc', pc_id: null, npc_id: null, name: `Figur ${id}`, initiative: null, initiative_bonus: 0, hp_current: 7, hp_max: 7, hp_temp: 0, ac: 12, conditions: [], hidden: false, note: null, portrait_media_id: null, col: null, row: null, size: 'medium', speed: '9 m',
    death_successes: 0, death_failures: 0, legendary_max: null, legendary_used: 0, reaction_used: false, player_name: `Figur ${id}`, name_visible_to_players: true,
    ...over,
  }
}

function setup(layout: Layout, combatants: Combatant[], selectedId: number | null = null) {
  const combat = { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: 3, status: 'active', round: 1, current_id: null, shown_to_players: false, combatants, areas: [] } as unknown as Combat
  const onMove = vi.fn()
  const onSelect = vi.fn()
  const onLayoutChange = vi.fn()
  render(<BattleMap combat={combat} map={map} grid={grid} layout={layout} selectedId={selectedId} onSelect={onSelect} onMove={onMove} onLayoutChange={onLayoutChange} />)
  return { onMove, onLayoutChange, svg: screen.getByRole('application', { name: 'Kampfkarte' }) }
}

describe('BattleMap mit gebauter Karte', () => {
  it('zeigt den Weg und rechnet schwieriges Gelände ein', () => {
    // Spalten 2–3 komplett Schlamm → muss durchquert werden
    const layout = paintCells(emptyLayout(10, 8, 'grass'), rectCells({ col: 2, row: 0 }, { col: 3, row: 7 }), 'mud')
    const { svg } = setup(layout, [combatant(1, { col: 0, row: 2 })])
    fireEvent.pointerDown(screen.getByTestId('token-1'), { ...at(0, 2), button: 0, pointerId: 1 })
    fireEvent.pointerMove(svg, { ...at(5, 2), pointerId: 1 })
    // 5 Felder, 2 davon schwierig → 7 Felder = 10,5 m > 9 m
    expect(screen.getByTestId('battle-hud').textContent).toBe('10,5 / 9 m · schwieriges Gelände')
    expect(screen.getByTestId('move-path')).toBeTruthy()
  })

  it('warnt bei Wand und nicht betretbarem Feld – Ablegen bleibt erlaubt', () => {
    let layout = addWall(emptyLayout(10, 8, 'grass'), { x: 4, y: 0 }, { x: 4, y: 8 })
    layout = addObject(layout, 'pillar', { col: 1, row: 5 }).layout
    const { svg, onMove } = setup(layout, [combatant(1, { col: 1, row: 2 })])
    fireEvent.pointerDown(screen.getByTestId('token-1'), { ...at(1, 2), button: 0, pointerId: 2 })
    fireEvent.pointerMove(svg, { ...at(6, 2), pointerId: 2 })
    expect(screen.getByTestId('battle-hud').textContent).toMatch(/^kein Weg \(Wand\)/)
    fireEvent.pointerMove(svg, { ...at(1, 5), pointerId: 2 })
    expect(screen.getByTestId('battle-hud').textContent).toBe('nicht betretbar')
    fireEvent.pointerUp(svg, { ...at(1, 5), pointerId: 2 })
    expect(onMove).toHaveBeenCalledWith(1, { col: 1, row: 5 })
  })

  it('öffnet eine Tür per Klick und nimmt es mit Strg+Z zurück', () => {
    let layout = addWall(emptyLayout(10, 8, 'stone_floor'), { x: 0, y: 4 }, { x: 10, y: 4 })
    layout = setDoor(layout, unitKey({ x1: 3, y1: 4, x2: 4, y2: 4 }), 'door')
    const { svg, onLayoutChange } = setup(layout, [])
    fireEvent.pointerMove(svg, { ...point(3.5, 4.05), pointerId: 3 })
    fireEvent.pointerDown(svg, { ...point(3.5, 4.05), button: 0, pointerId: 3 })
    expect(onLayoutChange).toHaveBeenCalledTimes(1)
    const [next, message] = onLayoutChange.mock.calls[0]
    expect(wallMap(next.data.walls).get('3,4,4,4')).toBe('door_open')
    expect(message).toBe('Tür geöffnet')
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(onLayoutChange).toHaveBeenLastCalledWith(layout, 'Kartenänderung zurückgenommen')
  })

  it('zeigt Deckung des Ziels unter dem Mauszeiger', () => {
    const layout = addObject(emptyLayout(10, 8, 'grass'), 'barrel', { col: 3, row: 2 }).layout
    const { svg } = setup(layout, [combatant(1, { col: 0, row: 2 }), combatant(2, { col: 6, row: 2 })], 1)
    fireEvent.pointerMove(svg, { ...at(6, 2), pointerId: 4 })
    expect(screen.getByTestId('battle-hud').textContent).toBe('9 m · halbe Deckung (+2 RK und GE-Rettung) (Fass)')
  })

  it('Gelände-Werkzeug (G) setzt ein Hindernis', () => {
    const layout = emptyLayout(10, 8, 'grass')
    const { svg, onLayoutChange } = setup(layout, [])
    fireEvent.keyDown(window, { key: 'g' })
    expect(screen.getByLabelText('Gelände ändern')).toBeTruthy()
    fireEvent.pointerDown(svg, { ...point(4.5, 3.5), button: 0, pointerId: 5 })
    const [next, message] = onLayoutChange.mock.calls[0]
    expect(next.data.objects).toEqual([expect.objectContaining({ type: 'rock_small', col: 4, row: 3 })])
    expect(message).toBe('Fels gesetzt')
  })
})

describe('Platzieren auf gebauter Karte', () => {
  it('„Alle platzieren“ meidet nicht betretbare Felder', () => {
    // alles Fels außer einer Insel unten rechts
    let layout = emptyLayout(10, 8, 'rock_wall')
    layout = paintCells(layout, rectCells({ col: 7, row: 5 }, { col: 9, row: 7 }), 'cave_floor')
    const { onMove } = setup(layout, [combatant(1, {}), combatant(2, {})])
    fireEvent.click(screen.getByRole('button', { name: 'Alle platzieren' }))
    for (const [, cell] of onMove.mock.calls) expect(cell.col >= 7 && cell.row >= 5, JSON.stringify(cell)).toBe(true)
  })
})
