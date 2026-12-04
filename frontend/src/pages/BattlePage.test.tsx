import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat } from '@/api/combat'
import { useApp } from '@/stores/app'
import { useDice } from '@/stores/dice'
import { BattlePage } from './BattlePage'

const state = vi.hoisted(() => ({
  combat: null as Combat | null,
  map: null as object | null,
  patch: [] as unknown[],
  update: [] as unknown[],
  mapPatch: [] as unknown[],
  present: [] as unknown[],
}))

vi.mock('@/api/combat', () => ({
  useCombat: () => ({ data: state.combat, isLoading: false }),
  useCombatActions: () => ({
    patch: { mutate: (b: unknown) => state.patch.push(b) },
    update: { mutate: (b: unknown) => state.update.push(b) },
  }),
}))
vi.mock('@/api/world', () => ({
  useMaps: () => ({
    data: [
      { id: 2, name: 'Region', kind: 'overview' },
      { id: 3, name: 'Höhle', kind: 'battlemap' },
    ],
  }),
  useMap: () => ({ data: state.map, isError: false }),
  useUpdateMap: () => ({ mutate: (b: unknown) => state.mapPatch.push(b) }),
  useMapEditing: () => ({ addReveal: { mutate: vi.fn() }, clearReveals: { mutate: vi.fn() }, revealCells: { mutate: vi.fn() } }),
  usePresent: () => ({ mutate: (b: unknown) => state.present.push(b), isPending: false }),
  usePresentationTarget: () => ({ data: { mode: 'blank', version: 0 } }),
  isPresented: () => false,
}))
vi.mock('@/components/battle/BattleMap', () => ({
  BattleMap: ({ tools }: { tools: React.ReactNode }) => <div data-testid="battle-map">{tools}</div>,
}))
vi.mock('@/api/entities', () => ({
  usePcs: () => ({ data: [] }),
  useNpcs: () => ({ data: [] }),
  useNpc: () => ({ data: { name: 'Goblin', actions: [{ kind: 'attack', name: 'Krummsäbel', to_hit: 4, damage: '1W6+2', save_dc: null, save_ability: null, description: null }] } }),
}))
vi.mock('@/components/InitiativeTracker', () => ({
  InitiativeTracker: ({ onSelect }: { onSelect: (id: number) => void }) => (
    <button onClick={() => onSelect(11)}>Tracker: Goblin wählen</button>
  ),
}))

const combatant = {
  id: 11,
  kind: 'npc',
  pc_id: null,
  npc_id: 5,
  name: 'Goblin',
  initiative: 12,
  initiative_bonus: 2,
  hp_current: 4,
  hp_max: 7,
  hp_temp: 0,
  ac: 15,
  conditions: [],
  hidden: false,
  note: null,
  portrait_media_id: null,
  col: 2,
  row: 2,
  size: 'small',
  speed: '9 m',
  death_successes: 0,
  death_failures: 0,
  legendary_max: null,
  legendary_used: 0,
  reaction_used: false,
  player_name: 'Goblin',
  name_visible_to_players: true,
} as const

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <BattlePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  useApp.setState({ campaignId: 1 })
  Object.assign(state, {
    combat: { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: null, status: 'active', round: 2, current_id: null, shown_to_players: false, combatants: [combatant] },
    map: null,
    patch: [],
    update: [],
    mapPatch: [],
    present: [],
  })
})
afterEach(cleanup)

describe('BattlePage', () => {
  it('meldet die Teilnehmer als Ziele für „Schaden anwenden“', () => {
    renderPage()
    const { targets, applyDamage } = useDice.getState()
    expect(targets).toEqual([{ id: 11, name: 'Goblin' }])
    applyDamage!(11, 3)
    expect(state.update).toEqual([{ id: 11, body: { hp_current: 1, hp_temp: 0 } }])
  })

  it('zeigt die Kampfkarte den Spielern', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Spielern zeigen/ }))
    expect(state.present).toEqual([{ mode: 'battle', campaign_id: 1 }])
  })

  it('schaltet den Nebel und weist auf fehlende Aufdeckung hin', () => {
    state.combat = { ...state.combat!, map_id: 3 }
    state.map = { id: 3, name: 'Höhle', media_id: 1, width: 500, height: 500, grid_size_px: 50, fog_enabled: true, reveals: [] }
    renderPage()
    expect(screen.getByText(/Noch nichts aufgedeckt/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Nebel' }))
    expect(state.mapPatch).toEqual([{ fog_enabled: false }])
  })

  it('verweist ohne laufenden Kampf auf den Spieltisch', () => {
    state.combat = null
    renderPage()
    expect(screen.getByText('Kein laufender Kampf')).toBeTruthy()
  })

  it('wählt eine Karte – Battlemaps zuerst', () => {
    renderPage()
    const select = screen.getByLabelText('Karte') as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.text)).toEqual(['Keine Karte', 'Höhle', 'Region (Übersicht)'])
    fireEvent.change(select, { target: { value: '3' } })
    expect(state.patch).toEqual([{ map_id: 3 }])
  })

  it('weist auf ein fehlendes Raster hin', () => {
    state.combat = { ...state.combat!, map_id: 3 }
    state.map = { id: 3, name: 'Höhle', media_id: 1, width: 500, height: 500, grid_size_px: null }
    renderPage()
    expect(screen.getByRole('link', { name: 'Raster in der Karte einstellen' }).getAttribute('href')).toBe('/karten/3')
  })

  it('zeigt die im Tracker gewählte Figur mit Werten und ändert die Größe', () => {
    renderPage()
    fireEvent.click(screen.getByText('Tracker: Goblin wählen'))
    const panel = screen.getByLabelText('Ausgewählte Figur')
    expect(panel.textContent).toContain('4/7')
    expect(panel.textContent).toContain('9 m')
    fireEvent.change(screen.getByLabelText('Größe'), { target: { value: 'large' } })
    expect(state.update).toEqual([{ id: 11, body: { size: 'large' } }])
    fireEvent.click(screen.getByRole('button', { name: 'Von der Karte nehmen' }))
    expect(state.update[1]).toMatchObject({ id: 11, body: { col: null, row: null } })
    expect(screen.getByLabelText('Angriffe').textContent).toContain('Krummsäbel')
  })
})
