import { describe, expect, it } from 'vitest'
import {
  abilityKey,
  actionsFromNpc,
  actionsFromSheet,
  adjustFor,
  applyAdjust,
  attackNeeded,
  cantripDice,
  damageDice,
  keptD20,
  npcDamageParts,
  npcDefense,
  parseRolled,
  pcDefense,
  resolveTarget,
  saveNeeded,
  splitDice,
} from './actions'
import { newSheet, spellFromRule, weaponFromRule } from './character'
import { getRulebooks } from '@/rules/useRulebooks'

const rule = (id: string) => getRulebooks().de.rules.get(id)!
const noDefense = { ac: 15, saves: { str: 0, dex: 2, con: 1, int: -1, wis: 0, cha: 0 }, resistances: [], immunities: [], vulnerabilities: [] }

describe('Aktionen sammeln', () => {
  it('aus dem SC-Bogen: Waffen mit Bonus, Zauber mit SG, Zaubertricks skaliert, Heilung mit Mod.', () => {
    const sheet = {
      ...newSheet({ character_class: 'Kleriker', level: 5 }),
      abilities: { str: 16, dex: 10, con: 14, int: 10, wis: 16, cha: 10 },
      weapons: [{ ...weaponFromRule(rule('srd521:weapon/longsword')), extra_damage: '+1W6 Feuer' }],
      spells: [
        spellFromRule(rule('srd521:spell/sacred-flame')),
        spellFromRule(rule('srd521:spell/cure-wounds')),
        spellFromRule(rule('srd521:spell/bless')),
        { ...spellFromRule(rule('srd521:spell/fireball')), prepared: false },
      ],
    }
    const actions = actionsFromSheet(sheet, 5)
    // auch Zauber ohne Schaden (Segnen) lassen sich wirken – für Platzverbrauch und Konzentration
    expect(actions.map((a) => a.name)).toEqual(['Langschwert', 'Heilige Flamme', 'Wunden heilen', 'Segnen'])
    expect(actions[3]).toMatchObject({ kind: 'utility', concentration: true, level: 1, parts: [] })
    const sword = actions[0]
    expect(sword).toMatchObject({ kind: 'attack', toHit: 6 })
    expect(sword.parts).toEqual([
      { dice: '1W8+3', type: 'slashing' },
      { dice: '1W6', type: 'fire' },
    ])
    // Heilige Flamme: Zaubertrick 1W8 → 2W8 ab Stufe 5, GES-Rettungswurf gegen SG 8 + 3 + 3
    expect(actions[1]).toMatchObject({ kind: 'save', saveDc: 14, saveAbility: 'dex', level: 0 })
    expect(actions[1].parts[0]).toEqual({ dice: '2W8', type: 'radiant' })
    expect(actions[2]).toMatchObject({ kind: 'heal' })
    expect(actions[2].parts[0].dice).toBe('2W8+3')
  })

  it('aus dem NPC-Stat-Block: Angriffe, Fähigkeiten mit SG, Zusatzschaden', () => {
    const actions = actionsFromNpc([
      { kind: 'attack', name: 'Krummsäbel', to_hit: 4, damage: '5 (1W6+2) Hiebschaden plus 2 (1W4) Hiebschaden, wenn der Angriffswurf im Vorteil war' },
      { kind: 'attack', name: 'Biss', to_hit: 6, damage: '7 (1W8 + 3) Stichschaden plus 7 (2W6) Giftschaden' },
      { kind: 'ability', name: 'Feuerodem', save_dc: 13, save_ability: 'GES', description: 'Jede Kreatur in einem Kegel: 24 (7W6) Feuerschaden, bei Erfolg die Hälfte.' },
      { kind: 'bonus', name: 'Behändes Entkommen', description: 'Rückzug' },
    ])
    expect(actions.map((a) => a.name)).toEqual(['Krummsäbel', 'Biss', 'Feuerodem'])
    expect(actions[0].parts).toEqual([{ dice: '1W6+2', type: 'slashing' }])
    expect(actions[1].parts).toEqual([
      { dice: '1W8+3', type: 'piercing' },
      { dice: '2W6', type: 'poison' },
    ])
    expect(actions[2]).toMatchObject({ kind: 'save', saveDc: 13, saveAbility: 'dex', halfOnSave: true })
    expect(actions[2].parts).toEqual([{ dice: '7W6', type: 'fire' }])
    expect(npcDamageParts('9 (2d6 + 2) slashing damage')).toEqual([{ dice: '2W6+2', type: 'slashing' }])
  })

  it('Hilfen: Attribute, Zaubertricks, Würfeleingabe, Würfel teilen', () => {
    expect(abilityKey('GES')).toBe('dex')
    expect(abilityKey('Weisheit')).toBe('wis')
    expect(abilityKey('Strength')).toBe('str')
    expect(cantripDice('1W10', 11)).toBe('3W10')
    expect(cantripDice('1W10', 4)).toBe('1W10')
    expect(parseRolled('4+6')).toBe(10)
    expect(parseRolled('4 6 2')).toBe(12)
    expect(parseRolled('x')).toBeNull()
    expect(splitDice('2W6+3')).toEqual({ dice: '2W6', bonus: 3 })
    expect(damageDice('1W8+3', true)).toBe('2W8+3')
  })
})

