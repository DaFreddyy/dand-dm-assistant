/**
 * Eigene Grafiken im Kartenbau: Grafiken aus dem lokalen Ordner werden wie mitgelieferte
 * Gegenstände in `OBJECT_BY_ID` und `OBJECT_ART` eingetragen – so zeichnen Kartenbau,
 * Kampfkarte, Spieleransicht und Bildexport sie ohne Sonderwege. Sie haben keine Regelwirkung.
 */
import { OBJECT_BY_ID, type ObjectCategory } from './catalog'
import { OBJECT_ART } from './objectArt'

export type AssetEntry = { id: string; name: string; category: string; path: string; w: number; h: number }

export const ASSET_PREFIX = 'asset_'
const registered = new Map<string, AssetEntry>()

export function isAsset(type: string): boolean {
  return type.startsWith(ASSET_PREFIX)
}

/** URL der Grafik (Pfad relativ zum Grafikordner) */
export function assetFileUrl(path: string): string {
  return `/api/assets/file/${path.split('/').map(encodeURIComponent).join('/')}`
}

/** URL einer eingetragenen Grafik nach Kennung (für den Bildexport) */
export function assetUrl(type: string): string | null {
  const a = registered.get(type)
  return a ? assetFileUrl(a.path) : null
}

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

export function registerAssets(list: AssetEntry[]) {
  for (const id of registered.keys()) {
    OBJECT_BY_ID.delete(id)
    delete OBJECT_ART[id]
  }
  registered.clear()
  for (const a of list) {
    if (!isAsset(a.id) || OBJECT_BY_ID.has(a.id)) continue
    registered.set(a.id, a)
    // Kategorie der eingebauten Gegenstände passt nicht – die Palette gruppiert eigene Grafiken selbst
    OBJECT_BY_ID.set(a.id, { id: a.id, label: a.name, category: 'besonders' as ObjectCategory, w: a.w, h: a.h })
    OBJECT_ART[a.id] = `<image href="${attr(assetFileUrl(a.path))}" width="${a.w * 100}" height="${a.h * 100}" preserveAspectRatio="none"/>`
  }
}
