import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat, Combatant } from '@/api/combat'
import { newSheet } from '@/lib/character'
import { useActionDraft } from '@/stores/actionDraft'
import { useToasts } from '@/stores/toast'
import { InitiativeTracker } from './InitiativeTracker'

const update = vi.fn()
vi.mock('@/api/combat', () => ({
  useCombatActions: () => {
    const m = { mutate: vi.fn(), isPending: false }
    return { next: m, prev: m, roll: m, end: m, add: m, patch: m, remove: m, restore: m, update: { mutate: update, isPending: false } }
  },
}))

const magierin = {
  id: 7,
  name: 'Thalia',
  level: 5,
  ac: 12,
  save_dex: 2,
  sheet: {
    ...newSheet({ character_class: 'Magier', level: 5 }),
    abilities: { str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
    spells: [
      { id: 'fb', name: 'Feuerball', level: 3, kind: 'save', save_ability: 'dex', damage: '8W6', damage_type: 'fire', half_on_save: true, prepared: true, range: '45 Meter', area: { shape: 'sphere', size_m: 6 } },
    ],
  },
}
const goblin = {
  id: 3,
  name: 'Goblin',
  ac: 15,
  dex_score: 14,
  actions: [{ kind: 'attack', name: 'Krummsäbel', to_hit: 4, damage: '5 (1W6+2) Hiebschaden' }],
  damage_resistances: [],
  damage_immunities: [],
  damage_vulnerabilities: [],
}
const hund = { ...goblin, id: 4, name: 'Höllenhund', dex_score: 12, damage_resistances: ['fire'] }
vi.mock('@/api/entities', () => ({
  useNpcs: () => ({ data: [goblin, hund] }),
  usePcs: () => ({ data: [magierin] }),
  useUpdateNpc: () => ({ isPending: false, mutate: vi.fn() }),
}))

function c(id: number, over: Partial<Combatant>): Combatant {
  return {
    id, kind: 'npc', pc_id: null, npc_id: null, name: `Figur ${id}`, initiative: 10, initiative_bonus: 0,
    hp_current: 20, hp_max: 20, hp_temp: 0, ac: null, conditions: [], hidden: false, note: null, portrait_media_id: null,
    col: null, row: null, size: 'medium', speed: null, death_successes: 0, death_failures: 0, legendary_max: null,
    legendary_used: 0, reaction_used: false, player_name: `Figur ${id}`, name_visible_to_players: true, ...over,
  }
}

const combatants = [
  c(1, { name: 'Thalia', kind: 'pc', pc_id: 7, ac: 16, hp_current: 30, hp_max: 30 }),
  c(2, { name: 'Goblin', npc_id: 3, ac: 15 }),
  c(3, { name: 'Höllenhund', npc_id: 4, ac: 15, hp_current: 40, hp_max: 40 }),
]

function renderTracker(currentId: number | null = null, list = combatants, coverFor?: Parameters<typeof InitiativeTracker>[0]['coverFor']) {
  const combat = { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: null, status: 'active', round: 1, current_id: currentId, shown_to_players: false, combatants: list, areas: [] } as Combat
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <InitiativeTracker combat={combat} coverFor={coverFor} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  update.mockClear()
  useActionDraft.setState({ draft: null })
  useToasts.setState({ toasts: [] })
})
afterEach(cleanup)

