import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutosave } from './useAutosave'

describe('useAutosave', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('speichert nur den letzten Wert nach der Pause', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result } = renderHook(() => useAutosave<string>(save, 500))

    act(() => {
      result.current.schedule('a')
      result.current.schedule('ab')
      result.current.schedule('abc')
    })
    expect(result.current.state).toBe('pending')
    expect(save).not.toHaveBeenCalled()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith('abc')
    expect(result.current.state).toBe('saved')
  })

  it('meldet Fehler', async () => {
    const save = vi.fn().mockRejectedValue(new Error('offline'))
    const { result } = renderHook(() => useAutosave<string>(save, 100))
    act(() => result.current.schedule('x'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(result.current.state).toBe('error')
  })

  it('speichert beim Unmount sofort', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result, unmount } = renderHook(() => useAutosave<string>(save, 5000))
    act(() => result.current.schedule('letzter Stand'))
    unmount()
    expect(save).toHaveBeenCalledWith('letzter Stand')
  })
})
