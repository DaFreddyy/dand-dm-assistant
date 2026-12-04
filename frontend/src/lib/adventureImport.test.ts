import { describe, expect, it } from 'vitest'
import { getRulebooks } from '@/rules/useRulebooks'
import { MAP_TEMPLATES } from '@/lib/mapkit/templates'
import formatDoc from '../../../docs/ABENTEUER-FORMAT.md?raw'
import exampleFile from '../../../docs/beispiel-abenteuer.json?raw'
import { creatureFinder, importErrorText, prepareAdventureFile } from './adventureImport'

const find = creatureFinder(getRulebooks())

describe('Abenteuer-Import vorbereiten', () => {
  it('Beispiel: Vorlagen werden zu Karten mit Stockwerken, ohne Hinweise', () => {
    const { file, errors, notes } = prepareAdventureFile(JSON.parse(exampleFile), find)
    expect(errors).toEqual([])
    expect(notes).toEqual([])
    const friedhof = file!.maps!.find((m) => m.key === 'karte-friedhof')!
    expect(friedhof.template).toBeUndefined()
    expect(friedhof.cols).toBeGreaterThan(5)
    expect(friedhof.floors!.map((f) => f.level)).toEqual([-1])
    expect(friedhof.floors![0].name).toContain('Friedhof von Haldenbruck – ')
  })

  it('Kreatur aus dem Regelwerk füllt fehlende Werte, eigene Werte haben Vorrang', () => {
    const raw = {
      adventure: { title: 'Mühle' },
      npcs: [
        { key: 'ratte', name: 'Riesenratte', creature: 'riesenratte' },
        { key: 'boss', name: 'Rattenkönig', creature: 'Riesenratte', hp_max: 40 },
        { key: 'x', name: 'X', creature: 'Gibt es nicht' },
      ],
    }
    const { file, notes } = prepareAdventureFile(raw, find)
    const [ratte, boss] = file!.npcs!
    expect(ratte.ac).toBeGreaterThan(0)
    expect(ratte.actions!.length).toBeGreaterThan(0)
    expect(ratte.dm_notes).toContain('SRD 5.2.1')
    expect(boss.hp_max).toBe(40)
    expect(notes).toContain('NSC „X“: Kreatur „Gibt es nicht“ nicht im Regelwerk – nur die Werte aus der Datei.')
    expect(file!.format).toBe('dm-assistent/abenteuer')
  })

  it('unbrauchbare Dateien und unbekannte Vorlagen', () => {
    expect(prepareAdventureFile([1, 2], find).errors).toEqual(['Die Datei enthält kein JSON-Objekt.'])
    expect(prepareAdventureFile({ format: 'anders', adventure: { title: 'X' } }, find).errors[0]).toContain('Unbekanntes Format')
    expect(prepareAdventureFile({ version: 2, adventure: { title: 'X' } }, find).errors[0]).toContain('Version 2')
    expect(prepareAdventureFile({}, find).errors).toEqual(['Abschnitt „adventure“ (mit „title“) fehlt.'])
    const { notes } = prepareAdventureFile({ adventure: { title: 'X' }, maps: [{ key: 'k', name: 'K', template: 'schloss' }] }, find)
    expect(notes[1]).toContain('Vorlage „schloss“ gibt es nicht')
  })

  it('Fehlertexte des Backends', () => {
    expect(importErrorText('Schlüssel „a“ kommt bei npc doppelt vor')).toContain('doppelt')
    expect(importErrorText([{ loc: ['body', 'npcs', 0, 'key'], msg: 'String should match pattern' }])).toBe('npcs.0.key: String should match pattern')
  })

  it('Blueprint listet genau die Kartenvorlagen der App', () => {
    const inDoc = [...formatDoc.slice(formatDoc.indexOf('## 5.'), formatDoc.indexOf('## 6.')).matchAll(/^\| `([a-z_]+)` \|/gm)].map((m) => m[1]).sort()
    expect(inDoc).toEqual(MAP_TEMPLATES.map((t) => t.key).sort())
  })
})
