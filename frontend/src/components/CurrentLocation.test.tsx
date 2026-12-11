import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NPC } from '@/api/entities'
import type { Location } from '@/api/world'
import { CurrentLocation } from './CurrentLocation'

const mutate = vi.fn()
vi.mock('@/api/world', async (orig) => ({
  ...(await orig<typeof import('@/api/world')>()),
  useMaps: () => ({ data: [{ id: 7, name: 'Laden (EG)' }] }),
  useUpdateLocation: () => ({ mutate }),
  usePresent: () => ({ mutate: vi.fn() }),
}))
vi.mock('@/components/PresentButton', () => ({ PresentButton: ({ label }: { label: string }) => <button>{label}</button> }))
vi.mock('@/components/RichText', () => ({ RichTextView: ({ value }: { value?: string | null }) => <div>{value}</div> }))

afterEach(() => {
  cleanup()
  mutate.mockReset()
})

const loc = (id: number, name: string, parent_id: number | null, extra: Partial<Location> = {}) => ({ id, name, parent_id, type: 'building', secrets: [], npcs: [], ...extra }) as Location
const locations = [
  loc(1, 'Haldenbruck', null, { type: 'city' }),
  loc(2, 'Hildes Laden', 1, {
    read_aloud: 'Glöckchen bimmeln, es riecht nach Wachs.',
    secrets: [{ description: 'Falltür unter dem Teppich', skill_key: 'perception', dc: 14, discovered: false }],
    npcs: [{ npc_id: 5, role: 'Ladenbesitzerin', count: 1, when: null, player_description: null, dialogue: null }],
  }),
  loc(3, 'Lager', 2, { type: 'room' }),
]
const npcs = [{ id: 5, name: 'Hilde' }] as NPC[]

function show(locationId: number | null, onSelect = vi.fn()) {
  render(
    <MemoryRouter>
      <CurrentLocation campaignId={1} locations={locations} npcs={npcs} locationId={locationId} onSelect={onSelect} />
    </MemoryRouter>,
  )
  return onSelect
}

describe('Aktueller Ort im Sitzungsmodus', () => {
  it('Tageszeit wählen (erst mit Ort)', () => {
    const onTime = vi.fn()
    const { rerender } = render(
      <MemoryRouter>
        <CurrentLocation campaignId={1} locations={locations} npcs={npcs} locationId={null} onSelect={vi.fn()} time="all" onTime={onTime} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('radio', { name: 'Alle' })).toBeNull()
    rerender(
      <MemoryRouter>
        <CurrentLocation campaignId={1} locations={locations} npcs={npcs} locationId={2} onSelect={vi.fn()} time="all" onTime={onTime} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('radio', { name: 'Alle' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Nacht' }))
    expect(onTime).toHaveBeenCalledWith('night')
  })

  it('Auswahl zeigt Pfade, ohne Ort ein Hinweis', () => {
    const onSelect = show(null)
    expect(screen.getByRole('option', { name: 'Haldenbruck › Hildes Laden › Lager' })).toBeInTheDocument()
    fireEvent.change(screen.getByRole('combobox', { name: 'Aktueller Ort' }), { target: { value: '2' } })
    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('Ort: Vorlesetext, Geheimnis abhaken, Anzutreffende, Räume, nach oben', () => {
    const onSelect = show(2)
    expect(screen.getByText('Glöckchen bimmeln, es riecht nach Wachs.')).toBeInTheDocument()
    expect(screen.getByText('Vorlesetext zeigen')).toBeInTheDocument()
    expect(screen.getByText('Karte „Laden (EG)“')).toBeInTheDocument()
    expect(screen.getByText('Wahrnehmung SG 14')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Entdeckt: Falltür unter dem Teppich'))
    expect(mutate).toHaveBeenCalledWith({ secrets: [{ description: 'Falltür unter dem Teppich', skill_key: 'perception', dc: 14, discovered: true }] })
    expect(screen.getByText('Hilde')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lager' }))
    expect(onSelect).toHaveBeenLastCalledWith(3)
    fireEvent.click(screen.getByRole('button', { name: /nach oben/ }))
    expect(onSelect).toHaveBeenLastCalledWith(1)
  })
})
