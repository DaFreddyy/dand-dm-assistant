/** Abenteuer-Export: Download-Adresse mit zusätzlich gewählten Einträgen. */
export type ExportKind = 'npc' | 'location' | 'handout' | 'random_table'

const PARAM: Record<ExportKind, string> = { npc: 'npcs', location: 'locations', handout: 'handouts', random_table: 'tables' }

export function exportUrl(adventureId: number, extra: Partial<Record<ExportKind, number[]>>): string {
  const params = new URLSearchParams()
  for (const [kind, ids] of Object.entries(extra) as [ExportKind, number[]][]) if (ids?.length) params.set(PARAM[kind], ids.join(','))
  const q = params.toString()
  return `/api/adventures/${adventureId}/export${q ? `?${q}` : ''}`
}

export const EXPORT_LABELS: Record<ExportKind | 'faction' | 'scene' | 'quest' | 'map', [string, string]> = {
  scene: ['Szene', 'Szenen'],
  quest: ['Quest', 'Quests'],
  npc: ['NPC', 'NPCs'],
  location: ['Ort', 'Orte'],
  faction: ['Fraktion', 'Fraktionen'],
  map: ['Karte', 'Karten'],
  handout: ['Handout', 'Handouts'],
  random_table: ['Zufallstabelle', 'Zufallstabellen'],
}
