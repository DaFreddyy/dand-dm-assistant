import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addObject, addRoom, emptyLayout } from '@/lib/mapkit/edit'
import { FloorBar } from './FloorBar'

const floors = [
  { id: 2, name: 'Taverne – 1. Obergeschoss', level: 1 },
  { id: 1, name: 'Taverne', level: 0 },
]
const mutateAsync = vi.fn(async (body: { name: string }) => ({ id: 9, name: body.name, level: -1 }))
const bare = addRoom(emptyLayout(6, 4, 'grass'), { col: 1, row: 1 }, { col: 3, row: 2 }, 'wood_planks')
const house = addObject(bare, 'trapdoor', { col: 2, row: 2 }).layout
let served = house
const get = vi.fn(async () => ({ data: { ...served, revision: 1 }, response: { status: 200 } }))
vi.mock('@/api/mapkit', () => ({ useMapFloors: () => ({ data: floors }), useCreateFloor: () => ({ mutateAsync, isPending: false }) }))
vi.mock('@/api/client', () => ({ api: { GET: (...a: unknown[]) => get(...(a as [])) }, unwrap: (r: { data: unknown }) => r.data }))
vi.mock('@/stores/toast', () => ({ useToasts: (sel: (s: { show: () => void }) => unknown) => sel({ show: () => {} }) }))

afterEach(() => {
  cleanup()
  mutateAsync.mockClear()
})

describe('FloorBar', () => {
  it('zeigt die Ebenen oben zuerst, wechselt per Klick', () => {
    const onSelect = vi.fn()
    render(<FloorBar mapId={1} onSelect={onSelect} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.map((b) => b.textContent)).toEqual(['OG 1', 'EG'])
    expect(screen.getByRole('button', { name: 'EG' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'OG 1' }))
    expect(onSelect).toHaveBeenCalledWith(floors[0])
  })

  it('Keller anlegen: Umriss des untersten Stockwerks, Name mit Ebene', async () => {
    const onCreated = vi.fn()
    render(<FloorBar mapId={1} canCreate onSelect={() => {}} onCreated={onCreated} />)
    fireEvent.click(screen.getByRole('button', { name: /darunter/ }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 9, name: 'Taverne – Keller', level: -1 }))
    const body = mutateAsync.mock.calls[0][0] as unknown as { mapId: number; direction: string; data: { ambient: string; palette: string[] } }
    expect(body).toMatchObject({ mapId: 1, direction: 'down' })
    expect(body.data.ambient).toBe('dark')
    expect(body.data.palette).toEqual(['stone_floor', 'rock_wall'])
    // Falltür bekommt unten die Leiter
    expect((body.data as unknown as { objects: { type: string }[] }).objects.map((o) => o.type)).toEqual(['ladder'])
  })

  it('Pflicht: ohne Übergang auf der Ausgangsebene kein neues Stockwerk', async () => {
    served = bare
    const onCreated = vi.fn()
    render(<FloorBar mapId={1} canCreate onSelect={() => {}} onCreated={onCreated} />)
    fireEvent.click(screen.getByRole('button', { name: /darunter/ }))
    await new Promise((r) => setTimeout(r, 20))
    expect(mutateAsync).not.toHaveBeenCalled()
    expect(onCreated).not.toHaveBeenCalled()
    served = house
  })

  it('einstöckig ohne Anlegen: nichts anzeigen', () => {
    floors.splice(0, 1)
    const { container } = render(<FloorBar mapId={1} onSelect={() => {}} />)
    expect(container.textContent).toBe('')
  })
})
