import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Tag } from '@/api/tags'
import { TagEditor } from './TagEditor'

const state = vi.hoisted(() => ({
  all: [] as Tag[],
  current: [] as Tag[],
  setCalls: [] as number[][],
  created: [] as string[],
}))

vi.mock('@/api/tags', async (importActual) => {
  const actual = await importActual<typeof import('@/api/tags')>()
  return {
    ...actual,
    useTags: () => ({ data: state.all }),
    useEntityTags: () => ({ data: state.current }),
    useSetEntityTags: () => ({
      mutateAsync: async (ids: number[]) => {
        state.setCalls.push(ids)
        return ids
      },
    }),
    useCreateTag: () => ({
      mutateAsync: async ({ name }: { name: string }) => {
        state.created.push(name)
        return { id: 3, campaign_id: 1, name, color: null, count: 0 }
      },
    }),
  }
})

const tag = (id: number, name: string): Tag => ({ id, campaign_id: 1, name, color: null, count: 0 })

function renderEditor() {
  return render(
    <MemoryRouter>
      <TagEditor cid={1} target={{ type: 'npc', id: 5 }} />
    </MemoryRouter>,
  )
}

describe('TagEditor', () => {
  beforeEach(() => {
    state.current = [tag(1, 'Akt 1')]
    state.all = [tag(1, 'Akt 1'), tag(2, 'Zhentarim')]
    state.setCalls = []
    state.created = []
  })
  afterEach(cleanup)

  it('übernimmt einen Vorschlag mit Enter', async () => {
    renderEditor()
    expect(screen.getByText('Akt 1')).toBeInTheDocument()
    const input = screen.getByRole('combobox', { name: 'Tag hinzufügen' })
    fireEvent.change(input, { target: { value: 'zhe' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(state.setCalls).toEqual([[1, 2]]))
    expect(state.created).toEqual([])
  })

  it('legt einen neuen Tag an, wenn es keinen passenden gibt', async () => {
    renderEditor()
    const input = screen.getByRole('combobox', { name: 'Tag hinzufügen' })
    fireEvent.change(input, { target: { value: 'Verrat' } })
    expect(screen.getByText('Neuer Tag „Verrat“')).toBeInTheDocument()
    fireEvent.keyDown(input, { key: 'Enter' })
    await waitFor(() => expect(state.setCalls).toEqual([[1, 3]]))
    expect(state.created).toEqual(['Verrat'])
  })

  it('entfernt Tags per × und mit Rücktaste im leeren Feld', async () => {
    renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Tag Akt 1 entfernen' }))
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Tag hinzufügen' }), { key: 'Backspace' })
    await waitFor(() => expect(state.setCalls).toEqual([[], []]))
  })
})
