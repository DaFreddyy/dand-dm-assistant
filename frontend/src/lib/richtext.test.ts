import { describe, expect, it } from 'vitest'
import { bulletOf, entityPath, fromDoc, markSegments, parseLine, plainText, splitMentionId, stripMarks, toDoc } from './richtext'

describe('richtext', () => {
  it('zerlegt Zeilen in Text und Verweise', () => {
    expect(parseLine('Trifft [[npc:12|Gundren]] in [[faction:3|Rotmäntel]].')).toEqual([
      { text: 'Trifft ' },
      { link: { type: 'npc', id: '12', label: 'Gundren' } },
      { text: ' in ' },
      { link: { type: 'faction', id: '3', label: 'Rotmäntel' } },
      { text: '.' },
    ])
  })

  it('ist hin und zurück verlustfrei', () => {
    const value = 'Erste Zeile mit [[npc:1|Sildar]]\n\nDritte Zeile [[regel:zustand/liegend|Liegend]]'
    expect(fromDoc(toDoc(value))).toBe(value)
  })

  it('Typen mit Unterstrich (Zufallstabellen, Vorlagen) sind Verweise', () => {
    const value = 'Gerüchte aus der [[random_table:1|Gerüchtetabelle]], Werte von [[stat_template:4|Bandit]].'
    expect(parseLine(value)[1]).toEqual({ link: { type: 'random_table', id: '1', label: 'Gerüchtetabelle' } })
    expect(parseLine(value)[3]).toEqual({ link: { type: 'stat_template', id: '4', label: 'Bandit' } })
    expect(plainText(value)).toBe('Gerüchte aus der Gerüchtetabelle, Werte von Bandit.')
    expect(fromDoc(toDoc(value))).toBe(value)
  })

  it('Regel-IDs mit Doppelpunkt bleiben heil', () => {
    const value = 'Bei Treffer [[regel:srd521:condition/prone|Liegend]].'
    expect(parseLine(value)[1]).toEqual({ link: { type: 'regel', id: 'srd521:condition/prone', label: 'Liegend' } })
    expect(fromDoc(toDoc(value))).toBe(value)
    expect(plainText(value)).toBe('Bei Treffer Liegend.')
    expect(splitMentionId('regel:srd521:condition/prone')).toEqual({ type: 'regel', id: 'srd521:condition/prone' })
    expect(splitMentionId('npc:12')).toEqual({ type: 'npc', id: '12' })
  })

  it('behandelt leere Werte', () => {
    expect(fromDoc(toDoc(null))).toBe('')
    expect(fromDoc(toDoc(''))).toBe('')
  })

  it('säubert Anzeigenamen', () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'mention', attrs: { id: 'npc:1', label: 'A|B]' } }] }],
    }
    expect(fromDoc(doc)).toBe('[[npc:1|A B]]')
  })

  it('liefert Klartext und Pfade', () => {
    expect(plainText('Hilft [[npc:2|Barthen]]')).toBe('Hilft Barthen')
    expect(entityPath('npc', 2)).toBe('/npcs/2')
    expect(entityPath('regel', 'x')).toBeNull()
  })
})

describe('Hervorhebungen', () => {
  it('fett, kursiv, snake_case bleibt', () => {
    expect(markSegments('**Zoll** – „zwei _Kupfer_“ für max_count')).toEqual([
      { text: 'Zoll', bold: true },
      { text: ' – „zwei ' },
      { text: 'Kupfer', italic: true },
      { text: '“ für max_count' },
    ])
    expect(stripMarks('**Begrüßung** _(lügt)_')).toBe('Begrüßung (lügt)')
    expect(plainText('**Hallo** [[npc:3|Ilka]]')).toBe('Hallo Ilka')
  })
  it('Listenzeilen', () => {
    expect(bulletOf('- „Ihr seid nicht von hier.“')).toBe('„Ihr seid nicht von hier.“')
    expect(bulletOf('Text - kein Punkt')).toBeNull()
  })
})
