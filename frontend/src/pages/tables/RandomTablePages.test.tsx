import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RandomTable } from '@/api/randomTables'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'
import { RandomTableListPage } from './RandomTablePages'

const note = vi.fn()
const tables: RandomTable[] = [
  { id: 1, campaign_id: 1, name: 'Waldbegegnungen', category: 'encounters', entries: '3× Goblins\nWölfe', notes: null, updated_at: '' },
  { id: 2, campaign_id: 1, name: 'Wetter', category: 'weather', entries: '', notes: null, updated_at: '' },
]
vi.mock('@/api/randomTables', () => ({
  useRandomTables: () => ({ data: tables }),
  useCreateRandomTable: () => ({ mutateAsync: vi.fn() }),
  useQuickNote: () => ({ mutate: note, isPending: false }),
}))
vi.mock('@/api/memory', () => ({ useSessions: () => ({ data: [{ id: 7, number: 3 }, { id: 9, number: 4 }] }) }))

function nextRoll(face: number) {
  vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => {
    ;(a as Uint32Array)[0] = face - 1
    return a
  })
}

beforeEach(() => {
  note.mockReset()
  useApp.setState({ campaignId: 1 })
  useToasts.setState({ toasts: [] })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <RandomTableListPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Zufallstabellen', () => {
  it('gruppiert nach Kategorie und würfelt gewichtet', () => {
    renderPage()
    const encounters = screen.getByRole('region', { name: 'Begegnungen' })
    expect(within(encounters).getByText('2 Einträge')).toBeTruthy()
    nextRoll(4) // W4: 1–3 Goblins, 4 Wölfe
    fireEvent.click(within(encounters).getByRole('button', { name: 'Waldbegegnungen würfeln' }))
    expect(screen.getByLabelText('Ergebnis').textContent).toContain('Wölfe')
    expect(screen.getByLabelText('Ergebnis').textContent).toContain('Wurf 4 von 4')
  })

  it('leere Tabellen lassen sich nicht würfeln', () => {
    renderPage()
    const weather = screen.getByRole('region', { name: 'Wetter' })
    expect((within(weather).getByRole('button', { name: 'Wetter würfeln' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('speichert das Ergebnis als Schnellnotiz in der neuesten Sitzung', () => {
    renderPage()
    nextRoll(1)
    fireEvent.click(screen.getByRole('button', { name: 'Waldbegegnungen würfeln' }))
    fireEvent.click(screen.getByRole('button', { name: /Als Schnellnotiz/ }))
    expect(note.mock.calls[0][0]).toEqual({ sessionId: 9, text: 'Waldbegegnungen: Goblins' })
    note.mock.calls[0][1].onSuccess()
    expect(useToasts.getState().toasts[0].message).toContain('Sitzung 4')
  })
})
