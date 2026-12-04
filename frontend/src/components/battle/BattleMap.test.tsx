import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Combat, Combatant } from '@/api/combat'
import type { GameMap } from '@/api/world'
import { gridOf } from '@/lib/battle'
import type { Layout } from '@/api/mapkit'
import { addRoom, emptyLayout } from '@/lib/mapkit/edit'
import { useActionDraft } from '@/stores/actionDraft'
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
afterEach(() => {
  cleanup()
  useActionDraft.setState({ draft: null })
})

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
    death_successes: 0,
      death_failures: 0,
      legendary_max: null,
      legendary_used: 0,
      reaction_used: false,
    player_name: `Figur ${id}`,
    name_visible_to_players: true,
    ...over,
  }
}

function setup(combatants: Combatant[], selectedId: number | null = null, extra: { areas?: Combat['areas']; fog?: boolean; layout?: Layout } = {}) {
  const combat = { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: 3, status: 'active', round: 1, current_id: null, shown_to_players: false, combatants, areas: extra.areas ?? [] } as Combat
  const theMap = { ...map, fog_enabled: extra.fog ?? false } as GameMap
  const onMove = vi.fn()
  const onSelect = vi.fn()
  const onAreaCreate = vi.fn()
  const onAreaDelete = vi.fn()
  const onReveal = vi.fn()
  const props = { map: theMap, grid, onSelect, onMove, onAreaCreate, onAreaDelete, onReveal, layout: extra.layout }
  const view = render(<BattleMap combat={combat} selectedId={selectedId} {...props} />)
  const rerender = (next: Combatant[], sel: number | null) => view.rerender(<BattleMap combat={{ ...combat, combatants: next }} selectedId={sel} {...props} />)
  return { onMove, onSelect, onAreaCreate, onAreaDelete, onReveal, rerender, svg: screen.getByRole('application', { name: 'Kampfkarte' }) }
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

  it('platziert einen Kegel: Klick = Ursprung, Ziehen = Richtung, zeigt Betroffene', () => {
    const { svg, onAreaCreate } = setup([combatant(1, { col: 4, row: 2 }), combatant(2, { col: 2, row: 5 })])
    act(() => {
      fireEvent.keyDown(window, { key: 'b' })
    })
    expect(screen.getByLabelText('Wirkungsbereich')).toBeTruthy()
    fireEvent.pointerDown(svg, { ...at(2, 2), button: 0, pointerId: 5 }) // Feldmitte 2,5/2,5
    fireEvent.pointerMove(svg, { ...at(6, 2), pointerId: 5 }) // nach rechts → 0°
    expect(screen.getByTestId('area-preview')).toBeTruthy()
    expect(screen.getByTestId('hit-1')).toBeTruthy() // Figur 1 bei 4,5/2,5 im Kegel
    expect(screen.queryByTestId('hit-2')).toBeNull()
    expect(screen.getByTestId('battle-hud').textContent).toBe('Kegel 4,5 m · 1 betroffen')
    fireEvent.pointerUp(svg, { ...at(6, 2), pointerId: 5 })
    expect(onAreaCreate).toHaveBeenCalledWith(
      expect.objectContaining({ shape: 'cone', origin_x: 2.5, origin_y: 2.5, direction: 0, size_m: 4.5, hidden: false, label: null }),
    )
    expect(screen.queryByLabelText('Wirkungsbereich')).toBeNull() // Werkzeug wieder aus
  })

  it('wählt Form, Größe und Name des Bereichs', () => {
    const { svg, onAreaCreate } = setup([])
    fireEvent.click(screen.getByRole('button', { name: /Bereich/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Kugel' }))
    fireEvent.change(screen.getByLabelText('Radius in Metern'), { target: { value: '9' } })
    fireEvent.change(screen.getByLabelText('Name des Bereichs'), { target: { value: 'Feuerball' } })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.pointerDown(svg, { ...at(5, 5), button: 0, pointerId: 6 })
    fireEvent.pointerUp(svg, { ...at(5, 5), pointerId: 6 })
    expect(onAreaCreate).toHaveBeenCalledWith(expect.objectContaining({ shape: 'sphere', size_m: 9, label: 'Feuerball', hidden: true }))
  })

  it('wählt einen Bereich per Klick und löscht ihn mit Entf', () => {
    const area = { id: 4, shape: 'sphere', origin_x: 3, origin_y: 3, direction: 0, size_m: 3, width_m: 1.5, color: null, label: 'Feuerball', hidden: false } as const
    const { onAreaDelete } = setup([combatant(1, { col: 2, row: 2 }), combatant(2, { col: 8, row: 8 })], null, { areas: [area] })
    fireEvent.pointerDown(screen.getByTestId('area'), { button: 0, pointerId: 1 })
    expect(screen.getByTestId('hit-1')).toBeTruthy()
    expect(screen.getByTestId('battle-hud').textContent).toBe('Feuerball · Kugel 3 m · 1 betroffen')
    fireEvent.keyDown(window, { key: 'Delete' })
    expect(onAreaDelete).toHaveBeenCalledWith(area)
  })

  it('deckt Nebel per Rechteck über Felder auf', () => {
    const { svg, onReveal } = setup([], null, { fog: true })
    expect(screen.getByTestId('fog-shade')).toBeTruthy()
    act(() => {
      fireEvent.keyDown(window, { key: 'n' })
    })
    fireEvent.pointerDown(svg, { ...at(3, 1), button: 0, pointerId: 8 })
    fireEvent.pointerMove(svg, { ...at(1, 2), pointerId: 8 })
    fireEvent.pointerUp(svg, { ...at(1, 2), pointerId: 8 })
    // Felder 1–3 × 1–2 → x 50…200 von 1000, y 50…150 von 500
    expect(onReveal).toHaveBeenCalledWith({ x1: 0.05, y1: 0.1, x2: 0.2, y2: 0.3 })
  })

  it('zeigt „Aufdecken“ nur bei aktivem Nebel', () => {
    setup([])
    expect(screen.queryByRole('button', { name: /Aufdecken/ })).toBeNull()
  })

  it('laufende Aktion: Klick auf eine Figur schaltet sie als Ziel, Ziehen bewegt weiter', () => {
    const { svg, onMove } = setup([combatant(1, { col: 1, row: 1 }), combatant(2, { col: 4, row: 1 })])
    act(() => useActionDraft.setState({ draft: { combatId: 1, actorId: 1, actionId: 'n:0', targetIds: [], area: null } }))
    expect(screen.getByTestId('action-banner').textContent).toContain('0 gewählt')
    expect(screen.getByTestId('acting-1')).toBeTruthy()
    fireEvent.pointerDown(screen.getByTestId('token-2'), { ...at(4, 1), button: 0, pointerId: 3 })
    fireEvent.pointerUp(svg, { ...at(4, 1), pointerId: 3 })
    expect(useActionDraft.getState().draft?.targetIds).toEqual([2])
    expect(screen.getByTestId('target-2')).toBeTruthy()
    // nochmal klicken = abwählen
    fireEvent.pointerDown(screen.getByTestId('token-2'), { ...at(4, 1), button: 0, pointerId: 4 })
    fireEvent.pointerUp(svg, { ...at(4, 1), pointerId: 4 })
    expect(useActionDraft.getState().draft?.targetIds).toEqual([])
    // Ziehen bewegt und wählt nicht
    fireEvent.pointerDown(screen.getByTestId('token-2'), { ...at(4, 1), button: 0, pointerId: 5 })
    fireEvent.pointerMove(svg, { ...at(6, 1), pointerId: 5 })
    fireEvent.pointerUp(svg, { ...at(6, 1), pointerId: 5 })
    expect(onMove).toHaveBeenCalledWith(2, { col: 6, row: 1 })
    expect(useActionDraft.getState().draft?.targetIds).toEqual([])
  })

  it('Bereich der Aktion platzieren wählt die Betroffenen als Ziele vor', () => {
    const { svg, onAreaCreate } = setup([combatant(1, { col: 0, row: 0 }), combatant(2, { col: 6, row: 4 }), combatant(3, { col: 7, row: 5 }), combatant(4, { col: 15, row: 8 })])
    act(() => useActionDraft.setState({ draft: { combatId: 1, actorId: 1, actionId: 's:fb', targetIds: [], area: { shape: 'sphere', size_m: 3, label: 'Feuerball', color: '#f97316' } } }))
    fireEvent.click(screen.getByRole('button', { name: /Bereich platzieren \(Kugel 3 m\)/ }))
    fireEvent.pointerDown(svg, { ...at(7, 5), button: 0, pointerId: 9 })
    fireEvent.pointerUp(svg, { ...at(7, 5), pointerId: 9 })
    expect(onAreaCreate).toHaveBeenCalledWith(expect.objectContaining({ shape: 'sphere', size_m: 3, label: 'Feuerball', color: '#f97316' }))
    expect(useActionDraft.getState().draft?.targetIds.sort()).toEqual([2, 3])
  })

  it('Stockwerke: Figuren anderer Ebenen fehlen auf der Karte und stehen in einer Leiste', () => {
    const { svg } = setup([combatant(1, { name: 'Wirt', col: 1, row: 1 }), combatant(2, { name: 'Dieb', col: 2, row: 1, level: 1 })])
    expect(screen.queryByTestId('token-2')).toBeNull()
    expect(screen.getByTestId('token-1')).toBeTruthy()
    void svg
    const strip = screen.getByLabelText('Auf anderen Stockwerken')
    expect(strip).toHaveTextContent('Dieb OG 1')
  })

  it('Flächenzauber gewählt: Bereich folgt sofort der Maus, Reichweite sichtbar, Klick setzt Ziele', () => {
    const { svg, onAreaCreate } = setup([combatant(1, { col: 0, row: 0 }), combatant(2, { col: 6, row: 4 }), combatant(3, { col: 15, row: 8 })])
    act(() => useActionDraft.setState({ draft: { combatId: 1, actorId: 1, actionId: 's:fb', targetIds: [], area: { shape: 'sphere', size_m: 3, label: 'Feuerball', color: '#f97316', range_m: 9 } } }))
    // ohne Knopf: Vorschau unter der Maus, Betroffene werden angezeigt
    fireEvent.pointerMove(svg, { ...at(6, 4), pointerId: 1 })
    expect(screen.getByText(/1 betroffen/)).toBeInTheDocument()
    expect(screen.getByTestId('range-ring')).toBeInTheDocument()
    // zu weit weg: Warnung
    fireEvent.pointerMove(svg, { ...at(15, 8), pointerId: 1 })
    expect(screen.getByText(/außer Reichweite \(9 m\)/)).toBeInTheDocument()
    fireEvent.pointerMove(svg, { ...at(6, 4), pointerId: 1 })
    fireEvent.pointerDown(svg, { ...at(6, 4), button: 0, pointerId: 2 })
    fireEvent.pointerUp(svg, { ...at(6, 4), pointerId: 2 })
    expect(onAreaCreate).toHaveBeenCalledTimes(1)
    expect(useActionDraft.getState().draft?.targetIds).toEqual([2])
  })

  it('Kegel mit Reichweite „Selbst“: geht vom Handelnden aus, ein Klick gibt die Richtung', () => {
    const { svg, onAreaCreate } = setup([combatant(1, { col: 2, row: 2 }), combatant(2, { col: 4, row: 2 }), combatant(3, { col: 0, row: 2 })])
    act(() => useActionDraft.setState({ draft: { combatId: 1, actorId: 1, actionId: 's:bh', targetIds: [], area: { shape: 'cone', size_m: 4.5, label: 'Brennende Hände', color: null, self: true } } }))
    fireEvent.pointerDown(svg, { ...at(6, 2), button: 0, pointerId: 3 })
    const call = onAreaCreate.mock.calls[0][0]
    expect(call).toMatchObject({ shape: 'cone', direction: 0, origin_x: 3, origin_y: 2.5 })
    expect(useActionDraft.getState().draft?.targetIds).toEqual([2])
  })

  it('gebaute Karte: Bereich der Aktion endet an Wänden (Zeichnung und Ziele)', () => {
    const layout = addRoom(emptyLayout(20, 10, 'stone_floor'), { col: 4, row: 2 }, { col: 9, row: 7 }, null)
    const { svg } = setup([combatant(1, { col: 0, row: 0 }), combatant(2, { col: 6, row: 4 }), combatant(3, { col: 11, row: 4 })], null, { layout })
    act(() => useActionDraft.setState({ draft: { combatId: 1, actorId: 1, actionId: 's:fb', targetIds: [], area: { shape: 'sphere', size_m: 9, label: 'Feuerball', color: '#f97316' } } }))
    fireEvent.click(screen.getByRole('button', { name: /Bereich platzieren/ }))
    fireEvent.pointerDown(svg, { ...at(7, 4), button: 0, pointerId: 9 })
    fireEvent.pointerUp(svg, { ...at(7, 4), pointerId: 9 })
    // Figur 3 steht im Radius, aber hinter der Raumwand
    expect(useActionDraft.getState().draft?.targetIds).toEqual([2])
  })
})