describe('Aktion mit Zielauswahl im Tracker', () => {
  it('NPC-Angriff: Ziel in der Liste wählen, W20 eintragen, Treffer ab, Schaden anwenden und rückgängig', () => {
    renderTracker()
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    // Ziel über das Fadenkreuz in der Tracker-Zeile
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    const target = within(panel).getByTestId('target-1')
    expect(within(target).getByTestId('needed')).toHaveTextContent('Treffer ab 12')
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '13' } })
    expect(within(target).getByTestId('status')).toHaveTextContent('Treffer')
    expect(target).toHaveTextContent('13 + 4 = 17 gegen RK 16')
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 1W6 Hieb'), { target: { value: '5' } })
    expect(within(target).getByTestId('total')).toHaveTextContent('−7')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 1, body: { hp_current: 23, hp_temp: 0 } })
    expect(screen.queryByTestId('action-panel')).toBeNull()
    const toast = useToasts.getState().toasts[0]
    expect(toast.message).toBe('Krummsäbel: Thalia −7')
    toast.action!.run()
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { hp_current: 30, hp_temp: 0, death_successes: 0, death_failures: 0 } })
  })

  it('Zauber mit Rettungswurf auf mehrere Ziele: geschafft ab, halber Schaden, Resistenz automatisch und umstellbar', () => {
    renderTracker(1)
    fireEvent.keyDown(window, { key: 'a', code: 'KeyA', altKey: true })
    const panel = screen.getByTestId('action-panel')
    expect(panel).toHaveTextContent('Aktion: Thalia')
    fireEvent.click(within(panel).getByRole('option', { name: /Feuerball/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    // SG 8 + 3 + 4 = 15; Goblin GES +2 → geschafft ab 13, Hund GES +1 → 14
    expect(within(within(panel).getByTestId('target-2')).getByTestId('needed')).toHaveTextContent('geschafft ab 13')
    expect(within(within(panel).getByTestId('target-3')).getByTestId('needed')).toHaveTextContent('geschafft ab 14')
    fireEvent.change(within(panel).getByLabelText('W20 Goblin'), { target: { value: '15' } })
    fireEvent.change(within(panel).getByLabelText('W20 Höllenhund'), { target: { value: '4' } })
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 8W6 Feuer'), { target: { value: '27' } })
    expect(within(within(panel).getByTestId('target-2')).getByTestId('total')).toHaveTextContent('−13')
    // Hund: misslungen, aber resistent gegen Feuer
    expect(within(within(panel).getByTestId('target-3')).getByTestId('total')).toHaveTextContent('−13')
    fireEvent.change(within(panel).getByLabelText('Feuer bei Höllenhund'), { target: { value: 'normal' } })
    expect(within(within(panel).getByTestId('target-3')).getByTestId('total')).toHaveTextContent('−27')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 2, body: { hp_current: 7, hp_temp: 0 } })
    expect(update).toHaveBeenCalledWith({ id: 3, body: { hp_current: 13, hp_temp: 0 } })
  })

  it('Vorteil: zwei W20-Felder, der höhere zählt; Krit verlangt Zusatzwürfel', () => {
    renderTracker()
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    fireEvent.click(within(panel).getByRole('radio', { name: 'Vorteil' }))
    fireEvent.change(within(panel).getByLabelText('W20 Thalia (1)'), { target: { value: '3' } })
    fireEvent.change(within(panel).getByLabelText('W20 Thalia (2)'), { target: { value: '20' } })
    expect(within(panel).getByTestId('status')).toHaveTextContent('Kritisch!')
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 1W6 Hieb'), { target: { value: '4' } })
    fireEvent.change(within(panel).getByLabelText('Krit-Würfelaugen 1W6'), { target: { value: '6' } })
    expect(within(panel).getByTestId('total')).toHaveTextContent('−12')
  })

  it('Kampfkarte: Abstand, Reichweite und Deckung (+2 RK) je Ziel', () => {
    const placed = [
      { ...combatants[0], col: 0, row: 0 },
      { ...combatants[1], col: 1, row: 0 },
      { ...combatants[2], col: 30, row: 0 },
    ]
    renderTracker(1, placed, (_a, t) => (t.id === 2 ? 'half' : 'none'))
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Feuerball/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    const goblinRow = within(panel).getByTestId('target-2')
    // Flächenzauber: Deckung zählt vom Ursprung des Bereichs → nicht automatisch, aber von Hand
    expect(within(goblinRow).getByTestId('needed')).toHaveTextContent('geschafft ab 13')
    expect(within(goblinRow).getByTestId('distance')).toHaveTextContent('1,5 m')
    fireEvent.change(within(panel).getByLabelText('Deckung Goblin'), { target: { value: 'half' } })
    expect(within(goblinRow).getByTestId('needed')).toHaveTextContent('geschafft ab 11')
    // Feuerball 45 m – der Hund steht genau 45 m entfernt (noch in Reichweite)
    expect(within(within(panel).getByTestId('target-3')).getByTestId('distance')).toHaveTextContent('45 m')
    expect(within(within(panel).getByTestId('target-3')).getByTestId('distance')).not.toHaveTextContent('außer Reichweite')
  })

  it('Kampfkarte: Deckung von der Karte erhöht die RK beim Angriff', () => {
    const placed = [
      { ...combatants[0], col: 0, row: 0 },
      { ...combatants[1], col: 3, row: 0 },
    ]
    renderTracker(null, placed, () => 'half')
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    // RK 16 + 2 = 18, Bonus +4 → Treffer ab 14
    expect(within(panel).getByTestId('needed')).toHaveTextContent('Treffer ab 14')
    expect(within(panel).getByLabelText('Deckung Thalia')).toHaveValue('half')
  })
})
