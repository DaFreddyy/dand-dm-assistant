import { getRulebooks } from '@/rules/useRulebooks'

const cache = new Map<string, number>()

/**
 * Dunkelsicht einer Spezies in Metern aus dem Regelwerk („Du hast Dunkelsicht mit einer Reichweite von
 * 18 Metern“ bzw. „Darkvision with a range of 60 feet“); 0 = keine oder unbekannt.
 */
export function speciesDarkvision(species: string | null | undefined): number {
  const name = species?.trim().toLowerCase()
  if (!name) return 0
  const hit = cache.get(name)
  if (hit !== undefined) return hit
  const books = getRulebooks()
  let meters = 0
  for (const lang of ['de', 'en'] as const)
    for (const rule of books[lang].rules.values()) {
      if (!rule.id.startsWith('srd521:species/') && rule.kategorie !== 'herkunft') continue
      if (rule.titel.toLowerCase() !== name && !name.startsWith(rule.titel.toLowerCase())) continue
      const text = rule.details ?? ''
      const de = /Dunkelsicht mit einer Reichweite von (\d+(?:,\d+)?) Metern/i.exec(text)
      const en = /Darkvision with a range of (\d+) feet/i.exec(text)
      if (de) meters = Number(de[1].replace(',', '.'))
      else if (en) meters = Number(en[1]) * 0.3
      if (meters) break
    }
  cache.set(name, meters)
  return meters
}
