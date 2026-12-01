import type { Lang, RuleCategory } from './types'
import type { RuleFilter } from './search'

export const CATEGORY_LABEL: Record<Lang, Record<RuleCategory, string>> = {
  de: {
    zustand: 'Zustand',
    aktion: 'Aktion',
    mechanik: 'Regel',
    zauber: 'Zauber',
    ausruestung: 'Ausrüstung',
    magisch: 'Magischer Gegenstand',
    waffenmeisterschaft: 'Waffenmeisterschaft',
    kreatur: 'Kreatur',
    sonstiges: 'Sonstiges',
  },
  en: {
    zustand: 'Condition',
    aktion: 'Action',
    mechanik: 'Rule',
    zauber: 'Spell',
    ausruestung: 'Equipment',
    magisch: 'Magic Item',
    waffenmeisterschaft: 'Weapon Mastery',
    kreatur: 'Creature',
    sonstiges: 'Other',
  },
}

/** Filter-Chips in der Reihenfolge der Anzeige, mit Präfix-Kürzel */
export const FILTERS: { key: Exclude<RuleFilter, null>; de: string; en: string; prefix: Record<Lang, string> }[] = [
  { key: 'zustand', de: 'Zustände', en: 'Conditions', prefix: { de: 'z', en: 'c' } },
  { key: 'aktion', de: 'Aktionen', en: 'Actions', prefix: { de: 'a', en: 'a' } },
  { key: 'mechanik', de: 'Regeln', en: 'Rules', prefix: { de: 'm', en: 'm' } },
  { key: 'zauber', de: 'Zauber', en: 'Spells', prefix: { de: 'zb', en: 's' } },
  { key: 'ausruestung', de: 'Ausrüstung', en: 'Equipment', prefix: { de: 'r', en: 'e' } },
  { key: 'magisch', de: 'Magisch', en: 'Magic', prefix: { de: 'mg', en: 'mi' } },
  { key: 'waffenmeisterschaft', de: 'Meisterschaften', en: 'Masteries', prefix: { de: 'w', en: 'w' } },
  { key: 'kreatur', de: 'Kreaturen', en: 'Creatures', prefix: { de: 'k', en: 'cr' } },
  { key: 'haus', de: 'Hausregeln', en: 'House rules', prefix: { de: 'h', en: 'h' } },
]

/** Beschriftungen der strukturierten Werte (`daten`) auf der Regelkarte */
export const DATA_LABEL: Record<Lang, Record<string, string>> = {
  de: {
    grad: 'Grad',
    schule: 'Schule',
    zeitaufwand: 'Zeitaufwand',
    reichweite: 'Reichweite',
    komponenten: 'Komponenten',
    material: 'Material',
    wirkungsdauer: 'Wirkungsdauer',
    klassen: 'Klassen',
    typ: 'Typ',
    ruestungsklasse: 'RK',
    trefferpunkte: 'TP',
    bewegungsrate: 'Bewegungsrate',
    initiative: 'Initiative',
    hg: 'HG',
    schaden: 'Schaden',
    eigenschaften: 'Eigenschaften',
    meisterschaft: 'Meisterschaft',
    gewicht: 'Gewicht',
    kosten: 'Kosten',
    heimlichkeit: 'Heimlichkeit',
    anlegen: 'An-/Ablegen',
    staerke: 'Stärke',
    attribut: 'Attribut',
    art: 'Art',
    seltenheit: 'Seltenheit',
    einstimmungText: 'Einstimmung',
  },
  en: {
    grad: 'Level',
    schule: 'School',
    zeitaufwand: 'Casting Time',
    reichweite: 'Range',
    komponenten: 'Components',
    material: 'Material',
    wirkungsdauer: 'Duration',
    klassen: 'Classes',
    typ: 'Type',
    ruestungsklasse: 'AC',
    trefferpunkte: 'HP',
    bewegungsrate: 'Speed',
    initiative: 'Initiative',
    hg: 'CR',
    schaden: 'Damage',
    eigenschaften: 'Properties',
    meisterschaft: 'Mastery',
    gewicht: 'Weight',
    kosten: 'Cost',
    heimlichkeit: 'Stealth',
    anlegen: 'Don/Doff',
    staerke: 'Strength',
    attribut: 'Ability',
    art: 'Type',
    seltenheit: 'Rarity',
    einstimmungText: 'Attunement',
  },
}

export const UI: Record<Lang, Record<string, string>> = {
  de: {
    concentration: 'Konzentration',
    ritual: 'Ritual',
    attunement: 'Einstimmung',
    house: 'Hausregel',
    mechanics: 'Mechanik',
    examples: 'Beispiele',
    fullText: 'Volltext',
    seeAlso: 'Siehe auch',
    replaces: 'Ersetzt durch Hausregel',
    supplements: 'Ergänzt durch Hausregel',
    onlyIn: 'nur auf Deutsch',
    source: 'Quelle',
  },
  en: {
    concentration: 'Concentration',
    ritual: 'Ritual',
    attunement: 'Attunement',
    house: 'House rule',
    mechanics: 'Mechanics',
    examples: 'Examples',
    fullText: 'Full text',
    seeAlso: 'See also',
    replaces: 'Replaced by house rule',
    supplements: 'Supplemented by house rule',
    onlyIn: 'only in English',
    source: 'Source',
  },
}

/** Attributwert → Modifikator, z. B. 15 → „+2“ */
export function abilityMod(score: number): string {
  const mod = Math.floor((score - 10) / 2)
  return mod >= 0 ? `+${mod}` : `−${-mod}`
}
