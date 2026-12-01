import { describe, expect, it } from 'vitest'
import { entityPath, fromDoc, parseLine, plainText, splitMentionId, toDoc } from './richtext'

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
