import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToasts } from '@/stores/toast'
import { RestButtons } from './SessionModePage'

const mutate = vi.fn()
const shortMutate = vi.fn()
vi.mock('@/api/adventures', () => ({
  useLongRest: () => ({ mutate, isPending: false }),
  useShortRest: () => ({ mutate: shortMutate, isPending: false }),
}))

beforeEach(() => {
  mutate.mockReset()
  shortMutate.mockReset()
  useToasts.setState({ toasts: [] })
})
afterEach(cleanup)

describe('RestButtons', () => {
  it('lange Rast erst nach Rückfrage, danach Hinweis mit Namen', () => {
    render(<RestButtons sessionId={4} />)
    fireEvent.click(screen.getByRole('button', { name: /Lange Rast/ }))
    expect(mutate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Wirklich\?/ }))
    expect(mutate).toHaveBeenCalledTimes(1)
    mutate.mock.calls[0][1].onSuccess({ pcs: [{ name: 'Thalia' }, { name: 'Brom' }] })
    expect(useToasts.getState().toasts[0].message).toContain('TP voll für Thalia, Brom')
  })

  it('kurze Rast setzt ohne Rückfrage zurück und erinnert an Trefferwürfel', () => {
    render(<RestButtons sessionId={4} />)
    fireEvent.click(screen.getByRole('button', { name: /Kurze Rast/ }))
    expect(mutate).not.toHaveBeenCalled()
    expect(shortMutate).toHaveBeenCalledTimes(1)
    shortMutate.mock.calls[0][1].onSuccess({ pcs: [{ name: 'Thalia' }] })
    expect(useToasts.getState().toasts[0].message).toContain('Kurze Rast für Thalia')
    expect(useToasts.getState().toasts[0].message).toContain('Trefferwürfel')
  })
})