describe('Ziele', () => {
  it('Verteidigung von SC und NPC', () => {
    const pc = pcDefense({ ac: 16, save_dex: 5, sheet: { ...newSheet({ character_class: 'Barbar', level: 1 }), resistances: ['fire'] } })
    expect(pc).toMatchObject({ ac: 16, resistances: ['fire'] })
    expect(pc.saves.dex).toBe(5)
    const npc = npcDefense({ ac: 13, dex_score: 14, wis_score: 8, damage_immunities: ['poison'], template_details: { saves: { wis: 3 } } })
    expect(npc.saves).toMatchObject({ dex: 2, wis: 3, str: null })
    expect(npc.immunities).toEqual(['poison'])
  })
})

describe('Würfe', () => {
  it('nötiges Ergebnis', () => {
    expect(attackNeeded(5, 15)).toBe(10)
    expect(attackNeeded(10, 8)).toBe(2) // die 1 verfehlt immer
    expect(attackNeeded(2, 25)).toBe(20) // die 20 trifft immer
    expect(saveNeeded(3, 14)).toBe(11)
  })

  it('Vorteil und Nachteil', () => {
    expect(keptD20([7, 15], 'advantage')).toBe(15)
    expect(keptD20([7, 15], 'disadvantage')).toBe(7)
    expect(keptD20([null, 12], 'advantage')).toBe(12)
    expect(keptD20([0, 21], 'normal')).toBeNull()
  })

  it('Angriff: Treffer, Krit, natürliche 1', () => {
    const action = { kind: 'attack' as const, toHit: 5, saveDc: null, saveAbility: null, halfOnSave: false }
    const rolls = [{ part: { dice: '1W8+3', type: 'slashing' as const }, rolled: 6 }]
    expect(resolveTarget({ action, defense: noDefense, d20: 12, rolls })).toMatchObject({ status: 'hit', total: 9, note: '12 + 5 = 17 gegen RK 15 → Treffer' })
    expect(resolveTarget({ action, defense: noDefense, d20: 9, rolls })).toMatchObject({ status: 'miss', total: 0 })
    // Krit: Fred trägt die Augen beider Würfel ein (z. B. 6+5), Bonus einfach
    expect(resolveTarget({ action, defense: noDefense, d20: 20, rolls: [{ ...rolls[0], rolled: 11 }] })).toMatchObject({ status: 'crit', total: 14 })
    expect(resolveTarget({ action, defense: { ...noDefense, ac: 3 }, d20: 1, rolls })).toMatchObject({ status: 'miss' })
    expect(resolveTarget({ action, defense: noDefense, d20: null, rolls })).toMatchObject({ status: 'pending' })
  })

  it('Rettungswurf: halber Schaden bei Erfolg (abgerundet), keine Automatik bei 20', () => {
    const action = { kind: 'save' as const, toHit: null, saveDc: 15, saveAbility: 'dex' as const, halfOnSave: true }
    const rolls = [{ part: { dice: '8W6', type: 'fire' as const }, rolled: 27 }]
    expect(resolveTarget({ action, defense: noDefense, d20: 13, rolls })).toMatchObject({ status: 'saved', total: 13, note: '13 + 2 = 15 gegen SG 15 → geschafft' })
    expect(resolveTarget({ action, defense: noDefense, d20: 12, rolls })).toMatchObject({ status: 'failed', total: 27 })
    const noHalf = { ...action, halfOnSave: false }
    expect(resolveTarget({ action: noHalf, defense: noDefense, d20: 19, rolls }).total).toBe(0)
  })

  it('Resistenzen automatisch, je Ziel überschreibbar', () => {
    const def = { ...noDefense, resistances: ['fire' as const], immunities: ['poison' as const], vulnerabilities: ['cold' as const] }
    expect(adjustFor('fire', def)).toBe('resistant')
    expect(adjustFor('poison', def)).toBe('immune')
    expect(adjustFor('cold', def)).toBe('vulnerable')
    expect(adjustFor(null, def)).toBe('normal')
    expect(adjustFor('fire', { ...def, vulnerabilities: ['fire'] })).toBe('both')
    expect(applyAdjust(7, 'resistant')).toBe(3)
    expect(applyAdjust(7, 'both')).toBe(6)
    expect(applyAdjust(7, 'vulnerable')).toBe(14)

    const action = { kind: 'auto' as const, toHit: null, saveDc: null, saveAbility: null, halfOnSave: false }
    const rolls = [
      { part: { dice: '1W8+3', type: 'fire' as const }, rolled: 6 },
      { part: { dice: '2W6', type: 'poison' as const }, rolled: 7 },
    ]
    const out = resolveTarget({ action, defense: def, d20: null, rolls })
    expect(out.parts.map((p) => p.final)).toEqual([4, 0])
    expect(out.total).toBe(4)
    // DM stellt um: Resistenz gilt hier nicht (z. B. magische Waffe gegen besondere Kreatur)
    expect(resolveTarget({ action, defense: def, d20: null, rolls, adjust: { fire: 'normal' } }).total).toBe(9)
  })

  it('Heilung ignoriert Resistenzen', () => {
    const action = { kind: 'heal' as const, toHit: null, saveDc: null, saveAbility: null, halfOnSave: false }
    const out = resolveTarget({ action, defense: noDefense, d20: null, rolls: [{ part: { dice: '2W8+3', type: null }, rolled: 9 }] })
    expect(out).toMatchObject({ status: 'heal', total: 12 })
  })
})

