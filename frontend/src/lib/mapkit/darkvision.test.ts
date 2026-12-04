import { describe, expect, it } from 'vitest'
import { speciesDarkvision } from './darkvision'

describe('Dunkelsicht der Spezies', () => {
  it('aus dem Regelwerk', () => {
    expect(speciesDarkvision('Zwerg')).toBe(36)
    expect(speciesDarkvision('Elf (Waldelf)')).toBe(18)
    expect(speciesDarkvision('Dwarf')).toBe(36)
    expect(speciesDarkvision('Mensch')).toBe(0)
    expect(speciesDarkvision(null)).toBe(0)
  })
})
