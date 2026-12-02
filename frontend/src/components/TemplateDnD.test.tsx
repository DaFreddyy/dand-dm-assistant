import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StatTemplate } from '@/api/statTemplates'
import { useTemplateDrop } from '@/hooks/useTemplateDrop'
import { TemplateChip } from './TemplateDnD'

/** Minimaler DataTransfer für jsdom */
function dataTransfer() {
  const data = new Map<string, string>()
  return {
    setData: (t: string, v: string) => data.set(t, v),
    getData: (t: string) => data.get(t) ?? '',
    get types() {
      return [...data.keys()]
    },
    effectAllowed: 'all',
    dropEffect: 'none',
  }
}

function Target({ onDrop }: { onDrop: (id: number) => void }) {
  const drop = useTemplateDrop(onDrop)
  return (
    <div data-testid="ziel" data-over={drop.over} {...drop.props}>
      NPC
    </div>
  )
}

const tpl = { id: 7, name: 'Wache', challenge: '1/8', ac: 16, hp_max: 11, npc_count: 0 } as StatTemplate

describe('Vorlagen ziehen', () => {
  afterEach(cleanup)

  it('überträgt die Vorlage per Drag & Drop', () => {
    const onDrop = vi.fn()
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <TemplateChip template={tpl} />
          <Target onDrop={onDrop} />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByText('HG 1/8 · RK 16 · TP 11')).toBeInTheDocument()
    const dt = dataTransfer()
    fireEvent.dragStart(screen.getByText('Wache'), { dataTransfer: dt })
    const target = screen.getByTestId('ziel')
    fireEvent.dragOver(target, { dataTransfer: dt })
    expect(target).toHaveAttribute('data-over', 'true')
    fireEvent.drop(target, { dataTransfer: dt })
    expect(onDrop).toHaveBeenCalledWith(7)
    expect(target).toHaveAttribute('data-over', 'false')
  })

  it('ignoriert fremde Daten', () => {
    const onDrop = vi.fn()
    render(<Target onDrop={onDrop} />)
    const dt = dataTransfer()
    dt.setData('text/plain', 'irgendwas')
    fireEvent.drop(screen.getByTestId('ziel'), { dataTransfer: dt })
    expect(onDrop).not.toHaveBeenCalled()
  })
})
