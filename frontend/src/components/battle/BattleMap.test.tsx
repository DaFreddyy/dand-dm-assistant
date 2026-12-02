import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Combat, Combatant } from '@/api/combat'
import type { GameMap } from '@/api/world'
import { gridOf } from '@/lib/battle'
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

const map = {
  id: 3,
  campaign_id: 1,
  name: 'Höhle',
  kind: 'battlemap',
  media_id: 9,
  width: 1000,
  height: 500,
  grid_size_px: 50,
  grid_offset_x: 0,
  grid_offset_y: 0,
  show_grid: true,
  pins: [],
  reveals: [],
} as unknown as GameMap
const grid = gridOf(map)!

// Ansicht wie in fit(): jsdom-Box 800×600
const scale = Math.min(800 / 1000, 600 / 500) * 0.98
const ox = (800 - 1000 * scale) / 2
const oy = (600 - 500 * scale) / 2
const at = (col: number, row: number) => ({ clientX: ox + (col * 50 + 25) * scale, clientY: oy + (row * 50 + 25) * scale })

function combatant(id: number, over: Partial<Combatant>): Combatant {
  return {
    id,
    kind: 'npc',
    pc_id: null,
    npc_id: null,
    name: `Figur ${id}`,
    initiative: null,
    initiative_bonus: 0,
    hp_current: 7,
    hp_max: 7,
    hp_temp: 0,
    ac: 12,
    conditions: [],
    hidden: false,
    note: null,
    portrait_media_id: null,
    col: null,
    row: null,
    size: 'medium',
    speed: '9 m',
    player_name: `Figur ${id}`,
    name_visible_to_players: true,
    ...over,
  }
}

function setup(combatants: Combatant[], selectedId: number | null = null) {
  const combat = { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: 3, status: 'active', round: 1, current_id: null, shown_to_players: false, combatants } as Combat
  const onMove = vi.fn()
  const onSelect = vi.fn()
  const view = render(<BattleMap combat={combat} map={map} grid={grid} selectedId={selectedId} onSelect={onSelect} onMove={onMove} />)
  const rerender = (next: Combatant[], sel: number | null) =>
    view.rerender(<BattleMap combat={{ ...combat, combatants: next }} map={map} grid={grid} selectedId={sel} onSelect={onSelect} onMove={onMove} />)
  return { onMove, onSelect, rerender, svg: screen.getByRole('application', { name: 'Kampfkarte' }) }
}

describe('BattleMap', () => {
  it('zeigt platzierte Figuren auf ihrem Feld und unplatzierte in der Leiste', () => {
    setup([combatant(1, { col: 2, row: 3 }), combatant(2, { name: 'Thalia', kind: 'pc' })])
    const token = screen.getByTestId('token-1')
    expect([token.dataset.col, token.dataset.row]).toEqual(['2', '3'])
    expect(screen.getByTestId('hp-1')).toBeTruthy() // TP-Ring nur für den DM
    expect(screen.getByLabelText('Nicht platziert').textContent).toContain('Thalia')
  })

  it('„Alle platzieren“ legt jede Figur auf ein eigenes freies Feld', () => {
    const { onMove } = setup([combatant(1, {}), combatant(2, {}), combatant(3, { size: 'large' })])
    fireEvent.click(screen.getByRole('button', { name: 'Alle platzieren' }))
    expect(onMove).toHaveBeenCalledTimes(3)
    const cells = onMove.mock.calls.map(([, cell]) => `${cell.col}:${cell.row}`)
    expect(new Set(cells).size).toBe(3)
  })

  it('zieht eine Figur mit Einrasten und zeigt Strecke / Bewegungsrate', () => {
    const { onMove, onSelect, svg } = setup([combatant(1, { col: 1, row: 1 })])
    fireEvent.pointerDown(screen.getByTestId('token-1'), { ...at(1, 1), button: 0, pointerId: 7 })
    expect(onSelect).toHaveBeenCalledWith(1)
    fireEvent.pointerMove(svg, { ...at(4, 2), pointerId: 7 })
    expect(screen.getByTestId('battle-hud').textContent).toBe('4,5 / 9 m') // 3 Felder (Diagonale = 1)
    fireEvent.pointerUp(svg, { ...at(4, 2), pointerId: 7 })
    expect(onMove).toHaveBeenCalledWith(1, { col: 4, row: 2 })
  })

  it('bewegt die Auswahl mit Pfeiltasten und nimmt die Bewegung mit Strg+Z zurück', () => {
    const { onMove, rerender } = setup([combatant(1, { col: 5, row: 5 })], 1)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(onMove).toHaveBeenLastCalledWith(1, { col: 6, row: 5 })
    rerender([combatant(1, { col: 6, row: 5 })], 1)
    fireEvent.keyDown(window, { key: 'ArrowUp', shiftKey: true })
    expect(onMove).toHaveBeenLastCalledWith(1, { col: 6, row: 3 })
    rerender([combatant(1, { col: 6, row: 3 })], 1)
    expect(screen.getByTestId('battle-hud').textContent).toBe('3 / 9 m') // 2 Felder seit Auswahl
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    expect(onMove).toHaveBeenLastCalledWith(1, { col: 6, row: 5 })
  })

  it('bleibt am Kartenrand stehen und ignoriert Pfeile in Eingabefeldern', () => {
    const { onMove } = setup([combatant(1, { col: 0, row: 0 })], 1)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(onMove).not.toHaveBeenCalled()
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    expect(onMove).not.toHaveBeenCalled()
    input.remove()
  })

  it('misst mit dem Lineal (M) von Feld zu Feld – jedes Feld 1,5 m', () => {
    const { svg } = setup([])
    act(() => {
      fireEvent.keyDown(window, { key: 'm' })
    })
    expect(screen.getByText(/Lineal: von Feld zu Feld/)).toBeTruthy()
    fireEvent.pointerDown(svg, { ...at(0, 0), button: 0, pointerId: 3 })
    fireEvent.pointerMove(svg, { ...at(5, 3), pointerId: 3 })
    expect(screen.getByTestId('battle-hud').textContent).toBe('7,5 m')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('battle-hud')).toBeNull()
  })

  it('misst auch mit der rechten Maustaste', () => {
    const { svg } = setup([])
    fireEvent.pointerDown(svg, { ...at(2, 2), button: 2, pointerId: 4 })
    fireEvent.pointerMove(svg, { ...at(2, 6), pointerId: 4 })
    expect(screen.getByTestId('battle-hud').textContent).toBe('6 m')
    fireEvent.pointerUp(svg, { ...at(2, 6), pointerId: 4 })
    expect(screen.queryByTestId('battle-hud')).toBeNull()
  })

  it('zeigt den Abstand der Auswahl zum Mauszeiger (Kante zu Kante)', () => {
    const { svg } = setup([combatant(1, { col: 0, row: 0, size: 'large' })], 1)
    fireEvent.pointerMove(svg, { ...at(5, 1), pointerId: 1 })
    expect(screen.getByTestId('battle-hud').textContent).toBe('6 m') // Oger belegt 0–1 → 4 Felder bis 5
  })
})
