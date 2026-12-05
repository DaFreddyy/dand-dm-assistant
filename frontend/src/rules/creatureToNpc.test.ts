import { describe, expect, it } from 'vitest'
import { creatureToNpc, sizeFromType } from './creatureToNpc'
import { getRulebooks } from './useRulebooks'

const creature = (lang: 'de' | 'en', id: string) => getRulebooks()[lang].rules.get(id)!

describe('Kreatur → NPC', () => {
  it('übernimmt Werte und Aktionen (DE)', () => {
    const npc = creatureToNpc(creature('de', 'srd521:monster/goblin-warrior'), 'de')
    expect(npc).toMatchObject({
      name: 'Goblinkrieger',
      title: 'Kleines Feenwesen (Goblinoide), chaotisch neutral',
      is_generic: true,
      ac: 15,
      hp_max: 10,
      speed: '9 m',
      str_score: 8,
      dex_score: 15,
      cha_score: 8,
      challenge: '1/4',
    })
    expect(npc.key_bonuses).toContain('Fertigkeiten Heimlichkeit +6')
    expect(npc.key_bonuses).toContain('Initiative +2 (12)')
    expect(npc.dm_notes).toContain('[[regel:srd521:monster/goblin-warrior|Goblinkrieger]]')
    expect(npc.actions).toEqual([
      {
        kind: 'attack',
        name: 'Krummsäbel',
        to_hit: 4,
        damage: '5 (1W6+2) Hiebschaden plus 2 (1W4) Hiebschaden, wenn der Angriffswurf im Vorteil war',
        description: 'Nahkampfangriffswurf, Reichweite 1,5 m',
      },
      expect.objectContaining({ kind: 'attack', name: 'Kurzbogen', to_hit: 4 }),
      { kind: 'bonus', name: 'Behändes Entkommen', description: 'Der Goblin führt die Rückzug- oder Verstecken-Aktion aus.' },
    ])
  })

  it('Rettungswürfe, Merkmale und legendäre Aktionen (Aboleth, DE + EN)', () => {
    for (const lang of ['de', 'en'] as const) {
      const npc = creatureToNpc(creature(lang, 'srd521:monster/aboleth'), lang)
      const kinds = new Set(npc.actions!.map((a) => a.kind))
      expect(kinds).toEqual(new Set(['ability', 'attack', 'legendary']))
      const saves = npc.actions!.filter((a) => a.save_dc != null)
      expect(saves.map((a) => a.save_ability)).toEqual(['INT', 'WEI'])
      const legendary = npc.actions!.filter((a) => a.kind === 'legendary')
      expect(legendary).toHaveLength(3)
      expect(legendary[0].description).toMatch(/^3 \(4/)
      expect(npc.ac).toBe(17)
      expect(npc.hp_max).toBe(150)
    }
  })

  it('alle Kreaturen lassen sich übernehmen', () => {
    for (const lang of ['de', 'en'] as const) {
      for (const rule of getRulebooks()[lang].rules.values()) {
        if (rule.kategorie !== 'kreatur') continue
        const npc = creatureToNpc(rule, lang)
        expect(npc.name.length).toBeGreaterThan(0)
        expect(npc.ac, rule.id).toBeGreaterThan(0)
        expect(npc.actions!.length, rule.id).toBeGreaterThan(0)
        for (const a of npc.actions!) {
          expect(a.name.length, rule.id).toBeGreaterThan(0)
          if (a.save_dc != null) expect(a.save_ability, `${rule.id} ${a.name}`).toBeTruthy()
        }
      }
    }
  })
})

describe('sizeFromType', () => {
  it('Resistenzen und Immunitäten strukturiert, Zustandsimmunitäten bleiben Text', () => {
    const air = creatureToNpc(creature('de', 'srd521:monster/air-elemental'), 'de')
    expect(air.damage_resistances).toEqual(['bludgeoning', 'lightning', 'piercing', 'slashing'])
    expect(air.damage_immunities).toEqual(['poison', 'thunder'])
    expect(air.key_bonuses).not.toContain('Resistenzen')
    expect(air.key_bonuses).toContain('Zustandsimmunitäten Bewusstlos')
    const dragon = creatureToNpc(creature('en', 'srd521:monster/adult-red-dragon'), 'en')
    expect(dragon.damage_immunities).toEqual(['fire'])
  })

  it('liest die Größe aus dem Kreaturtyp (de/en)', () => {
    expect(sizeFromType('Mittelgroßer Humanoide')).toBe('medium')
    expect(sizeFromType('Mittelgroß Humanoide')).toBe('medium')
    expect(sizeFromType('Großer Riese')).toBe('large')
    expect(sizeFromType('Riesiger Drache (Chromatisch)')).toBe('huge')
    expect(sizeFromType('Winziges Tier')).toBe('tiny')
    expect(sizeFromType('Gigantische Monstrosität')).toBe('gargantuan')
    expect(sizeFromType('Kleiner Humanoide (Goblinoide)')).toBe('small')
    expect(sizeFromType('Medium or Small Humanoid')).toBe('medium')
    expect(sizeFromType('Large Giant')).toBe('large')
    // Wahl zwischen zwei Größen (SRD-Humanoide): Mittelgroß, auch wenn „Klein“ zuerst steht
    expect(sizeFromType('Kleiner oder mittelgroßer Humanoide, neutral')).toBe('medium')
    expect(sizeFromType('Small or Medium Humanoid')).toBe('medium')
    expect(sizeFromType('Mittelgroßer Schwarm winziger Tiere')).toBe('medium')
    expect(sizeFromType('Schwarm')).toBeNull()
    expect(sizeFromType(null)).toBeNull()
  })
})
