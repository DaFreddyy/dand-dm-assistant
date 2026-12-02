/** Zufallstabellen: eine Zeile pro Eintrag, optional mit Gewicht („3× Goblins“, „3x Goblins“, „3: Goblins“). */
import { type Rng, cryptoRng } from './dice'

export type TableEntry = { text: string; weight: number }

export const TABLE_CATEGORIES = [
  { value: 'encounters', label: 'Begegnungen' },
  { value: 'names', label: 'Namen' },
  { value: 'loot', label: 'Beute' },
  { value: 'weather', label: 'Wetter' },
  { value: 'rumors', label: 'Gerüchte' },
  { value: 'other', label: 'Sonstiges' },
] as const

export type TableCategory = (typeof TABLE_CATEGORIES)[number]['value']

const WEIGHT = /^\s*(\d{1,4})\s*(?:[×x*]|:)\s+(.+)$/i

export function parseEntries(text: string | null | undefined): TableEntry[] {
  if (!text) return []
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const m = WEIGHT.exec(line)
      if (!m) return { text: line, weight: 1 }
      return { text: m[2].trim(), weight: Math.max(1, Number(m[1])) }
    })
}

export function totalWeight(entries: TableEntry[]): number {
  return entries.reduce((sum, e) => sum + e.weight, 0)
}

/** Gewichtet ziehen; null bei leerer Tabelle. */
export function pickEntry(entries: TableEntry[], rng: Rng = cryptoRng): { entry: TableEntry; index: number; roll: number } | null {
  const total = totalWeight(entries)
  if (!total) return null
  const roll = rng(total) // 1 … total
  let acc = 0
  for (let i = 0; i < entries.length; i++) {
    acc += entries[i].weight
    if (roll <= acc) return { entry: entries[i], index: i, roll }
  }
  return null
}

/** Chance in Prozent, gerundet („33 %“, „<1 %“). */
export function chance(weight: number, total: number): string {
  if (!total) return '–'
  const pct = (weight / total) * 100
  if (pct < 1) return '<1 %'
  return `${Math.round(pct)} %`
}