describe('Karte', () => {
  it('Reichweite lesen', async () => {
    const { parseRange } = await import('./actions')
    expect(parseRange('45 Meter')).toEqual({ normal: 45, long: null })
    expect(parseRange('Reichweite 24/96 m')).toEqual({ normal: 24, long: 96 })
    expect(parseRange('1,5 m')).toEqual({ normal: 1.5, long: null })
    expect(parseRange('Berührung')).toEqual({ normal: 1.5, long: null })
    expect(parseRange('Selbst (Kegel, 4,5 m)')).toBeNull()
  })

  it('Deckung erhöht RK und GES-Rettung', async () => {
    const { withCover } = await import('./actions')
    const d = withCover(noDefense, 'half')
    expect(d.ac).toBe(17)
    expect(d.saves.dex).toBe(4)
    expect(d.saves.wis).toBe(0)
    expect(withCover(noDefense, 'three_quarters').ac).toBe(20)
  })
})

describe('Ressourcen', () => {
  it('begrenzte NPC-Fähigkeiten erkennen', async () => {
    const { usesOf } = await import('./actions')
    expect(usesOf('Feuerodem (Aufladung 5–6)')).toEqual({ kind: 'recharge', min: 5 })
    expect(usesOf('Netz (Aufladung 6)')).toEqual({ kind: 'recharge', min: 6 })
    expect(usesOf('Verderben (3/Tag)')).toEqual({ kind: 'per_day', max: 3 })
    expect(usesOf('Biss')).toBeNull()
    const [breath] = actionsFromNpc([{ kind: 'ability', name: 'Heilende Berührung (3/Tag)', description: 'Eine Kreatur erhält 11 (2W8 + 2) Trefferpunkte zurück.' }])
    expect(breath.uses).toEqual({ kind: 'per_day', max: 3 })
  })

  it('Hochstufen aus der Zauberkarte', async () => {
    const { upcastDice, upcastFromRule } = await import('./actions')
    const fireball = upcastFromRule(rule('srd521:spell/fireball').details)
    expect(fireball?.perLevel).toBe('1W6')
    expect(upcastDice('8W6', '1W6', 2)).toBe('10W6')
    expect(upcastDice('2W8+3', '2W8', 1)).toBe('4W8+3')
    expect(upcastDice('3W10', '1W6', 1)).toBe('3W10+1W6')
    expect(upcastFromRule(rule('srd521:spell/cure-wounds').details)?.perLevel).toBe('2W8')
    const bane = upcastFromRule(rule('srd521:spell/bane').details)
    expect(bane?.perLevel).toBeNull()
    expect(bane?.note).toContain('weitere Kreatur')
  })

  it('Zauberplätze wählen und verbrauchen', async () => {
    const { slotOptions, spendSlot } = await import('./actions')
    const sheet = { slots: [{ max: 4, used: 4 }, { max: 3, used: 1 }, { max: 2, used: 0 }], pact: { level: 2, max: 2, used: 1 } }
    const opts = slotOptions(sheet, 2)
    expect(opts.map((o) => [o.choice, o.free])).toEqual([
      [{ kind: 'slot', level: 2 }, 2],
      [{ kind: 'slot', level: 3 }, 2],
      [{ kind: 'pact', level: 2 }, 1],
    ])
    expect(spendSlot(sheet, { kind: 'slot', level: 3 }).slots[2]).toEqual({ max: 2, used: 1 })
    expect(spendSlot(sheet, { kind: 'pact', level: 2 }).pact).toEqual({ level: 2, max: 2, used: 2 })
    expect(spendSlot(sheet, { kind: 'none' })).toBe(sheet)
  })
})

