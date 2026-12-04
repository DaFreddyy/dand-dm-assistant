import { describe, expect, it } from 'vitest'
import { getRulebooks } from '@/rules/useRulebooks'
import { conditionImmunitiesFromBonuses, conditionLabel, conditionsInText, sizeAllows, sizeLimitIn, sizeLimitText } from './conditions'
import { actionsFromNpc } from './actions'

const de = getRulebooks().de.rules
const en = getRulebooks().en.rules
const labels = (text: string | null | undefined) => conditionsInText(text).map(conditionLabel).sort()

describe('Zustände im Text', () => {
  it('SRD-Zauber (de)', () => {
    expect(labels(de.get('srd521:spell/ray-of-sickness')!.details)).toEqual(['Vergiftet'])
    expect(labels(de.get('srd521:spell/hold-person')!.details)).toEqual(['Gelähmt'])
    expect(labels(de.get('srd521:spell/grease')!.details)).toEqual(['Liegend'])
    expect(labels(de.get('srd521:spell/web')!.details)).toContain('Festgesetzt')
    expect(labels(de.get('srd521:spell/fireball')!.details)).toEqual([])
    expect(labels(de.get('srd521:spell/thunderwave')!.details)).toEqual([])
  })

  it('SRD-Zauber (en)', () => {
    expect(labels(en.get('srd521:spell/ray-of-sickness')!.details)).toEqual(['Vergiftet'])
    expect(labels(en.get('srd521:spell/hold-person')!.details)).toEqual(['Gelähmt'])
  })

  it('Sätze mit Verneinung, Ende oder Bedingung zählen nicht', () => {
    expect(conditionsInText('Bei einem Erfolg ist sie nicht mehr festgesetzt.')).toEqual([])
    expect(conditionsInText('Solange es gepackt bleibt, ist es außerdem festgesetzt.')).toEqual([])
    expect(conditionsInText('Der Hund ist im Vorteil, wenn ein Verbündeter, der nicht kampfunfähig ist, in der Nähe ist.')).toEqual([])
    expect(conditionsInText('Es ist gegen den Zustand Liegend immun.')).toEqual([])
    expect(labels('Das Ziel wird gepackt (Flucht-SG 13).')).toEqual(['Gepackt'])
    expect(labels('Misslingt der Wurf, so wird die Kreatur umgestoßen und hat den Zustand Liegend.')).toEqual(['Liegend'])
    expect(labels('Misslingt der Wurf, ist das Ziel vergiftet. Bei einem Erfolg ist es nicht vergiftet.')).toEqual(['Vergiftet'])
  })

  it('Zustandsimmunitäten aus den Boni', () => {
    expect(conditionImmunitiesFromBonuses('Wahrnehmung +4 · Zustandsimmunitäten Bewusstlos, Vergiftet').map(conditionLabel)).toEqual(['Vergiftet', 'Bewusstlos'])
    expect(conditionImmunitiesFromBonuses('Immunitäten Gift; Vergiftet').map(conditionLabel)).toEqual(['Vergiftet'])
    expect(conditionImmunitiesFromBonuses(null)).toEqual([])
  })
})

describe('Zustände mit Größenbedingung', () => {
  it('erkennt deutsche und englische Formulierungen', () => {
    expect(sizeLimitIn('Wenn das Ziel eine Kreatur von höchstens großer Größe ist, wird es gepackt (Flucht-SG 13).')).toEqual({ max: 'large' })
    expect(sizeLimitIn('Wenn das Ziel eine Kreatur von höchstens mittelgroßer Größe ist, kann der Teppich es packen')).toEqual({ max: 'medium' })
    expect(sizeLimitIn('If the target is a Medium or smaller creature, it has the Prone condition.')).toEqual({ max: 'medium' })
    expect(sizeLimitIn('Ist das Ziel mittelgroß oder kleiner, wird es umgestoßen.')).toEqual({ max: 'medium' })
    expect(sizeLimitIn('This grapple is possible only if the target is no more than one size larger than you')).toEqual({ relative: 1 })
    expect(sizeLimitIn('Das Ziel ist vergiftet.')).toBeNull()
  })

  it('prüft die Zielgröße (unbekannt = mittelgroß), auch relativ zum Handelnden', () => {
    expect(sizeAllows({ max: 'large' }, 'huge')).toBe(false)
    expect(sizeAllows({ max: 'large' }, 'large')).toBe(true)
    expect(sizeAllows({ max: 'medium' }, null)).toBe(true)
    expect(sizeAllows({ relative: 1 }, 'large', 'medium')).toBe(true)
    expect(sizeAllows({ relative: 1 }, 'huge', 'medium')).toBe(false)
    expect(sizeAllows(null, 'gargantuan')).toBe(true)
    expect(sizeLimitText({ max: 'large' })).toBe('höchstens Groß')
  })

  it('NPC-Aktion: Größenbedingung nur, wenn ein Zustand verhängt wird', () => {
    const [tentacle, push] = actionsFromNpc([
      { name: 'Tentakel', to_hit: 9, damage: '15 (2W10+4) Wuchtschaden. Wenn das Ziel eine Kreatur von höchstens großer Größe ist, wird es gepackt (Flucht-SG 14).' },
      { name: 'Stoß', to_hit: 5, damage: '7 (1W8+3) Wuchtschaden. Ein Ziel von höchstens großer Größe wird 3 Meter weggestoßen.' },
    ])
    expect(tentacle.conditions).toEqual(['srd521:condition/grappled'])
    expect(tentacle.sizeLimit).toEqual({ max: 'large' })
    expect(push.sizeLimit).toBeNull()
  })
})
