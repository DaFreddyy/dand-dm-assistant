import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EnemyPicker } from './EnemyPicker'

const state = vi.hoisted(() => ({
  npcs: [] as unknown[],
  templates: [] as unknown[],
  monsters: [] as unknown[],
  srd: [] as { id: string; titel: string }[],
  copy: vi.fn(),
  create: vi.fn(),
  fromTemplate: vi.fn(),
}))

vi.mock('@/api/entities', () => ({ useNpcs: () => ({ data: state.npcs }) }))
vi.mock('@/api/library', () => ({
  useMonsterLibrary: () => ({ data: { monsters: state.monsters } }),
  useCopyFromLibrary: () => ({ mutateAsync: state.copy, isPending: false }),
}))
vi.mock('@/api/statTemplates', () => ({
  useStatTemplates: () => ({ data: state.templates }),
  useCreateStatTemplate: () => ({ mutateAsync: state.create, isPending: false }),
  useNpcFromTemplate: () => ({ mutateAsync: state.fromTemplate, isPending: false }),
}))
vi.mock('@/rules/useRulebooks', () => ({
  useRulebooks: () => ({
    de: { search: { search: (q: string) => state.srd.filter((h) => h.titel.toLowerCase().includes(q.toLowerCase())) }, rules: new Map([['srd521:monster/goblin', { id: 'srd521:monster/goblin' }]]) },
    en: { search: { search: () => [] }, rules: new Map() },
  }),
}))
vi.mock('@/rules/creatureToNpc', () => ({ creatureToTemplate: () => ({ name: 'Goblin SRD', source_rule_id: 'srd521:monster/goblin' }) }))
vi.mock('@/stores/rules', () => ({ useRules: (sel: (s: { lang: string }) => unknown) => sel({ lang: 'de' }) }))

function renderPicker(onPick = vi.fn(), onFreeName?: (n: string, c: number) => void) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <EnemyPicker campaignId={1} onPick={onPick} onFreeName={onFreeName} />
    </QueryClientProvider>,
  )
  return onPick
}

const type = (text: string) => fireEvent.change(screen.getByRole('combobox', { name: 'Gegner suchen' }), { target: { value: text } })

describe('Gegner-Suche über alle Quellen', () => {
  beforeEach(() => {
    state.npcs = [{ id: 1, name: 'Goblin-Krieger', is_generic: true, template_id: 10, challenge: '1/4' }]
    state.templates = [
      { id: 10, name: 'Goblin-Krieger', source_rule_id: 'lib:goblins.json#Goblin-Krieger' },
      { id: 11, name: 'Goblin-Boss', source_rule_id: null },
    ]
    state.monsters = [
      { id: 'lib:goblins.json#Goblin-Krieger', name: 'Goblin-Krieger', file: 'goblins.json' },
      { id: 'lib:goblins.json#Goblin-Hexer', name: 'Goblin-Hexer', file: 'goblins.json', challenge: '1' },
    ]
    state.srd = [{ id: 'srd521:monster/goblin', titel: 'Goblin' }]
    state.copy.mockReset().mockResolvedValue({ id: 12, name: 'Goblin-Hexer' })
    state.create.mockReset().mockResolvedValue({ id: 13, name: 'Goblin SRD' })
    state.fromTemplate.mockReset().mockImplementation(async ({ templateId }: { templateId: number }) => ({ id: 100 + templateId, name: `NPC ${templateId}` }))
  })
  afterEach(cleanup)

  it('zeigt jede Kreatur nur einmal und nennt die Quelle', () => {
    renderPicker()
    type('gob')
    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toHaveLength(4)
    expect(options[0]).toContain('Goblin-Krieger') // als NPC, nicht zusätzlich als Vorlage/Bibliothek
    expect(options[0]).toContain('Kampagne')
    expect(options.some((o) => o?.includes('Goblin-Boss') && o.includes('Vorlage'))).toBe(true)
    expect(options.some((o) => o?.includes('Goblin-Hexer') && o.includes('Bibliothek'))).toBe(true)
    expect(options.some((o) => o?.includes('Goblin') && o.includes('Regelwerk'))).toBe(true)
  })

  it('nimmt einen vorhandenen Gegnertyp direkt', async () => {
    const onPick = renderPicker()
    type('krieger')
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Gegner suchen' }), { key: 'Enter' })
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), 1))
    expect(state.fromTemplate).not.toHaveBeenCalled()
  })

  it('legt aus einer Vorlage einen Gegnertyp an', async () => {
    const onPick = renderPicker()
    type('boss')
    fireEvent.click(screen.getByRole('button', { name: /Goblin-Boss/ }))
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 111 }), 1))
    expect(state.fromTemplate).toHaveBeenCalledWith({ templateId: 11, is_generic: true })
  })

  it('kopiert Bibliotheksmonster und legt den Gegnertyp an', async () => {
    const onPick = renderPicker()
    type('hexer')
    fireEvent.click(screen.getByRole('button', { name: /Goblin-Hexer/ }))
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 112 }), 1))
    expect(state.copy).toHaveBeenCalledWith('lib:goblins.json#Goblin-Hexer')
  })

  it('macht aus einer SRD-Kreatur eine Vorlage und einen Gegnertyp', async () => {
    const onPick = renderPicker()
    type('goblin')
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.includes('Regelwerk'))!)
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 113 }), 1))
    expect(state.create).toHaveBeenCalledWith(expect.objectContaining({ source_rule_id: 'srd521:monster/goblin' }))
  })

  it('nimmt ohne Treffer einen freien Namen', () => {
    const onFree = vi.fn()
    renderPicker(vi.fn(), onFree)
    type('Wirtshausschläger')
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Gegner suchen' }), { key: 'Enter' })
    expect(onFree).toHaveBeenCalledWith('Wirtshausschläger', 1)
  })
})
