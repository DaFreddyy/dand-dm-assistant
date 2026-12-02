import type { LibraryMonster } from '@/api/library'
import type { StatTemplateCreate } from '@/api/statTemplates'

/** Kennung der Bibliothek in `source_rule_id` einer kopierten Vorlage: „lib:<datei>#<name>“ */
export const LIBRARY_PREFIX = 'lib:'

export const isLibraryId = (id: string | null | undefined): id is string => !!id?.startsWith(LIBRARY_PREFIX)

/** Datei eines Bibliotheks-Monsters aus seiner Kennung („untote/zombies.json“) */
export function libraryFile(id: string): string {
  const rest = id.slice(LIBRARY_PREFIX.length)
  const hash = rest.lastIndexOf('#')
  return hash >= 0 ? rest.slice(0, hash) : rest
}

/** Bibliotheks-Monster als neue Kampagnen-Vorlage (Kopie, merkt sich die Herkunft). */
export function monsterToTemplate(m: LibraryMonster): StatTemplateCreate {
  const { id, file: _file, ...rest } = m
  return { ...rest, source_rule_id: id }
}

/** Filter wie in der Vorlagenliste: Name, Art oder Datei enthält den Suchtext */
export function matchesMonster(m: LibraryMonster, needle: string): boolean {
  if (!needle) return true
  return [m.name, m.creature_type ?? '', m.file].some((s) => s.toLowerCase().includes(needle))
}