describe('Mehrere Geschosse und Strahlen', () => {
  it('erkennt die drei SRD-Zauber aus dem Text und andere nicht', async () => {
    const { projectilesOf } = await import('./actions')
    const of = (id: string) => projectilesOf(rule(id).titel, rule(id).details)
    expect(of('srd521:spell/magic-missile')).toEqual({ count: 3, perLevel: 1, noun: 'Wurfpfeil', cantrip: false })
    expect(of('srd521:spell/scorching-ray')).toEqual({ count: 3, perLevel: 1, noun: 'Strahl', cantrip: false })
    expect(of('srd521:spell/eldritch-blast')).toEqual({ count: 1, perLevel: 0, noun: 'Strahl', cantrip: true })
    expect(of('srd521:spell/ray-of-frost')).toBeNull()
    expect(of('srd521:spell/fireball')).toBeNull()
    expect(of('srd521:spell/disintegrate')).toBeNull()
    // eigener Eintrag ohne Regeltext: am Namen
    expect(projectilesOf('Magic Missile', null)).toMatchObject({ count: 3, perLevel: 1 })
  })

  it('Bogen: Strahlen nach Stufe statt mehr Würfel, Magisches Geschoss auch aus alten Importen', async () => {
    const sheet = {
      ...newSheet({ character_class: 'Hexenmeister', level: 5 }),
      abilities: { str: 8, dex: 14, con: 14, int: 10, wis: 10, cha: 18 },
      spells: [
        spellFromRule(rule('srd521:spell/eldritch-blast')),
        { id: 'mm', name: 'Magisches Geschoss', level: 1, kind: 'utility' as const, rule_id: 'srd521:spell/magic-missile', prepared: true },
      ],
    }
    const text = (id: string) => rule(id).details
    const [blast, missile] = actionsFromSheet(sheet, 5, text)
    expect(blast).toMatchObject({ kind: 'attack', projectiles: { count: 2, perLevel: 0, noun: 'Strahl' } })
    expect(blast.parts[0]).toEqual({ dice: '1W10', type: 'force' })
    expect(missile).toMatchObject({ kind: 'auto', projectiles: { count: 3, perLevel: 1 } })
    expect(missile.parts[0]).toEqual({ dice: '1W4+1', type: 'force' })
  })

  it('verteilt und rechnet je Treffer (Resistenz je Geschoss abgerundet)', async () => {
    const { distribute, resolveShots } = await import('./actions')
    expect(distribute(3, [5])).toEqual({ 5: 3 })
    expect(distribute(4, [5, 6, 7])).toEqual({ 5: 2, 6: 1, 7: 1 })
    const missile = { kind: 'auto' as const, toHit: null, saveDc: null, saveAbility: null, halfOnSave: false, parts: [{ dice: '1W4+1', type: 'force' as const }] }
    const res = { ...noDefense, resistances: ['force' as const] }
    // 3 Geschosse à 1W4+1 mit 1, 2, 4 → 2, 3, 5; resistent → 1, 1, 2 = 4 (nicht ⌊10/2⌋ = 5)
    const out = resolveShots({ action: missile, defense: res, shots: [1, 2, 4].map((r) => ({ d20: null, rolled: r, critRolled: null })) })
    expect(out.hits).toEqual([1, 1, 2])
    expect(out.total).toBe(4)
    expect(out.pending).toBe(false)
    const ray = { ...missile, kind: 'attack' as const, toHit: 7, parts: [{ dice: '2W6', type: 'fire' as const }] }
    const rays = resolveShots({
      action: ray,
      defense: noDefense,
      shots: [
        { d20: 12, rolled: 7, critRolled: null }, // Treffer
        { d20: 3, rolled: null, critRolled: null }, // daneben – braucht keinen Schaden
        { d20: 20, rolled: 8, critRolled: 5 }, // Krit
      ],
    })
    expect(rays.shots.map((s) => s.status)).toEqual(['hit', 'miss', 'crit'])
    expect(rays.hits).toEqual([7, 13])
    expect(rays.pending).toBe(false)
    expect(resolveShots({ action: ray, defense: noDefense, shots: [{ d20: 15, rolled: null, critRolled: null }] }).pending).toBe(true)
  })
})

