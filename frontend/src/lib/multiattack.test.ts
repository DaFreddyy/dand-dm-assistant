import { describe, expect, it } from 'vitest'
import { creatureToNpc } from '@/rules/creatureToNpc'
import { getRulebooks } from '@/rules/useRulebooks'
import { actionsFromNpc, parseMultiattack } from './actions'

const books = getRulebooks()
const creature = (lang: 'de' | 'en', slug: string) => books[lang].rules.get(`srd521:monster/${slug}`)!
const npcActions = (lang: 'de' | 'en', slug: string) => actionsFromNpc(creatureToNpc(creature(lang, slug), lang).actions ?? [])
const stepNames = (lang: 'de' | 'en', slug: string) => {
  const acts = npcActions(lang, slug)
  const multi = acts.find((a) => a.kind === 'multi')
  return multi?.steps?.map((id) => acts.find((a) => a.id === id)!.name) ?? null
}

describe('Mehrfachangriff', () => {
  it('liest typische Formen', () => {
    expect(stepNames('de', 'otyugh')).toEqual(['Biss', 'Tentakel', 'Tentakel'])
    expect(stepNames('de', 'xorn')).toEqual(['Biss', 'Klauen', 'Klauen', 'Klauen'])
    expect(stepNames('de', 'air-elemental')).toEqual(['Donnernder Hieb', 'Donnernder Hieb'])
    expect(stepNames('de', 'adult-red-dragon')).toEqual(['Zerfetzen', 'Zerfetzen', 'Zerfetzen'])
    // „in beliebiger Kombination“: Vorgabe der erste, jede Zeile umstellbar
    expect(stepNames('de', 'stone-giant')).toEqual(['Steinknüppel', 'Steinknüppel'])
    // „setzt … ein“: Fähigkeit mit Rettungswurf kommt dazu
    expect(stepNames('de', 'chuul')?.slice(0, 2)).toEqual(['Zange', 'Zange'])
    expect(stepNames('en', 'xorn')).toEqual(['Bite', 'Claw', 'Claw', 'Claw'])
  })

  it('der Mehrfachangriff steht vorn und ersetzt keine Einzelangriffe', () => {
    const acts = npcActions('de', 'otyugh')
    expect(acts[0]).toMatchObject({ kind: 'multi', name: 'Mehrfachangriff' })
    expect(acts.some((a) => a.name === 'Biss' && a.kind === 'attack')).toBe(true)
  })

  it('ohne Namen: der erste Angriff so oft wie genannt', () => {
    const acts = actionsFromNpc([
      { kind: 'attack', name: 'Krummsäbel', to_hit: 4, damage: '5 (1W6+2) Hiebschaden' },
      { kind: 'ability', name: 'Mehrfachangriff', description: 'Der Bandit führt zwei Angriffe aus.' },
    ])
    expect(acts[0].steps).toEqual(['n:0', 'n:0'])
    expect(parseMultiattack('Unverständlich.', acts)).toEqual([])
  })

  it('deckt fast alle SRD-Kreaturen ab (de und en)', () => {
    for (const lang of ['de', 'en'] as const) {
      const all = [...books[lang].rules.values()].filter((r) => r.id.startsWith('srd521:monster/') && /Mehrfachangriff|Multiattack/.test(r.details ?? ''))
      const missing = all.filter((r) => !actionsFromNpc(creatureToNpc(r, lang).actions ?? []).some((a) => a.kind === 'multi'))
      expect(all.length).toBeGreaterThan(150)
      expect(missing.length / all.length, missing.map((m) => m.id).join(', ')).toBeLessThan(0.05)
    }
  })
})
