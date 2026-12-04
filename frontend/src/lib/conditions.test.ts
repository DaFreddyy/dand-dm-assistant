import { describe, expect, it } from 'vitest'
import { getRulebooks } from '@/rules/useRulebooks'
import { conditionImmunitiesFromBonuses, conditionLabel, conditionsInText } from './conditions'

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
