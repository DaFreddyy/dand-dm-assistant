import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NPC } from '@/api/entities'
import { useDice } from '@/stores/dice'
import { DicePanel } from './DicePanel'
import { StatBlock } from './StatBlock'

/** crypto.getRandomValues liefert der Reihe nach Würfelwerte (Augenzahl − 1). */
function nextRolls(...faces: number[]) {
  let i = 0
  return vi.spyOn(crypto, 'getRandomValues').mockImplementation((arr) => {
    ;(arr as Uint32Array)[0] = faces[i++ % faces.length] - 1
    return arr
  })
}

beforeEach(() => {
  localStorage.clear()
  useDice.setState({ open: true, mode: 'normal', history: [], targets: [], applyDamage: null })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('DicePanel', () => {
  it('würfelt Ausdrücke und merkt sich den Verlauf', () => {
    nextRolls(4, 2)
    render(<DicePanel />)
    fireEvent.change(screen.getByLabelText('Würfelausdruck'), { target: { value: '2w6 + 3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Würfeln' }))
    expect(screen.getByTestId('roll-total').textContent).toBe('9')
    expect(screen.getByLabelText('Verlauf').textContent).toContain('2W6+3: [4, 2] + 3')
    expect(JSON.parse(localStorage.getItem('dm-dice-history')!)[0].total).toBe(9)
  })

  it('meldet unverständliche Ausdrücke', () => {
    render(<DicePanel />)
    fireEvent.change(screen.getByLabelText('Würfelausdruck'), { target: { value: 'Feuerball' } })
    fireEvent.click(screen.getByRole('button', { name: 'Würfeln' }))
    expect(screen.getByText(/Unverständlich/)).toBeTruthy()
  })

  it('Vorteil nimmt den höheren W20, Schnellknöpfe würfeln einzeln', () => {
    nextRolls(3, 17)
    render(<DicePanel />)
    fireEvent.click(screen.getByRole('radio', { name: 'Vorteil' }))
    fireEvent.click(screen.getByRole('button', { name: 'W20' }))
    expect(screen.getByTestId('roll-total').textContent).toBe('17')
    expect(screen.getByLabelText('Verlauf').textContent).toContain('[(3), 17]')
  })

  it('wendet Schaden auf eine Figur der Kampfkarte an', () => {
    const apply = vi.fn()
    useDice.setState({ targets: [{ id: 7, name: 'Goblin 1' }], applyDamage: apply })
    nextRolls(5)
    useDice.getState().roll('1W8+2', 'Schwert – Schaden', { damage: true })
    render(<DicePanel />)
    fireEvent.change(screen.getByLabelText('Schaden anwenden auf'), { target: { value: '7' } })
    expect(apply).toHaveBeenCalledWith(7, 7)
    expect(screen.getByText('7 Schaden auf Goblin 1')).toBeTruthy()
  })

  it('öffnet und schließt mit Alt+W', () => {
    useDice.setState({ open: false })
    render(<DicePanel />)
    expect(screen.queryByLabelText('Würfeln')).toBeNull()
    fireEvent.keyDown(window, { key: 'w', altKey: true })
    expect(screen.getByLabelText('Würfeln')).toBeTruthy()
  })
})

describe('Würfeln aus dem Stat-Block', () => {
  const npc = {
    name: 'Goblin',
    actions: [{ kind: 'attack', name: 'Krummsäbel', to_hit: 4, damage: '5 (1W6 + 2) Hiebschaden', save_dc: null, save_ability: null, description: null }],
  } as unknown as NPC

  it('Angriffsbonus würfelt Angriff und Schaden', () => {
    nextRolls(11, 3)
    useDice.setState({ open: false })
    render(<StatBlock npc={npc} />)
    fireEvent.click(screen.getByRole('button', { name: '+4' }))
    const [damage, hit] = useDice.getState().history
    expect(hit).toMatchObject({ label: 'Goblin · Krummsäbel – Angriff', total: 15, crit: false })
    expect(damage).toMatchObject({ label: 'Goblin · Krummsäbel – Schaden', total: 5, damage: true })
    expect(useDice.getState().open).toBe(true)
  })

  it('kritischer Treffer verdoppelt die Schadenswürfel', () => {
    nextRolls(20, 6, 1)
    render(<StatBlock npc={npc} />)
    fireEvent.click(screen.getByRole('button', { name: '+4' }))
    const [damage] = useDice.getState().history
    expect(damage).toMatchObject({ label: 'Goblin · Krummsäbel – Schaden (kritisch)', expr: '2W6+2', total: 9 })
  })

  it('natürliche 1 würfelt keinen Schaden', () => {
    nextRolls(1)
    render(<StatBlock npc={npc} />)
    fireEvent.click(screen.getByRole('button', { name: '+4' }))
    expect(useDice.getState().history).toHaveLength(1)
    expect(useDice.getState().history[0].fumble).toBe(true)
  })

  it('Schadenstext würfelt nur den Schaden', () => {
    nextRolls(4)
    render(<StatBlock npc={npc} />)
    fireEvent.click(screen.getByRole('button', { name: /Hiebschaden/ }))
    const [damage] = useDice.getState().history
    expect(damage).toMatchObject({ expr: '1W6+2', total: 6, damage: true })
    expect(useDice.getState().history).toHaveLength(1)
  })
})
