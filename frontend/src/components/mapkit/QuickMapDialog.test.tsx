import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { QuickMapDialog } from './QuickMapDialog'

const mutateAsync = vi.fn(async (body: { name: string }) => ({ id: 99, name: body.name }))
const createFloor = vi.fn(async () => ({ id: 100 }))
vi.mock('@/api/mapkit', () => ({ useCreateBuiltMap: () => ({ mutateAsync, isPending: false }), useCreateFloor: () => ({ mutateAsync: createFloor, isPending: false }) }))
vi.mock('@/stores/app', () => ({ useApp: (sel: (s: { campaignId: number }) => unknown) => sel({ campaignId: 1 }) }))

beforeAll(() => {
  // jsdom kennt showModal/close nicht
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})
afterEach(() => {
  cleanup()
  mutateAsync.mockClear()
})

describe('QuickMapDialog', () => {
  it('zeigt eine Vorschau, würfelt neu und legt die Karte an', async () => {
    const onCreated = vi.fn()
    render(<QuickMapDialog open onClose={() => {}} onCreated={onCreated} confirmLabel="Für den Kampf übernehmen" />)
    expect(screen.getByLabelText('Vorschau Gebäude / Taverne')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'Dungeon' }))
    expect(screen.getByLabelText('Vorschau Dungeon')).toBeTruthy()
    // Dungeon: Nebel standardmäßig an
    expect((screen.getByLabelText(/Nebel/) as HTMLInputElement).checked).toBe(true)

    const before = screen.getByText(/^Variante/).textContent
    fireEvent.click(screen.getByRole('button', { name: /Neu würfeln/ }))
    expect(screen.getByText(/^Variante/).textContent).not.toBe(before)

    fireEvent.click(screen.getByRole('radio', { name: 'Klein' }))
    fireEvent.click(screen.getByRole('button', { name: 'Für den Kampf übernehmen' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: 99 })))
    const body = mutateAsync.mock.calls[0][0] as unknown as { cols: number; rows: number; fog_enabled: boolean; name: string; data: { terrain: number[] } }
    expect(body.cols).toBe(16) // Dungeon braucht mindestens 16 × 14
    expect(body.rows).toBe(14)
    expect(body.fog_enabled).toBe(true)
    expect(body.name).toMatch(/^Dungeon \d\d:\d\d$/)
    expect(body.data.terrain).toHaveLength(16 * 14)
  })

  it('Vorlage: Kategorie wählen, suchen, Vorschau und Anlegen mit dem Layout der Vorlage', async () => {
    const onCreated = vi.fn()
    render(<QuickMapDialog open onClose={() => {}} onCreated={onCreated} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Vorlage' }))
    expect(screen.getByLabelText('Vorschau Dorftaverne')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Dungeons' }))
    fireEvent.click(screen.getByRole('button', { name: /Krypta/ }))
    expect(screen.getByLabelText('Vorschau Krypta')).toBeTruthy()
    expect((screen.getByLabelText(/Nebel/) as HTMLInputElement).checked).toBe(true)
    expect(screen.getByText(/Licht dunkel/)).toBeTruthy()
    // Suche über alle Kategorien
    fireEvent.change(screen.getByLabelText('Vorlagen durchsuchen'), { target: { value: 'pilz' } })
    expect(screen.getByRole('button', { name: /Waldlichtung/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Krypta/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }))
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled())
    const body = mutateAsync.mock.calls[0][0] as unknown as { name: string; cols: number; data: { ambient: string } }
    expect(body).toMatchObject({ name: 'Krypta', cols: 24, fog_enabled: true })
    expect(body.data.ambient).toBe('dark')
  })
})
