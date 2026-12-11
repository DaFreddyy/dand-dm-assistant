import { describe, expect, it } from 'vitest'
import { deletedLabel } from './trash'

describe('Papierkorb', () => {
  it('heute mit Uhrzeit, sonst mit Datum', () => {
    const now = new Date(2026, 11, 11, 16, 0)
    expect(deletedLabel(new Date(2026, 11, 11, 15, 28).toISOString(), now)).toBe('heute, 15:28')
    expect(deletedLabel(new Date(2026, 11, 5, 15, 28).toISOString(), now)).toBe('5.12.2026, 15:28')
    // ohne Zeitzone = UTC
    const utc = new Date(Date.UTC(2026, 11, 11, 14, 50))
    expect(deletedLabel(utc.toISOString().replace('Z', ''), now)).toBe(deletedLabel(utc.toISOString(), now))
  })
})