describe('Rettungswurf im Treffer', () => {
  it('Formen erkennen', async () => {
    const { riderOf } = await import('./actions')
    expect(riderOf('4 (1W4+2) Hiebschaden. Wenn das Ziel eine Kreatur ist, erleidet es den folgenden Effekt: Konstitutionsrettungswurf: SG 10. Misserfolg: Das Ziel ist bis zum Ende seines nächsten Zugs gelähmt')).toEqual({
      ability: 'con',
      dc: 10,
      failText: 'Das Ziel ist bis zum Ende seines nächsten Zugs gelähmt',
      conditions: ['srd521:condition/paralyzed'],
      parts: [],
      halfOnSave: false,
    })
    expect(riderOf('7 (1W8 + 3) Stichschaden. Ist das Ziel eine Kreatur, muss es einen Konstitutionsrettungswurf (SG 11) bestehen, oder es ist eine Minute lang vergiftet.')).toMatchObject({ ability: 'con', dc: 11, conditions: ['srd521:condition/poisoned'] })
    expect(riderOf('Constitution Saving Throw: DC 12. Failure: The target has the Poisoned condition. Success: nothing')).toMatchObject({ ability: 'con', dc: 12, failText: 'The target has the Poisoned condition.' })
    expect(riderOf('4 (1d4 + 2) Slashing damage. If the target is a creature, it is subjected to the following effect. DC 10. The target has the Paralyzed condition until the end of its next turn')).toMatchObject({ ability: null, dc: 10, conditions: ['srd521:condition/paralyzed'] })
    // „Misserfolg um mindestens 5“ gehört nicht zum ersten Misserfolg
    expect(riderOf('Konstitutionsrettungswurf: SG 12. Misserfolg: Das Ziel ist vergiftet. Misserfolg um mindestens 5: Das Ziel ist bewusstlos.')!.conditions).toEqual(['srd521:condition/poisoned'])
    // Effekt erst nach einer langen Rast: kein Sofort-Rettungswurf
    expect(riderOf('12 Stichschaden, und das Ziel ist vergiftet. Wann immer das vergiftete Ziel eine lange Rast beendet, erleidet es den folgenden Effekt: Konstitutionsrettungswurf: SG 15. Misserfolg: …')).toBeNull()
    expect(riderOf('5 (1W6+2) Hiebschaden')).toBeNull()
  })

  it('Schaden bei Misserfolg, halb bei Erfolg; gehört nicht zum Trefferschaden', () => {
    const [bite, sting] = actionsFromNpc([
      { kind: 'attack', name: 'Biss', to_hit: 5, damage: '7 (1W8+3) Stichschaden, und das Ziel muss einen Konstitutionsrettungswurf (SG 11) bestehen, oder es erleidet 9 (2W8) Giftschaden, bei Erfolg die Hälfte.' },
      { kind: 'attack', name: 'Stachel', to_hit: 4, damage: '4 (1W6+1) Stichschaden. Konstitutionsrettungswurf: SG 12. Misserfolg: 7 (2W6) Giftschaden, und das Ziel ist vergiftet. Erfolg: Halber Schaden.' },
    ])
    expect(bite.parts).toEqual([{ dice: '1W8+3', type: 'piercing' }])
    expect(bite.rider).toMatchObject({ dc: 11, parts: [{ dice: '2W8', type: 'poison' }], halfOnSave: true, failText: 'es erleidet 9 (2W8) Giftschaden' })
    expect(sting.parts).toEqual([{ dice: '1W6+1', type: 'piercing' }])
    expect(sting.rider).toMatchObject({ dc: 12, parts: [{ dice: '2W6', type: 'poison' }], halfOnSave: true, conditions: ['srd521:condition/poisoned'] })
  })

  it('riderState: Schaden voll, halb oder keiner, Resistenz zählt', async () => {
    const { riderState, riderOf } = await import('./actions')
    const rider = riderOf('Konstitutionsrettungswurf: SG 12. Misserfolg: 7 (2W6) Giftschaden. Erfolg: Halber Schaden.')!
    const defense = { ac: 12, saves: { str: 0, dex: 0, con: 2, int: 0, wis: 0, cha: 0 }, resistances: ['poison'], immunities: [], vulnerabilities: [] } as never
    expect(riderState(rider, true, 3, defense, [], [], [null])!.damage).toMatchObject({ needed: true, pending: true })
    expect(riderState(rider, true, 3, defense, [], [], [9])!.damage.total).toBe(4)
    expect(riderState(rider, true, 15, defense, [], [], [9])!.damage.total).toBe(2)
    expect(riderState(rider, false, 3, defense, [], [], [9])).toBeNull()
  })

  it('NPC-Angriff: Zustand nur bei misslungenem Rettungswurf, direkter Zustand bleibt beim Treffer', () => {
    const [claw, bite] = actionsFromNpc([
      { kind: 'attack', name: 'Klauen', to_hit: 4, damage: '4 (1W4+2) Hiebschaden. Wenn das Ziel eine Kreatur ist, erleidet es den folgenden Effekt: Konstitutionsrettungswurf: SG 10. Misserfolg: Das Ziel ist bis zum Ende seines nächsten Zugs gelähmt' },
      { kind: 'attack', name: 'Biss', to_hit: 6, damage: '12 (2W8+3) Stichschaden, und das Ziel ist vergiftet. Wann immer das vergiftete Ziel eine lange Rast beendet, erleidet es den folgenden Effekt: Konstitutionsrettungswurf: SG 15. Misserfolg: …' },
    ])
    expect(claw.conditions).toEqual([])
    expect(claw.rider).toMatchObject({ ability: 'con', dc: 10, conditions: ['srd521:condition/paralyzed'] })
    expect(bite.rider).toBeNull()
    expect(bite.conditions).toEqual(['srd521:condition/poisoned'])
  })
})

