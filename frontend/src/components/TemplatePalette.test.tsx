import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TemplatePalette } from './TemplateDnD'

const state = vi.hoisted(() => ({
  templates: [] as unknown[],
  monsters: [] as unknown[],
  srd: [] as { id: string; titel: string }[],
  copy: vi.fn(),
  create: vi.fn(),
}))

vi.mock('@/api/entities', () => ({ useNpcs: () => ({ data: [] }) }))
vi.mock('@/api/library', () => ({
  useMonsterLibrary: () => ({ data: { monsters: state.monsters } }),
  useCopyFromLibrary: () => ({ mutateAsync: state.copy, isPending: false }),
}))
vi.mock('@/api/statTemplates', () => ({
  useStatTemplates: () => ({ data: state.templates }),
  useCreateStatTemplate: () => ({ mutateAsync: state.create, isPending: false }),
  useNpcFromTemplate: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@/rules/useRulebooks', () => ({
  useRulebooks: () => ({
    de: {
      search: { search: (q: string) => state.srd.filter((h) => h.titel.toLowerCase().includes(q.toLowerCase())) },
      rules: new Map([['srd521:monster/veteran', { id: 'srd521:monster/veteran' }]]),
    },
    en: { search: { search: () => [] }, rules: new Map() },
  }),
}))
vi.mock('@/rules/creatureToNpc', () => ({ creatureToTemplate: () => ({ name: 'Kriegerveteran', source_rule_id: 'srd521:monster/veteran' }) }))
vi.mock('@/stores/rules', () => ({ useRules: (sel: (s: { lang: string }) => unknown) => sel({ lang: 'de' }) }))

function renderPalette(onPick = vi.fn()) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <TemplatePalette onPick={onPick} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return onPick
}

const type = (text: string) => fireEvent.change(screen.getByRole('textbox', { name: /Vorlagen, Bibliothek und Regelwerk/ }), { target: { value: text } })

describe('Vorlage wählen – zentral, mit Bibliothek und Regelwerk', () => {
  afterEach(cleanup)
  beforeEach(() => {
    state.templates = []
    state.monsters = [{ id: 'lib:wache.json#Wachanführer', name: 'Wachanführer', file: 'wache.json', challenge: '3' }]
    state.srd = [{ id: 'srd521:monster/veteran', titel: 'Kriegerveteran' }]
    state.copy.mockReset().mockResolvedValue({ id: 21, name: 'Wachanführer' })
    state.create.mockReset().mockResolvedValue({ id: 22, name: 'Kriegerveteran' })
  })

  it('ohne Vorlagen: Suchfeld da, Hinweis auf Bibliothek und Regelwerk', () => {
    renderPalette()
    expect(screen.getByRole('textbox', { name: /Vorlagen, Bibliothek und Regelwerk/ })).toBeInTheDocument()
    expect(screen.getByText(/Vorlagen gelten in allen Kampagnen/)).toBeInTheDocument()
  })

  it('übernimmt ein Bibliotheks-Monster als Vorlage und wendet es an', async () => {
    const onPick = renderPalette()
    type('wach')
    fireEvent.click(screen.getByRole('button', { name: /Wachanführer/ }))
    await waitFor(() => expect(onPick).toHaveBeenCalledWith({ id: 21, name: 'Wachanführer' }))
    expect(state.copy).toHaveBeenCalledWith('lib:wache.json#Wachanführer')
  })

  it('legt eine SRD-Kreatur als Vorlage an', async () => {
    const onPick = renderPalette()
    type('veteran')
    expect(screen.getByText('Regelwerk')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Kriegerveteran/ }))
    await waitFor(() => expect(onPick).toHaveBeenCalledWith({ id: 22, name: 'Kriegerveteran' }))
  })

  it('vorhandene Vorlage statt doppelter Bibliothekskopie', () => {
    state.templates = [{ id: 5, name: 'Wachanführer', source_rule_id: 'lib:wache.json#Wachanführer', npc_count: 0 }]
    renderPalette()
    type('wach')
    expect(screen.queryByText('Aus Bibliothek & Regelwerk')).not.toBeInTheDocument()
    expect(screen.getAllByText('Wachanführer')).toHaveLength(1)
  })
})
