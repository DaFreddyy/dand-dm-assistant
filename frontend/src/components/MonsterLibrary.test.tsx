import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LibraryMonster, MonsterLibrary as Lib } from '@/api/library'
import type { StatTemplate } from '@/api/statTemplates'
import { MonsterLibrary } from './MonsterLibrary'

const monster = (name: string, file: string, extra: Partial<LibraryMonster> = {}) =>
  ({ id: `lib:${file}#${name}`, file, name, actions: [], ...extra }) as unknown as LibraryMonster

const state = vi.hoisted(() => ({
  lib: null as unknown,
  templates: [] as unknown[],
  copy: vi.fn(),
  fromTemplate: vi.fn(),
  refetch: vi.fn(),
}))

vi.mock('@/api/library', () => ({
  useMonsterLibrary: () => ({ data: state.lib, isFetching: false, isError: false, refetch: state.refetch }),
  useSetLibraryFolder: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  openLibraryFolder: vi.fn(() => Promise.resolve()),
  useCopyFromLibrary: () => ({ mutateAsync: state.copy, isPending: false, error: null }),
}))
vi.mock('@/api/statTemplates', () => ({
  useStatTemplates: () => ({ data: state.templates }),
  useNpcFromTemplate: () => ({ mutateAsync: state.fromTemplate, isPending: false }),
}))

function renderLib(filter = '') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <MonsterLibrary campaignId={1} filter={filter} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('Monster-Bibliothek', () => {
  beforeEach(() => {
    state.lib = {
      folder: 'C:\\Daten\\monster',
      default_folder: 'C:\\Daten\\monster',
      is_default: true,
      exists: true,
      monsters: [
        monster('Moorzombie', 'untote/zombies.json', { creature_type: 'Mittelgroßer Untoter', challenge: '1/4', ac: 8, hp_max: 22 }),
        monster('Kupferdrachling', 'drachen.json', { ac: 16 }),
      ],
      errors: [{ file: 'kaputt.json', message: 'Kein gültiges JSON' }],
    } satisfies Lib
    state.templates = []
    state.copy.mockReset().mockImplementation(async (id: string) => ({ id: 42, name: id.split('#')[1] }))
    state.fromTemplate.mockReset().mockResolvedValue({ id: 9, name: 'Moorzombie' })
  })
  afterEach(cleanup)

  it('zeigt Monster, Zusammenfassung und Fehler', () => {
    renderLib()
    expect(screen.getByRole('article', { name: 'Moorzombie' })).toHaveTextContent('HG 1/4 · RK 8 · TP 22')
    expect(screen.getByText('2 von 2')).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Kupferdrachling' })).toBeInTheDocument()
    expect(screen.getByText(/1 Eintrag mit Fehlern/)).toBeInTheDocument()
    expect(screen.getByText('kaputt.json')).toBeInTheDocument()
  })

  it('filtert mit dem Suchfeld der Vorlagenliste', () => {
    renderLib('untot')
    expect(screen.getByRole('article', { name: 'Moorzombie' })).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Kupferdrachling' })).not.toBeInTheDocument()
  })

  it('kopiert ein Monster über die Bibliothek-Kopie in die Kampagne', async () => {
    renderLib()
    const card = screen.getByRole('article', { name: 'Moorzombie' })
    fireEvent.click(within(card).getByRole('button', { name: 'Als Vorlage' }))
    await waitFor(() => expect(state.copy).toHaveBeenCalledWith('lib:untote/zombies.json#Moorzombie'))
  })

  it('filtert nach Kreaturentyp', () => {
    state.lib = {
      ...(state.lib as Lib),
      monsters: [
        monster('Moorzombie', 'untote/zombies.json', { details: { type: 'Untoter' } }),
        monster('Kupferdrachling', 'drachen.json', { details: { type: 'Drache' } }),
      ],
    }
    renderLib()
    fireEvent.change(screen.getByRole('combobox', { name: 'Kreaturentyp' }), { target: { value: 'Drache' } })
    expect(screen.queryByRole('article', { name: 'Moorzombie' })).not.toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Kupferdrachling' })).toBeInTheDocument()
  })

  it('zeigt vorhandene Kopien und legt Gegner aus der Kopie an', async () => {
    state.templates = [{ id: 5, name: 'Moorzombie', source_rule_id: 'lib:untote/zombies.json#Moorzombie' } as StatTemplate]
    state.copy.mockResolvedValue({ id: 5, name: 'Moorzombie' }) // Backend liefert die vorhandene Kopie
    renderLib()
    const card = screen.getByRole('article', { name: 'Moorzombie' })
    expect(card).toHaveTextContent('in Kampagne')
    expect(screen.getAllByRole('link', { name: 'Vorlage öffnen' })).toHaveLength(1)
    fireEvent.click(within(card).getByRole('button', { name: /Als Gegner/ }))
    await waitFor(() => expect(state.fromTemplate).toHaveBeenCalledWith({ templateId: 5, is_generic: true }))
    expect(state.copy).toHaveBeenCalledWith('lib:untote/zombies.json#Moorzombie')
  })

  it('erklärt einen leeren Ordner', () => {
    state.lib = { ...(state.lib as Lib), monsters: [], errors: [] }
    renderLib()
    expect(screen.getByText(/Noch keine Monster im Ordner/)).toBeInTheDocument()
  })
})
