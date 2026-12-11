import { describe, expect, it } from 'vitest'
import { exportUrl } from './adventureExport'

describe('Abenteuer-Export', () => {
  it('Adresse mit zusätzlich gewählten Einträgen', () => {
    expect(exportUrl(4, {})).toBe('/api/adventures/4/export')
    expect(exportUrl(4, { npc: [7, 9], handout: [], random_table: [2] })).toBe('/api/adventures/4/export?npcs=7%2C9&tables=2')
  })
})
