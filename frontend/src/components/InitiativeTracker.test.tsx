import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Combat } from '@/api/combat'
import { useRules } from '@/stores/rules'
import { InitiativeTracker } from './InitiativeTracker'

const base = { pc_id: null, npc_id: null, hp_temp: 0, ac: 12, hidden: false, note: null, portrait_media_id: null, initiative_bonus: 0 }
const combat: Combat = {
  id: 1,
  campaign_id: 1,
  session_id: null,
  scene_id: null,
  status: 'active',
  round: 2,
  current_id: 11,
  shown_to_players: false,
  combatants: [
    { ...base, id: 10, kind: 'pc', pc_id: 1, name: 'Thalia', initiative: 18, hp_current: 12, hp_max: 20, conditions: [] },
    { ...base, id: 11, kind: 'npc', name: 'Goblin 1', initiative: 12, hp_current: 7, hp_max: 7, conditions: ['srd521:condition/prone'] },
    { ...base, id: 12, kind: 'npc', name: 'Goblin 2', initiative: null, hp_current: 0, hp_max: 7, conditions: [], hidden: true },
  ],
}

describe('InitiativeTracker', () => {
  afterEach(cleanup)

  it('zeigt Reihenfolge, wer dran ist, Zustände und Würfel-Hinweis', () => {
    useRules.setState({ lang: 'de' })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <InitiativeTracker combat={combat} />
      </QueryClientProvider>,
    )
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
})
