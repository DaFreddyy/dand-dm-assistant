import { describe, expect, it } from 'vitest'
import { assetFileUrl, assetUrl, registerAssets } from './assets'
import { OBJECT_BY_ID } from './catalog'
import { addObject, emptyLayout } from './edit'
import { OBJECT_ART } from './objectArt'
import { coverBetween } from './rules'

const tisch = { id: 'asset_0123456789abcdef', name: 'Tisch lang', category: 'Möbel', path: 'Möbel/Tisch lang_2x1.png', w: 2, h: 1 }

describe('Eigene Grafiken', () => {
  it('werden wie Gegenstände eingetragen – Größe, Grafik, keine Regelwirkung', () => {
    registerAssets([tisch])
    expect(OBJECT_BY_ID.get(tisch.id)).toMatchObject({ label: 'Tisch lang', w: 2, h: 1 })
    expect(assetFileUrl(tisch.path)).toBe('/api/assets/file/M%C3%B6bel/Tisch%20lang_2x1.png')
    expect(OBJECT_ART[tisch.id]).toContain('href="/api/assets/file/M%C3%B6bel/Tisch%20lang_2x1.png"')
    expect(assetUrl(tisch.id)).toBe(assetFileUrl(tisch.path))
    // setzen übernimmt die Größe; keine Deckung
    const { layout } = addObject(emptyLayout(8, 4, 'stone_floor'), tisch.id, { col: 3, row: 1 })
    expect(layout.data.objects?.[0]).toMatchObject({ type: tisch.id, w: 2, h: 1 })
    expect(coverBetween(layout, { col: 0, row: 1 }, 1, { col: 7, row: 1 }, 1).cover).toBe('none')
  })

  it('neu einlesen entfernt verschwundene Grafiken, eingebaute bleiben', () => {
    registerAssets([tisch])
    registerAssets([])
    expect(OBJECT_BY_ID.has(tisch.id)).toBe(false)
    expect(OBJECT_ART[tisch.id]).toBeUndefined()
    expect(OBJECT_BY_ID.has('barrel')).toBe(true)
    // Kennungen ohne Präfix werden nicht übernommen (können eingebaute nicht überschreiben)
    registerAssets([{ ...tisch, id: 'barrel', name: 'Fake' }])
    expect(OBJECT_BY_ID.get('barrel')?.label).not.toBe('Fake')
  })
})
