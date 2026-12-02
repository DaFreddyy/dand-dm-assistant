import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Combat } from '@/api/combat'
import { useRules } from '@/stores/rules'
import { InitiativeTracker } from './InitiativeTracker'

const npcPatch = vi.fn()
vi.mock('@/api/entities', () => ({
  useNpcs: () => ({ data: [] }),
  usePcs: () => ({ data: [] }),
  useUpdateNpc: (id: number) => ({ isPending: false, mutate: (body: object) => npcPatch(id, body) }),
}))

const base = {
  pc_id: null,
  npc_id: null,
  hp_temp: 0,
  ac: 12,
  hidden: false,
  note: null,
  portrait_media_id: null,
  initiative_bonus: 0,
  name_visible_to_players: true,
  col: null,
  row: null,
  size: 'medium' as const,
  speed: null,
  death_successes: 0,
  death_failures: 0,
  legendary_max: null,
  legendary_used: 0,
  reaction_used: false,
}
const combat: Combat = {
  id: 1,
  campaign_id: 1,
  session_id: null,
  scene_id: null,
  map_id: null,
  status: 'active',
  round: 2,
  current_id: 11,
  shown_to_players: false,
  combatants: [
    { ...base, id: 10, kind: 'pc', pc_id: 1, name: 'Thalia', player_name: 'Thalia', initiative: 18, hp_current: 12, hp_max: 20, conditions: [] },
    { ...base, id: 11, kind: 'npc', npc_id: 5, name: 'Goblin 1', player_name: 'Goblin 1', initiative: 12, hp_current: 7, hp_max: 7, conditions: ['srd521:condition/prone'] },
    { ...base, id: 12, kind: 'npc', npc_id: 5, name: 'Goblin 2', player_name: 'Goblin 2', initiative: null, hp_current: 0, hp_max: 7, conditions: [], hidden: true },
  ],
}

function renderTracker(c: Combat) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <InitiativeTracker combat={c} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function rowOf(name: string) {
  return screen.getByLabelText(`Initiative ${name}`).closest('li') as HTMLElement
}

describe('InitiativeTracker', () => {
  afterEach(cleanup)

  it('zeigt Reihenfolge, wer dran ist, Zustände und Würfel-Hinweis', () => {
    useRules.setState({ lang: 'de' })
    renderTracker(combat)
    expect(screen.getByText('Kampf · Runde 2')).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem').filter((li) => li.querySelector('input[aria-label^="Initiative"]'))
    expect(rows.map((r) => within(r).getByLabelText(/^Initiative/).getAttribute('aria-label'))).toEqual([
      'Initiative Thalia',
      'Initiative Goblin 1',
      'Initiative Goblin 2',
    ])
    expect(rows[1]).toHaveAttribute('aria-current', 'true')
    expect(within(rows[1]).getByRole('button', { name: 'Liegend' })).toHaveAttribute('data-rule', 'srd521:condition/prone')
    expect(screen.getByRole('button', { name: /NPCs würfeln \(1\)/ })).toBeInTheDocument()
    expect(within(rows[2]).getByRole('button', { name: 'Goblin 2 den Spielern zeigen' })).toBeInTheDocument()
    expect(screen.getByText('Nächster Zug')).toBeInTheDocument()
  })

  it('zeigt den Spielernamen unbekannter NPCs und markiert sie direkt', () => {
    npcPatch.mockClear()
    renderTracker({
      ...combat,
      combatants: [
        ...combat.combatants,
        { ...base, id: 13, kind: 'npc', npc_id: 7, name: 'Glasstab', player_name: 'Unbekannte Gestalt', name_visible_to_players: false, initiative: 5, hp_current: 40, hp_max: 40, conditions: [] },
        { ...base, id: 14, kind: 'npc', npc_id: 8, name: 'Sildar', player_name: 'Der Ritter', initiative: 4, hp_current: 20, hp_max: 20, conditions: [] },
      ],
    })
    const boss = rowOf('Glasstab')
    expect(within(boss).getByText('Spieler sehen: „Unbekannte Gestalt“')).toBeInTheDocument()
    fireEvent.click(within(boss).getByRole('button', { name: 'als bekannt markieren' }))
    expect(npcPatch).toHaveBeenLastCalledWith(7, { known_to_players: true })
    fireEvent.click(within(boss).getByRole('button', { name: 'als Gegnertyp' }))
    expect(npcPatch).toHaveBeenLastCalledWith(7, { is_generic: true })

    // bekannt mit öffentlichem Namen: nur Hinweis, keine Knöpfe
    const sildar = rowOf('Sildar')
    expect(within(sildar).getByText('Spieler sehen: „Der Ritter“')).toBeInTheDocument()
    expect(within(sildar).queryByRole('button', { name: 'als bekannt markieren' })).toBeNull()
    // Name sichtbar und gleich: kein Hinweis
    expect(within(rowOf('Goblin 1')).queryByText(/Spieler sehen/)).toBeNull()
  })

  it('weist bei fehlenden TP/RK auf den Charakterbogen hin statt „– / –“', () => {
    renderTracker({
      ...combat,
      combatants: [
        { ...base, id: 20, kind: 'pc', pc_id: 3, name: 'Brom', player_name: 'Brom', initiative: null, hp_current: null, hp_max: null, ac: null, conditions: [] },
        { ...base, id: 21, kind: 'npc', npc_id: 9, name: 'Wache', player_name: 'Wache', initiative: null, hp_current: null, hp_max: null, conditions: [] },
        { ...base, id: 22, kind: 'other', name: 'Fass', player_name: 'Fass', initiative: null, hp_current: null, hp_max: null, conditions: [] },
      ],
    })
    const brom = within(rowOf('Brom'))
    expect(brom.getByRole('link', { name: 'TP im Charakterbogen eintragen' })).toHaveAttribute('href', '/spieler/3#werte')
    expect(brom.getByTitle('Rüstungsklasse fehlt – im Charakterbogen eintragen')).toBeInTheDocument()
    expect(brom.queryByText('/ –')).toBeNull()
    expect(within(rowOf('Wache')).getByRole('link', { name: 'TP im Stat-Block eintragen' })).toHaveAttribute(
      'href',
      '/npcs/9#werte',
    )
    expect(within(rowOf('Fass')).getByText('Keine TP erfasst')).toBeInTheDocument()
  })
})
