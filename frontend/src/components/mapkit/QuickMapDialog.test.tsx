import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { QuickMapDialog } from './QuickMapDialog'

const mutateAsync = vi.fn(async (body: { name: string }) => ({ id: 99, name: body.name }))
vi.mock('@/api/mapkit', () => ({ useCreateBuiltMap: () => ({ mutateAsync, isPending: false }) }))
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
})
