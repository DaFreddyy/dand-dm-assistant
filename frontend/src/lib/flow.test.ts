import { describe, expect, it } from 'vitest'
import { layoutFlow } from './flow'

describe('Szenenablauf-Layout', () => {
  it('legt Verzweigungen in Spalten', () => {
    const { positions } = layoutFlow([
      { id: 1, targets: [2, 3] },
      { id: 2, targets: [4] },
      { id: 3, targets: [4] },
      { id: 4, targets: [] },
      { id: 5, targets: [] }, // unverbunden
    ])
    expect(positions.get(1)).toEqual({ col: 0, row: 0 })
    expect(positions.get(5)).toEqual({ col: 0, row: 1 })
    expect([positions.get(2)?.col, positions.get(3)?.col]).toEqual([1, 1])
    expect(positions.get(4)?.col).toBe(2)
  })

  it('übersteht Schleifen', () => {
    const { positions } = layoutFlow([
      { id: 1, targets: [2] },
      { id: 2, targets: [1] },
    ])
    expect(positions.size).toBe(2)
  })
})
