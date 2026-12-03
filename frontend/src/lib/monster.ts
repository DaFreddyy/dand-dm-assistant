import DOMPurify from 'dompurify'
import { marked } from 'marked'
import type { LibraryMonster } from '@/api/library'

/** Erweiterter Stat-Block aus der Monster-Bibliothek (Feld `details` an Vorlage/Bibliotheksmonster). */
export interface MonsterDetails {
  family?: string
  family_subtitle?: string
  source?: { book?: string; page?: number }
  section?: string
  habitat?: string[]
  treasure?: string[]
  family_lore?: string
  lore?: string
  tables?: { title?: string; dice?: string; header?: string; rows: { roll: string; text: string }[] }[]
  quotes?: { text: string; by?: string }[]
  sidebars?: { title?: string; text: string }[]
  lair?: { title?: string; intro?: string; effects?: { name: string; description: string }[]; outro?: string }
  image_caption?: string
  page?: number
  type?: string
  alignment?: string
  initiative?: number
  hp_dice?: string
  ac_note?: string
  saves?: Partial<Record<'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha', number>>
  skills?: string
  vulnerabilities?: string
  resistances?: string
  immunities?: string
  gear?: string
  senses?: string
  languages?: string
  xp?: number
  xp_lair?: number
  proficiency_bonus?: number
  traits?: { name: string; description: string }[]
  legendary?: { uses?: number; uses_lair?: number; intro?: string; actions: { name: string; description: string }[] }
  tags?: string[]
}

export const asDetails = (value: unknown): MonsterDetails | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as MonsterDetails) : null

/** Markdown aus der Bibliothek sicher als HTML (Fließtext, Zauberlisten, Aufzählungen) */
export function markdownHtml(md: string): string {
  return DOMPurify.sanitize(marked.parse(md, { async: false, breaks: true }))
}

/** HG als Zahl für Filter und Sortierung: „1/4“ → 0.25, „5“ → 5 */
export function challengeValue(hg: string | null | undefined): number | null {
  if (!hg) return null
  const s = hg.trim()
  const frac = /^(\d+)\s*\/\s*(\d+)$/.exec(s)
  if (frac) return Number(frac[1]) / Number(frac[2])
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Quelle als kurzer Text: „Monsterbuch S. 345“ */
export function sourceLabel(d: MonsterDetails | null): string | null {
  const book = d?.source?.book
  const page = d?.page ?? d?.source?.page
  if (!book && !page) return null
  return [book, page ? `S. ${page}` : null].filter(Boolean).join(' ')
}

/** Kreaturentyp ohne Untertyp-Klammer: „Unhold (Dämon)“ → „Unhold“ */
export function baseType(m: LibraryMonster): string | null {
  const t = asDetails(m.details)?.type
  return t ? t.replace(/\s*\(.*\)\s*$/, '').trim() || null : null
}

export interface MonsterFilter {
  text: string
  type: string
  size: string
  habitat: string
  hgMin: string
  hgMax: string
}

export const EMPTY_FILTER: MonsterFilter = { text: '', type: '', size: '', habitat: '', hgMin: '', hgMax: '' }

export function matchesFilter(m: LibraryMonster, f: MonsterFilter): boolean {
  const d = asDetails(m.details)
  const needle = f.text.trim().toLowerCase()
  if (needle) {
    const hay = [m.name, m.creature_type, m.family, m.file, d?.type, ...(d?.tags ?? [])].filter(Boolean).join(' ').toLowerCase()
    if (!hay.includes(needle)) return false
  }
  if (f.type && baseType(m) !== f.type) return false
  if (f.size && m.size !== f.size) return false
  if (f.habitat && !(d?.habitat ?? []).some((h) => h.toLowerCase().includes(f.habitat.toLowerCase()))) return false
  const hg = challengeValue(m.challenge)
  const min = challengeValue(f.hgMin)
  const max = challengeValue(f.hgMax)
  if (min != null && (hg == null || hg < min)) return false
  if (max != null && (hg == null || hg > max)) return false
  return true
}

/** Auswahlwerte für die Filter (sortiert, ohne Dubletten) */
export function facets(monsters: LibraryMonster[]) {
  const types = new Set<string>()
  const habitats = new Set<string>()
  for (const m of monsters) {
    const t = baseType(m)
    if (t) types.add(t)
    for (const h of asDetails(m.details)?.habitat ?? []) habitats.add(h.replace(/\s*\(.*\)\s*$/, '').trim())
  }
  const sort = (s: Set<string>) => [...s].filter(Boolean).sort((a, b) => a.localeCompare(b, 'de'))
  return { types: sort(types), habitats: sort(habitats) }
}

export type MonsterSort = 'name' | 'hg' | 'type'

export function sortMonsters(list: LibraryMonster[], by: MonsterSort): LibraryMonster[] {
  const name = (a: LibraryMonster, b: LibraryMonster) => a.name.localeCompare(b.name, 'de')
  const copy = [...list]
  if (by === 'hg') copy.sort((a, b) => (challengeValue(a.challenge) ?? -1) - (challengeValue(b.challenge) ?? -1) || name(a, b))
  else if (by === 'type') copy.sort((a, b) => (baseType(a) ?? '~').localeCompare(baseType(b) ?? '~', 'de') || name(a, b))
  else copy.sort(name)
  return copy
}

/** Nach Familie gruppieren (Reihenfolge der Liste bleibt); Monster ohne Familie bilden eigene Gruppen */
export function groupByFamily(list: LibraryMonster[]): { family: string; monsters: LibraryMonster[] }[] {
  const groups = new Map<string, LibraryMonster[]>()
  for (const m of list) {
    const key = m.family ? `${m.file}|${m.family}` : m.id
    const g = groups.get(key)
    if (g) g.push(m)
    else groups.set(key, [m])
  }
  return [...groups.values()].map((monsters) => ({ family: monsters[0].family ?? monsters[0].name, monsters }))
}

export const libraryImageUrl = (path: string) => `/api/library/image?path=${encodeURIComponent(path)}`
