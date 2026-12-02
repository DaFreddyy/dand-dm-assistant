/** Zeitleiste: Einträge (vom Backend schon chronologisch sortiert) nach In-Game-Tag gruppieren. */

export interface DatedEntry {
  kind: 'session' | 'interaction' | 'event'
  sort_key?: number | null
  ingame_date?: string | null
}

export interface DateGroup<T> {
  key: string
  /** Überschrift: Datum wie eingegeben (erster Eintrag der Gruppe) oder null = ohne erkennbares Datum */
  label: string | null
  /** Jahr laut Sortierschlüssel (0 = unbekannt), für Jahres-Trenner */
  year: number
  /** erste Gruppe eines neuen Jahres → Jahres-Trenner anzeigen */
  showYear: boolean
  items: T[]
}

export function groupByDate<T extends DatedEntry>(entries: T[]): DateGroup<T>[] {
  const groups: DateGroup<T>[] = []
  let lastYear = 0
  for (const e of entries) {
    const key = e.sort_key == null ? 'none' : String(e.sort_key)
    const last = groups[groups.length - 1]
    if (last?.key === key) {
      last.items.push(e)
      continue
    }
    const year = e.sort_key == null ? 0 : Math.floor(e.sort_key / 10000)
    groups.push({
      key,
      label: e.sort_key == null ? null : (e.ingame_date ?? null),
      year,
      showYear: year > 0 && year !== lastYear,
      items: [e],
    })
    if (year > 0) lastYear = year
  }
  return groups
}

export type TimelineKind = DatedEntry['kind']

export const TIMELINE_KINDS: Record<TimelineKind, string> = {
  session: 'Sitzungen',
  interaction: 'Begegnungen',
  event: 'Ereignisse',
}
