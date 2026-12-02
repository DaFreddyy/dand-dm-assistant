import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat, Combatant } from '@/api/combat'
import { CONCENTRATION } from '@/lib/combatRules'
import { useCombatNotices } from '@/stores/combatNotices'
import { useDice } from '@/stores/dice'
import { InitiativeTracker } from './InitiativeTracker'

const update = vi.fn()
vi.mock('@/api/combat', () => ({
  useCombatActions: () => {
    const m = { mutate: vi.fn(), isPending: false }
    return { next: m, prev: m, roll: m, end: m, add: m, patch: m, remove: m, restore: m, update: { mutate: update, isPending: false } }
  },
}))
vi.mock('@/api/entities', () => ({
  useNpcs: () => ({ data: [] }),
  usePcs: () => ({ data: [] }),
  useUpdateNpc: () => ({ isPending: false, mutate: vi.fn() }),
}))

function c(id: number, over: Partial<Combatant>): Combatant {
  return {
    id, kind: 'npc', pc_id: null, npc_id: null, name: `Figur ${id}`, initiative: 10, initiative_bonus: 0,
    hp_current: 20, hp_max: 20, hp_temp: 0, ac: 12, conditions: [], hidden: false, note: null, portrait_media_id: null,
    col: null, row: null, size: 'medium', speed: null, death_successes: 0, death_failures: 0, legendary_max: null,
    legendary_used: 0, reaction_used: false, player_name: `Figur ${id}`, name_visible_to_players: true, ...over,
  }
}

function renderTracker(combatants: Combatant[]) {
  const combat = { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: null, status: 'active', round: 1, current_id: null, shown_to_players: false, combatants, areas: [] } as Combat
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <InitiativeTracker combat={combat} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

const row = (name: string) => screen.getByLabelText(`Initiative ${name}`).closest('li') as HTMLElement

function damage(name: string, n: number) {
  fireEvent.change(screen.getByLabelText(`TP-Änderung ${name}`), { target: { value: String(n) } })
  fireEvent.click(screen.getByRole('button', { name: `Schaden ${name}` }))
}

beforeEach(() => {
  update.mockClear()
  useCombatNotices.setState({ notices: [] })
  useDice.setState({ history: [] })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Kampfregeln im Tracker', () => {
  it('Konzentration: Schaden zeigt den SG, „verloren“ entfernt den Zustand', () => {
    renderTracker([c(1, { name: 'Magierin', conditions: [CONCENTRATION] })])
    damage('Magierin', 25)
    expect(update).toHaveBeenCalledWith({ id: 1, body: { hp_current: 0, hp_temp: 0 } })
    const notice = screen.getByLabelText('Konzentration')
    expect(notice.textContent).toContain('SG 12 Konstitutions-Rettungswurf')
    fireEvent.click(within(notice).getByRole('button', { name: 'verloren' }))
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { conditions: [] } })
    expect(screen.queryByLabelText('Konzentration')).toBeNull()
  })

  it('kein Hinweis ohne Konzentration', () => {
    renderTracker([c(1, { name: 'Ork' })])
    damage('Ork', 25)
    expect(screen.queryByLabelText('Konzentration')).toBeNull()
  })

  it('Todesrettung: SC auf 0 TP, Schaden zählt als Fehlschlag, W20 wird ausgewertet', () => {
    renderTracker([c(1, { name: 'Thalia', kind: 'pc', hp_current: 0, death_failures: 1 })])
    const saves = screen.getByLabelText('Todesrettungswürfe Thalia')
    expect(within(saves).getAllByRole('button', { pressed: true })).toHaveLength(1)
    damage('Thalia', 4)
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { hp_current: 0, hp_temp: 0, death_failures: 2 } })
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => {
      ;(a as Uint32Array)[0] = 19 // natürliche 20
      return a
    })
    fireEvent.click(within(saves).getByRole('button', { name: /W20/ }))
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { hp_current: 1, death_successes: 0, death_failures: 0 } })
    expect(useDice.getState().history[0].label).toBe('Thalia – Todesrettungswurf')
  })

  it('zeigt „stabil“ bzw. „tot“ statt des Wurfknopfs', () => {
    renderTracker([
      c(1, { name: 'Thalia', kind: 'pc', hp_current: 0, death_successes: 3 }),
      c(2, { name: 'Brom', kind: 'pc', hp_current: 0, death_failures: 3 }),
    ])
    expect(within(row('Thalia')).getByText('stabil')).toBeTruthy()
    expect(within(row('Brom')).getByText('tot')).toBeTruthy()
  })

  it('legendäre Aktionen und Reaktion abhaken', () => {
    renderTracker([c(1, { name: 'Drache', legendary_max: 3, legendary_used: 1 })])
    expect(within(row('Drache')).getByText('2 von 3 übrig')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Legendäre Aktion 2' }))
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { legendary_used: 2 } })
    fireEvent.click(screen.getByRole('button', { name: 'Reaktion von Drache verfügbar' }))
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { reaction_used: true } })
  })
})
