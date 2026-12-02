import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RelationGraph } from '@/api/graph'
import { GraphPage } from './GraphPage'

const graph: RelationGraph = {
  nodes: [
    { key: 'pc:1', type: 'pc', id: 1, label: 'Thalia', inactive: false },
    { key: 'npc:2', type: 'npc', id: 2, label: 'Sildar', inactive: false, group_attitude: 'friendly' },
    { key: 'npc:3', type: 'npc', id: 3, label: 'Iarno', inactive: true },
    { key: 'faction:4', type: 'faction', id: 4, label: 'Zhentarim', inactive: false },
  ],
  edges: [
    { source: 'npc:2', target: 'pc:1', kind: 'attitude', attitude: 'allied', count: 1, label: 'verbündet' },
    { source: 'npc:3', target: 'faction:4', kind: 'member', count: 1 },
  ],
}

vi.mock('@/api/graph', () => ({ useRelationGraph: () => ({ data: graph, isPending: false }) }))

function renderPage(path = '/beziehungen') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <GraphPage />
    </MemoryRouter>,
  )
}

describe('GraphPage', () => {
  afterEach(cleanup)

  it('zeigt alle Knoten und blendet Typen über die Filter aus', () => {
    renderPage()
    for (const name of ['Thalia', 'Sildar', 'Iarno', 'Zhentarim']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Fraktionen/ }))
    expect(screen.queryByRole('button', { name: 'Zhentarim' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Ausgeschiedene/ }))
    expect(screen.queryByRole('button', { name: 'Iarno' })).toBeNull()
  })

  it('zeigt im Fokus nur die Nachbarschaft mit Details', () => {
    renderPage('/beziehungen?fokus=npc:2')
    expect(screen.getByRole('button', { name: 'Thalia' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Zhentarim' })).toBeNull()
    const details = screen.getByRole('complementary', { name: 'Details' })
    expect(details).toHaveTextContent('Haltung zur Gruppe: freundlich')
    expect(details).toHaveTextContent('verbündet')
  })
})
