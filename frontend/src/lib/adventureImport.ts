/**
 * Abenteuer-Datei für den Import vorbereiten (Format: docs/ABENTEUER-FORMAT.md).
 *
 * Was nur das Frontend kann, passiert hier: Kartenvorlagen (`maps[].template`) werden zu
 * fertigen Layouts samt Stockwerken, Kreaturen aus dem Regelwerk (`npcs[].creature`) liefern
 * die Werte, die in der Datei fehlen (Angaben der Datei haben Vorrang). Den Rest prüft und
 * legt das Backend an (`POST /api/campaigns/{id}/adventure-import`).
 */
import type { components } from '@/api/schema'
import { TEMPLATE_BY_KEY } from '@/lib/mapkit/templates'
import { creatureToNpc } from '@/rules/creatureToNpc'
import type { Lang, Rule } from '@/rules/types'

export type AdventureFile = components['schemas']['AdventureFile']
export const ADVENTURE_FORMAT = 'dm-assistent/abenteuer'

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Felder, die eine Kreatur aus dem Regelwerk beisteuert, wenn die Datei sie nicht setzt */
const CREATURE_FIELDS = [
  'title',
  'ac',
  'hp_max',
  'speed',
  'size',
  'str_score',
  'dex_score',
  'con_score',
  'int_score',
  'wis_score',
  'cha_score',
  'challenge',
  'key_bonuses',
  'damage_resistances',
  'damage_immunities',
  'damage_vulnerabilities',
] as const

export type CreatureLookup = (name: string) => { rule: Rule; lang: Lang } | null

/** Kreatur nach Titel (deutsch oder englisch, Groß-/Kleinschreibung egal) */
export function creatureFinder(books: Record<Lang, { rules: Map<string, Rule> }>): CreatureLookup {
  const index = new Map<string, { rule: Rule; lang: Lang }>()
  for (const lang of ['en', 'de'] as Lang[])
    for (const rule of books[lang].rules.values()) if (rule.kategorie === 'kreatur' && !rule.fallbackLang) index.set(rule.titel.trim().toLowerCase(), { rule, lang })
  return (name) => index.get(name.trim().toLowerCase()) ?? null
}

/**
 * Prüft die Grundform und löst Vorlagen und Kreaturen auf. Fehler = Datei unbrauchbar
 * (kein JSON-Objekt, falsches Format); Hinweise = übernommen, aber anders als gedacht.
 */
export function prepareAdventureFile(raw: unknown, findCreature: CreatureLookup): { file: AdventureFile | null; errors: string[]; notes: string[] } {
  const errors: string[] = []
  const notes: string[] = []
  if (!isObj(raw)) return { file: null, errors: ['Die Datei enthält kein JSON-Objekt.'], notes }
  const data: Json = structuredClone(raw)
  if (data.format === undefined) {
    data.format = ADVENTURE_FORMAT
    notes.push('Feld „format“ fehlt – als Abenteuer-Datei gelesen.')
  } else if (data.format !== ADVENTURE_FORMAT) errors.push(`Unbekanntes Format „${String(data.format)}“ – erwartet „${ADVENTURE_FORMAT}“.`)
  if (data.version === undefined) data.version = 1
  else if (data.version !== 1) errors.push(`Version ${String(data.version)} wird nicht unterstützt (nur 1).`)
  if (!isObj(data.adventure)) errors.push('Abschnitt „adventure“ (mit „title“) fehlt.')

  for (const m of Array.isArray(data.maps) ? data.maps : []) {
    if (!isObj(m) || typeof m.template !== 'string') continue
    const tpl = TEMPLATE_BY_KEY.get(m.template)
    if (!tpl) {
      notes.push(`Karte „${String(m.name)}“: Vorlage „${m.template}“ gibt es nicht – Karte wird übersprungen.`)
      continue
    }
    const built = tpl.build().layout
    m.cols = built.cols
    m.rows = built.rows
    m.data = built.data
    m.floors = (tpl.floors ?? []).map((f) => ({ level: f.level, name: `${String(m.name)} – ${f.name}`, data: f.build().layout.data }))
    delete m.template
  }

  for (const n of Array.isArray(data.npcs) ? data.npcs : []) {
    if (!isObj(n) || typeof n.creature !== 'string') continue
    const hit = findCreature(n.creature)
    if (!hit) {
      notes.push(`NSC „${String(n.name)}“: Kreatur „${n.creature}“ nicht im Regelwerk – nur die Werte aus der Datei.`)
      continue
    }
    const stats = creatureToNpc(hit.rule, hit.lang)
    for (const f of CREATURE_FIELDS) if (n[f] === undefined || n[f] === null) n[f] = stats[f] ?? null
    if (!Array.isArray(n.actions) || !n.actions.length) n.actions = stats.actions ?? []
    // Quellenhinweis (Lizenz) an die DM-Notizen hängen
    if (stats.dm_notes) n.dm_notes = [n.dm_notes, stats.dm_notes].filter(Boolean).join('\n\n')
  }
  return { file: errors.length ? null : (data as unknown as AdventureFile), errors, notes }
}

/** Fehlermeldung des Backends (422) lesbar machen */
export function importErrorText(detail: unknown): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail))
    return detail
      .slice(0, 8)
      .map((d: { loc?: unknown[]; msg?: string }) => `${(d.loc ?? []).filter((x) => x !== 'body').join('.')}: ${d.msg ?? ''}`)
      .join('\n')
  return 'Die Datei konnte nicht importiert werden.'
}

export const CREATED_LABELS: Record<string, string> = {
  adventures: 'Abenteuer',
  factions: 'Fraktionen',
  locations: 'Orte und Räume',
  npcs: 'NSC',
  maps: 'Karten (mit Stockwerken)',
  scenes: 'Szenen',
  quests: 'Quests',
  rewards: 'Belohnungen',
  handouts: 'Handouts',
  random_tables: 'Zufallstabellen',
}
