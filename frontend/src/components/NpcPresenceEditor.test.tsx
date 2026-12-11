import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NPC } from '@/api/entities'
import type { Location } from '@/api/world'
import { NpcPresenceEditor } from './NpcPresenceEditor'

const patch = vi.fn(async () => ({ data: {} }))
vi.mock('@/api/client', () => ({ api: { PATCH: (...a: unknown[]) => patch(...(a as [])) }, unwrap: (r: { data: unknown }) => r.data }))

afterEach(() => {
  cleanup()
  patch.mockClear()
})

const wache = { npc_id: 9, role: 'Torwache', count: 2, when: 'nachts', player_description: 'Zwei Wachen', dialogue: null }
const locations = [
  { id: 1, name: 'Stadt', parent_id: null, npcs: [] },
  { id: 2, name: 'Nordtor', parent_id: 1, npcs: [wache, { ...wache, npc_id: 3, role: 'Zöllner', count: 1, when: null }] },
] as unknown as Location[]
const npc = { id: 3, name: 'Hanno', title: 'Zöllner' } as NPC

function show() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <NpcPresenceEditor npc={npc} locations={locations} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('NSC-Seite: Anzutreffen', () => {
  it('zeigt Orte und entfernt nur den eigenen Eintrag', async () => {
    show()
    expect(screen.getByText('Nordtor')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Von Nordtor entfernen' }))
    await waitFor(() => expect(patch).toHaveBeenCalled())
    expect(patch).toHaveBeenCalledWith('/api/locations/{location_id}', { params: { path: { location_id: 2 } }, body: { npcs: [wache] } })
  })

  it('ordnet einem Ort zu (Rolle aus dem Titel vorbelegt)', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: /Ort/ }))
    fireEvent.change(screen.getByRole('combobox', { name: 'Ort' }), { target: { value: '1' } })
    expect(screen.getByRole('option', { name: 'Stadt › Nordtor' })).toBeInTheDocument()
    expect(screen.getByLabelText('Rolle')).toHaveValue('Zöllner')
    fireEvent.change(screen.getByLabelText('Wann'), { target: { value: 'tagsüber' } })
    fireEvent.click(screen.getByRole('button', { name: 'Zuordnen' }))
    await waitFor(() => expect(patch).toHaveBeenCalled())
    expect(patch).toHaveBeenCalledWith('/api/locations/{location_id}', {
      params: { path: { location_id: 1 } },
      body: { npcs: [{ npc_id: 3, role: 'Zöllner', count: 1, when: 'tagsüber', player_description: null, dialogue: null }] },
    })
  })
})
