import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateInfo } from '@/api/system'
import { useAbout } from '@/stores/about'
import { useToasts } from '@/stores/toast'
import { resetStartupUpdateCheck, useStartupUpdateCheck } from './useStartupUpdateCheck'

const state = vi.hoisted(() => ({
  enabled: false,
  calls: 0,
  result: null as Partial<UpdateInfo> | Error | null,
}))

vi.mock('@/api/system', () => ({
  useAppSettings: () => ({ data: { check_updates_on_start: state.enabled } }),
  fetchUpdateInfo: async () => {
    state.calls++
    if (state.result instanceof Error) throw state.result
    return state.result
  },
}))

beforeEach(() => {
  resetStartupUpdateCheck()
  Object.assign(state, { enabled: false, calls: 0, result: { newer: false } })
  useToasts.setState({ toasts: [] })
  useAbout.setState({ open: false })
})
afterEach(cleanup)

describe('useStartupUpdateCheck', () => {
  it('fragt ohne Opt-in nie das Netz', async () => {
    renderHook(() => useStartupUpdateCheck())
    await new Promise((r) => setTimeout(r, 0))
    expect(state.calls).toBe(0)
  })

  it('zeigt bei neuer Version einen Hinweis, der den Dialog öffnet – nur einmal', async () => {
    state.enabled = true
    state.result = { newer: true, latest: '0.9.0' }
    const first = renderHook(() => useStartupUpdateCheck())
    await vi.waitFor(() => expect(useToasts.getState().toasts).toHaveLength(1))
    const toast = useToasts.getState().toasts[0]
    expect(toast.message).toContain('0.9.0')
    toast.action!.run()
    expect(useAbout.getState().open).toBe(true)

    first.unmount()
    renderHook(() => useStartupUpdateCheck())
    await new Promise((r) => setTimeout(r, 0))
    expect(state.calls).toBe(1)
  })

  it('bleibt offline still', async () => {
    state.enabled = true
    state.result = new Error('offline')
    renderHook(() => useStartupUpdateCheck())
    await vi.waitFor(() => expect(state.calls).toBe(1))
    expect(useToasts.getState().toasts).toHaveLength(0)
  })
})
