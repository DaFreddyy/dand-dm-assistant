/** Kennung der Bibliothek in `source_rule_id` einer kopierten Vorlage: „lib:<datei>#<name>“ */
export const LIBRARY_PREFIX = 'lib:'

export const isLibraryId = (id: string | null | undefined): id is string => !!id?.startsWith(LIBRARY_PREFIX)

/** Datei eines Bibliotheks-Monsters aus seiner Kennung („untote/zombies.json“) */
export function libraryFile(id: string): string {
  const rest = id.slice(LIBRARY_PREFIX.length)
  const hash = rest.lastIndexOf('#')
  return hash >= 0 ? rest.slice(0, hash) : rest
}
