import { describe, expect, it } from 'vitest'
import { creatureToNpc } from '@/rules/creatureToNpc'
import { getRulebooks } from '@/rules/useRulebooks'
import { npcActions } from '@/components/combat/useCombatEntities'
import { usesOf } from './actions'
import { mergeSpellLists, parseSpellcasting, spellActions, spellFinder } from './npcSpells'

const books = getRulebooks()
const find = spellFinder([books.de.rules.values(), books.en.rules.values()], (id) => books.de.rules.get(id))

describe('NPC-Zauberwirken', () => {
  it('SRD-Magier (de): Gruppen, SG, feste Version', () => {
    const npc = creatureToNpc(books.de.rules.get('srd521:monster/mage')!, 'de')
    const casting = npc.actions!.find((a) => a.name === 'Zauberwirken')!
    const sc = parseSpellcasting(casting.description)!
    expect(sc.dc).toBe(14)
    expect(sc.groups.map((g) => g.kind + ('n' in g ? g.n : ''))).toEqual(['at_will', 'per_day2', 'per_day1'])
    expect(sc.groups[1].spells).toEqual([
      { name: 'Feuerball', castLevel: 4 },
      { name: 'Unsichtbarkeit', castLevel: null },
    ])
    const acts = spellActions(sc, 'z:0', find)
    const fireball = acts.find((a) => a.name.startsWith('Feuerball'))!
    expect(fireball).toMatchObject({ name: 'Feuerball (Grad 4) (2/Tag)', kind: 'save', saveDc: 14, saveAbility: 'dex', uses: { kind: 'per_day', max: 2 }, castLevel: 4 })
    expect(fireball.parts[0]).toEqual({ dice: '9W6', type: 'fire' })
    expect(acts.find((a) => a.name.startsWith('Kältekegel'))).toMatchObject({ uses: { max: 1 }, kind: 'save' })
    expect(acts.find((a) => a.name === 'Licht')).toMatchObject({ kind: 'utility', uses: null })
  })

  it('SRD-Magier (en) und die Aktionen im Kampf', () => {
    const npc = creatureToNpc(books.en.rules.get('srd521:monster/mage')!, 'en')
    const acts = npcActions(npc.actions!)
    expect(acts.find((a) => a.name.startsWith('Fireball'))).toMatchObject({ saveDc: 14, uses: { max: 2 } })
    expect(acts.find((a) => a.name.startsWith('Cone of Cold'))!.parts[0].dice).toBe('8W8')
    // „Nebelschritt (3/Day)“ zählt mit
    expect(acts.find((a) => a.name.startsWith('Misty Step'))?.uses).toEqual({ kind: 'per_day', max: 3 })
  })

  it('ältere Stat-Blöcke mit Zauberplätzen', () => {
    const sc = parseSpellcasting(
      'Der Kultführer ist ein Zauberwirker der 6. Stufe (Zauberrettungswurf-SG 13, +5 auf Treffer mit Zauberangriffen).\nZaubertricks (beliebig oft): Heilige Flamme, Licht\n1. Grad (4 Plätze): Befehl, Wunden heilen\n3. Grad (2 Plätze): Schutzgeister',
    )!
    expect(sc).toMatchObject({ dc: 13, toHit: 5 })
    expect(sc.groups.map((g) => g.kind)).toEqual(['at_will', 'slots', 'slots'])
    const acts = spellActions(sc, 'z:0', find)
    expect(acts.find((a) => a.name === 'Wunden heilen')).toMatchObject({ kind: 'heal', slotPool: [{ level: 1, max: 4 }, { level: 3, max: 2 }] })
    expect(acts.find((a) => a.name === 'Heilige Flamme')).toMatchObject({ kind: 'save', saveDc: 13, slotPool: undefined })
    const en = parseSpellcasting('spell save DC 15, +7 to hit with spell attacks\n1st level (4 slots): magic missile, shield\n2nd level (3 slots): scorching ray')!
    expect(en.groups).toHaveLength(2)
    expect(spellActions(en, 'z', find).find((a) => a.name === 'scorching ray')).toMatchObject({ kind: 'attack', toHit: 7 })
  })

  it('alte Importe: abgespaltene Listen wieder anhängen, „3-mal täglich“ zählt', () => {
    const merged = mergeSpellLists([
      { name: 'Zauberwirken', description: 'Der Magier wirkt … (Zauberrettungswurf-SG 14):' },
      { name: 'Beliebig oft:', description: 'Licht, Magierhand' },
      { name: 'Je 1-mal täglich:', description: 'Fliegen' },
      { name: 'Stab', description: 'Nahkampf' },
    ])
    expect(merged.map((a) => a.name)).toEqual(['Zauberwirken', 'Stab'])
    expect(parseSpellcasting(merged[0].description)!.groups).toHaveLength(2)
    expect(usesOf('Nebelschritt (3-mal täglich)')).toEqual({ kind: 'per_day', max: 3 })
  })
})
