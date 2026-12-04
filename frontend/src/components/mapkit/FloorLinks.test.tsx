import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Layout } from '@/api/mapkit'
import { addObject, emptyLayout } from '@/lib/mapkit/edit'
import { FloorLinks } from './FloorLinks'

const layouts = new Map<number, Layout>()
vi.mock('@/api/mapkit', () => ({ useMapLayout: (id: number) => ({ data: layouts.get(id) }), saveLayout: vi.fn() }))
vi.mock('@/api/client', () => ({ api: { GET: vi.fn() }, unwrap: vi.fn() }))
vi.mock('@/stores/toast', () => ({ useToasts: (sel: (s: { show: () => void }) => unknown) => sel({ show: () => {} }) }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))

const floors = [
  { id: 2, name: 'OG', level: 1 },
  { id: 1, name: 'EG', level: 0 },
]
afterEach(cleanup)

describe('FloorLinks', () => {
  it('ohne Übergang: Pflicht-Hinweis', () => {
    layouts.set(2, emptyLayout(6, 4, 'wood_planks'))
    render(<FloorLinks layout={emptyLayout(6, 4, 'stone_floor')} level={0} floors={floors} onPlaceHere={() => {}} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Kein Übergang nach OG 1 – Pflicht bei mehreren Stockwerken')
  })

  it('Gegenstück fehlt hier: per Klick im Editor setzen', () => {
    layouts.set(2, addObject(emptyLayout(6, 4, 'wood_planks'), 'stairs_down', { col: 3, row: 1 }).layout)
    const onPlaceHere = vi.fn()
    render(<FloorLinks layout={emptyLayout(6, 4, 'stone_floor')} level={0} floors={floors} onPlaceHere={onPlaceHere} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Auf OG 1 führt Treppe abwärts bei 4/2 hierher')
    fireEvent.click(screen.getByRole('button', { name: 'Treppe aufwärts hier setzen' }))
    expect(onPlaceHere).toHaveBeenCalledWith('stairs_up', 3, 1)
  })

  it('vollständig verbunden: nichts anzeigen', () => {
    layouts.set(2, addObject(emptyLayout(6, 4, 'wood_planks'), 'stairs_down', { col: 3, row: 1 }).layout)
    const here = addObject(emptyLayout(6, 4, 'stone_floor'), 'stairs_up', { col: 3, row: 1 }).layout
    const { container } = render(<FloorLinks layout={here} level={0} floors={floors} onPlaceHere={() => {}} />)
    expect(container.textContent).toBe('')
  })
})
