/**
 * Regeldaten aus dem Regel-Repo (dand-rule-assistant), Schema: srd/rule.schema.json.
 * Die Feldnamen der Einträge (titel, kurzfassung …) sind das gemeinsame Austauschformat
 * beider Projekte und bleiben deshalb deutsch – alles andere im Code ist englisch benannt.
 */
export type Lang = 'de' | 'en'

export type RuleCategory =
  | 'zustand'
  | 'aktion'
  | 'mechanik'
  | 'zauber'
  | 'ausruestung'
  | 'magisch'
  | 'waffenmeisterschaft'
  | 'kreatur'
  | 'klasse'
  | 'herkunft'
  | 'talent'
  | 'sonstiges'

export interface MechanicsRow {
  betrifft: string
  effekt: string
  bedingung?: string
}

export interface RuleSource {
  typ: 'srd' | 'custom'
  werk?: string
  version?: string
  abschnitt?: string
  seite?: number
  lizenz?: string
  autor?: string
}

/** Ein Regeleintrag in einer Sprache. */
export interface Rule {
  id: string
  titel: string
  kategorie: RuleCategory
  unterkategorie?: string
  aliase?: string[]
  tags?: string[]
  kurzfassung: string[]
  mechanik?: MechanicsRow[]
  beispiele?: string[]
  details?: string
  verweise?: string[]
  ueberschreibt?: string
  ueberschreibModus?: 'ersetzt' | 'ergaenzt'
  daten?: Record<string, unknown>
  quelle: RuleSource
  geaendert?: string
  /** nur zur Laufzeit: Eintrag liegt nur in dieser anderen Sprache vor (Hausregeln) */
  fallbackLang?: Lang
}

export interface RuleFile {
  schemaVersion: string
  quelle: string
  sprache: Lang
  eintraege: Rule[]
}