describe('Kettenblitz', () => {
  it('Sprünge aus dem Zaubertext', async () => {
    const { chainOf } = await import('./actions')
    expect(chainOf('Du schleuderst einen Blitz auf ein Ziel in Reichweite, das du sehen kannst. Dann springen drei Blitze von diesem Ziel auf bis zu drei weitere Ziele deiner Wahl über, die sich im Abstand von bis zu neun Metern vom ersten Ziel befinden müssen. … ***Verwenden von Zauberplätzen höheren Grades:*** Für jeden Zauberplatzgrad über dem 6. springt ein zusätzlicher Blitz')).toEqual({ count: 3, radius_m: 9, perLevel: true })
    expect(chainOf('Three bolts then leap from that target to as many as three other targets of your choice, each of which must be within 30 feet of the first target.')).toEqual({ count: 3, radius_m: 9, perLevel: false })
    expect(chainOf('Ein Blitz trifft ein Ziel.')).toBeNull()
  })

  it('Ziele im Umkreis, Gegenseite zuerst', async () => {
    const { chainTargets } = await import('./actions')
    const t = (id: number, kind: string, col: number | null) => ({ id, kind, col, row: col === null ? null : 0 })
    const actor = t(1, 'pc', 0)
    const first = t(2, 'npc', 10)
    const all = [actor, first, t(3, 'pc', 11), t(4, 'npc', 13), t(5, 'npc', 20), t(6, 'npc', null), t(7, 'npc', 12)]
    const picked = chainTargets(first, all, actor, { count: 2, radius_m: 9 }, (a, b) => Math.abs(a.col! - b.col!) * 1.5)
    expect(picked.map((c) => c.id)).toEqual([7, 4])
  })
})
