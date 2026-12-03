import { describe, expect, it } from 'vitest'
import { getRulebooks } from '@/rules/useRulebooks'
import {
  type Sheet,
  armorFromRule,
  averageHp,
  derive,
  newSheet,
  parseDamageType,
  parseDamageTypes,
  pcFieldsFromSheet,
  slotsFor,
  spellFromRule,
  weaponFromRule,
} from './character'

const rule = (id: string) => getRulebooks().de.rules.get(id)!

function bard(): Sheet {
  return {
    ...newSheet({ character_class: 'Barde', level: 5 }),
    abilities: { str: 8, dex: 16, con: 14, int: 12, wis: 10, cha: 18 },
    skills: { perception: 'proficient', persuasion: 'expertise', insight: 'half' },
    armor: { name: 'Beschlagenes Leder', kind: 'light', base: 12, bonus: 0, rule_id: null },
  }
}

describe('Bogen anlegen', () => {
  it('übernimmt Klassenvorgaben und vorhandene Fertigkeiten', () => {
    const s = newSheet({ character_class: 'Kleriker', level: 3, speed: '7,5 m', skills: [{ skill_key: 'medicine', proficiency: 'proficient' }] })
    expect(s.hit_die).toBe('W8')
    expect(s.save_proficiencies).toEqual(['wis', 'cha'])
    expect(s.spell_ability).toBe('wis')
    expect(s.slots?.map((x) => x.max)).toEqual([4, 2])
    expect(s.skills).toEqual({ medicine: 'proficient' })
    expect(s.speed_m).toBe(7.5)
  })

  it('Zauberplätze: Voll-, Halb- und Paktzauber', () => {
    expect(slotsFor('Magier', 20).slots?.map((s) => s.max)).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1])
    expect(slotsFor('Paladin', 1).slots?.map((s) => s.max)).toEqual([2])
    expect(slotsFor('Waldläufer', 9).slots?.map((s) => s.max)).toEqual([4, 3, 2])
    expect(slotsFor('Hexenmeister', 11)).toEqual({ slots: [], pact: { level: 5, max: 3, used: 0 } })
    expect(slotsFor('Kämpfer', 10).slots).toEqual([])
    // verbrauchte Plätze bleiben verbraucht
    expect(slotsFor('Magier', 3, [{ max: 4, used: 3 }]).slots).toEqual([
      { max: 4, used: 3 },
      { max: 2, used: 0 },
    ])
  })

  it('durchschnittliche TP', () => {
    expect(averageHp('W8', 5, 2)).toBe(8 + 4 * 5 + 10) // 38
    expect(averageHp('W12', 1, 3)).toBe(15)
    expect(averageHp(null, 3, 0)).toBeNull()
  })
})

describe('Berechnung', () => {
  it('Modifikatoren, Rettungswürfe, Fertigkeiten, passive Werte', () => {
    const d = derive(bard(), 5) // ÜB +3
    expect(d.pb).toBe(3)
    expect(d.mods).toEqual({ str: -1, dex: 3, con: 2, int: 1, wis: 0, cha: 4 })
    expect(d.saves.dex).toBe(6) // Barde: GES und CHA geübt
    expect(d.saves.str).toBe(-1)
    expect(d.skills.persuasion.bonus).toBe(4 + 6) // Expertise
    expect(d.skills.insight.bonus).toBe(0 + 1) // halbe Übung abgerundet
    expect(d.passive.perception).toBe(13)
    expect(d.initiative).toBe(3)
    expect(d.spellAttack).toBe(7)
    expect(d.spellDc).toBe(15)
  })

  it('Rüstungsklasse nach Rüstungsart, Schild und Formeln', () => {
    const s = bard()
    expect(derive(s, 5).ac).toBe(15) // 12 + 3
    expect(derive({ ...s, armor: { kind: 'medium', base: 14, name: 'Brustplatte', bonus: 1 } }, 5).ac).toBe(17) // 14 + 2 + 1
    expect(derive({ ...s, armor: { kind: 'heavy', base: 18, name: 'Plattenpanzer', bonus: 0 }, shield: true }, 5).ac).toBe(20)
    expect(derive({ ...s, ac_formula: 'barbarian' }, 5).ac).toBe(10 + 3 + 2)
    expect(derive({ ...s, ac_formula: 'monk' }, 5).ac).toBe(13)
    expect(derive({ ...s, ac_override: 21 }, 5)).toMatchObject({ ac: 21, acNote: 'fest eingetragen' })
    expect(derive({ ...s, armor: { kind: 'none', base: 10, bonus: 0, name: null } }, 5).ac).toBe(13)
  })

  it('Waffen: Finesse nimmt das bessere Attribut, Magie zählt doppelt', () => {
    const s: Sheet = {
      ...bard(),
      weapons: [
        { id: 'a', name: 'Rapier', ability: 'finesse', damage: '1W8', damage_type: 'piercing', bonus: 1 },
        { id: 'b', name: 'Streitkolben', ability: 'str', damage: '1W6', damage_type: 'bludgeoning', proficient: false },
        { id: 'c', name: 'Zweitwaffe', ability: 'dex', damage: '1W6', damage_type: 'slashing', add_modifier: false, extra_damage: '+1W4 Feuer' },
      ],
    }
    const [rapier, mace, off] = derive(s, 5).weapons
    expect(rapier.toHit).toBe(3 + 3 + 1)
    expect(rapier.damageText).toBe('1W8 +4 Stich')
    expect(mace.toHit).toBe(-1)
    expect(mace.damageText).toBe('1W6 −1 Wucht')
    expect(off.damageText).toBe('1W6 Hieb +1W4 Feuer')
  })

  it('schreibt die bisherigen SC-Felder', () => {
    const f = pcFieldsFromSheet(bard(), 5)
    expect(f).toMatchObject({ ac: 15, initiative_bonus: 3, passive_perception: 13, save_cha: 7, speed: '9 m' })
    expect(f.skills).toContainEqual({ skill_key: 'persuasion', bonus: 10, proficiency: 'expertise' })
    expect(f.skills.find((s) => s.skill_key === 'insight')).toBeUndefined() // halbe Übung zählt nicht als geübt
  })
})

