import { describe, expect, it } from 'vitest'
import type { NPC } from '@/api/entities'
import { applyTemplatePatch, ownStats } from '@/api/statTemplates'
import { templateSummary } from './templates'

describe('Vorlagen', () => {
  it('fasst Werte zusammen', () => {
    expect(templateSummary({ challenge: '1/8', ac: 12, hp_max: 11 })).toBe('HG 1/8 · RK 12 · TP 11')
    expect(templateSummary({ challenge: null, ac: null, hp_max: 7 })).toBe('TP 7')
  })

  it('Anwenden leert eigene Werte, Rückgängig stellt nur eigene wieder her', () => {
    const patch = applyTemplatePatch(3)
    expect(patch.template_id).toBe(3)
    expect(patch.hp_max).toBeNull()
    expect(patch.actions).toBeNull()

    const npc = {
      id: 1,
      template_id: 2,
      inherited: ['ac', 'actions'],
      ac: 12,
      hp_max: 30,
      actions: [{ kind: 'attack', name: 'Säbel' }],
    } as unknown as NPC
    const before = ownStats(npc)
    expect(before.template_id).toBe(2)
    expect(before.ac).toBeNull() // war geerbt
    expect(before.hp_max).toBe(30) // eigener Wert
    expect(before.actions).toBeNull()
  })
})
