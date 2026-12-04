import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat } from '@/api/combat'
import type { GameMap } from '@/api/world'
import { addRoom, emptyLayout } from '@/lib/mapkit/edit'
import { useAutoVision } from './useAutoVision'

const mutate = vi.fn()
vi.mock('@/api/world', () => ({ useMapEditing: () => ({ revealCells: { mutate } }) }))

const layout = addRoom(emptyLayout(8, 8, 'grass'), { col: 4, row: 0 }, { col: 7, row: 3 }, null)
const map = (over: Partial<GameMap> = {}) => ({ id: 1, fog_enabled: true, vision_auto: true, has_layout: true, reveals: [], ...over }) as unknown as GameMap
const combat = (cells: { col: number; row: number }[]) =>
  ({ id: 1, combatants: cells.map((c, i) => ({ id: i + 1, kind: 'pc', size: 'medium', ...c })) }) as unknown as Combat

beforeEach(() => {
  vi.useFakeTimers()
  mutate.mockClear()
})
afterEach(() => vi.useRealTimers())

describe('useAutoVision', () => {
  it('deckt auf, was die SC sehen – nicht hinter Wänden', () => {
    renderHook(() => useAutoVision(map(), layout, combat([{ col: 0, row: 6 }])))
    vi.advanceTimersByTime(300)
    expect(mutate).toHaveBeenCalledTimes(1)
    const { cells, cols, rows } = mutate.mock.calls[0][0]
    expect([cols, rows]).toEqual([8, 8])
    const has = (c: number, r: number) => cells.some(([x, y]: [number, number]) => x === c && y === r)
    expect(has(0, 0)).toBe(true)
    expect(has(5, 1)).toBe(false) // im geschlossenen Raum
  })

  it('aus, ohne Nebel oder ohne SC: nichts', () => {
    renderHook(() => useAutoVision(map({ vision_auto: false }), layout, combat([{ col: 0, row: 6 }])))
    renderHook(() => useAutoVision(map({ fog_enabled: false }), layout, combat([{ col: 0, row: 6 }])))
    renderHook(() => useAutoVision(map(), layout, combat([])))
    vi.advanceTimersByTime(300)
    expect(mutate).not.toHaveBeenCalled()
  })

  it('schon Aufgedecktes wird nicht erneut geschickt', () => {
    renderHook(() => useAutoVision(map({ reveals: [{ id: 1, x1: 0, y1: 0, x2: 1, y2: 1 }] as never }), layout, combat([{ col: 0, row: 6 }])))
    vi.advanceTimersByTime(300)
    expect(mutate).not.toHaveBeenCalled()
  })
})