describe('Schadensarten', () => {
  it('erkennt deutsche Begriffe', () => {
    expect(parseDamageType('8W6 Feuerschaden')).toBe('fire')
    expect(parseDamageType('1W8 Hieb')).toBe('slashing')
    expect(parseDamageType('2W8 nekrotischen Schaden')).toBe('necrotic')
    expect(parseDamageType('Energieschaden')).toBe('force')
    expect(parseDamageType('kein Schaden')).toBeNull()
    expect(parseDamageTypes('Kälte, Feuer; Hieb-, Stich- und Wuchtschaden durch nichtmagische Angriffe')).toEqual(['bludgeoning', 'cold', 'fire', 'piercing', 'slashing'])
  })
})

describe('Übernahme aus dem SRD', () => {
  it('Waffen', () => {
    const club = weaponFromRule(rule('srd521:weapon/club'))
    expect(club).toMatchObject({ name: 'Knüppel', damage: '1W4', damage_type: 'bludgeoning', ability: 'str' })
    const rapier = weaponFromRule(rule('srd521:weapon/rapier'))
    expect(rapier).toMatchObject({ ability: 'finesse', damage: '1W8', damage_type: 'piercing' })
    const bow = weaponFromRule(rule('srd521:weapon/longbow'))
    expect(bow.ability).toBe('dex')
    expect(bow.range).toMatch(/\d/)
  })

  it('Rüstungen', () => {
    expect(armorFromRule(rule('srd521:armor/studded-leather-armor'))).toMatchObject({ kind: 'light', base: 12 })
    expect(armorFromRule(rule('srd521:armor/half-plate-armor'))).toMatchObject({ kind: 'medium', base: 15 })
    expect(armorFromRule(rule('srd521:armor/plate-armor'))).toMatchObject({ kind: 'heavy', base: 18 })
    expect(armorFromRule(rule('srd521:armor/shield'))).toBeNull()
  })

  it('Zauber: Rettungswurf mit Bereich, Angriff, Heilung, Konzentration', () => {
    expect(spellFromRule(rule('srd521:spell/fireball'))).toMatchObject({
      level: 3,
      kind: 'save',
      save_ability: 'dex',
      damage: '8W6',
      damage_type: 'fire',
      half_on_save: true,
      area: { shape: 'sphere', size_m: 6 },
    })
    expect(spellFromRule(rule('srd521:spell/burning-hands')).area).toEqual({ shape: 'cone', size_m: 4.5 })
    expect(spellFromRule(rule('srd521:spell/lightning-bolt')).area).toEqual({ shape: 'line', size_m: 30 })
    expect(spellFromRule(rule('srd521:spell/fire-bolt'))).toMatchObject({ level: 0, kind: 'attack', damage: '1W10', damage_type: 'fire' })
    expect(spellFromRule(rule('srd521:spell/cure-wounds'))).toMatchObject({ kind: 'heal', damage: '2W8' })
    expect(spellFromRule(rule('srd521:spell/bless')).concentration).toBe(true)
    // trifft automatisch: Schaden ohne Wurf
    expect(spellFromRule(rule('srd521:spell/magic-missile'))).toMatchObject({ kind: 'utility', damage_type: 'force' })
    expect(spellFromRule(rule('srd521:spell/magic-missile')).damage).toMatch(/^1W4/)
    expect(spellFromRule(rule('srd521:spell/shield')).damage).toBeNull()
  })
})
