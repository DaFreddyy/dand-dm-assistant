/** Schnellauswahl für Geländeänderungen mitten im Kampf (Kampfkarte, Werkzeug G). */
import type { WallKind } from './catalog'

export type TerrainDraft = { mode: 'object' | 'paint' | 'wall' | 'erase'; object: string; terrain: string }

export const QUICK_OBJECTS = ['rock_small', 'rock_large', 'rubble_pile', 'log', 'crate', 'barrel', 'pillar', 'table_round', 'web', 'campfire', 'trap', 'tree_oak']
export const QUICK_TERRAINS = ['rubble', 'mud', 'ice', 'water_shallow', 'water_deep', 'tall_grass', 'chasm', 'lava', 'stone_floor', 'grass', 'dirt']

export const DEFAULT_TERRAIN_DRAFT: TerrainDraft = { mode: 'object', object: 'rock_small', terrain: 'rubble' }

/**
 * Türen auf der Kampfkarte per Klick: zu ↔ offen; verschlossene Türen und entdeckte
 * Geheimtüren gehen auf, Fallgitter werden hochgezogen. Andere Wandarten bleiben unverändert (null).
 */
export function toggledDoor(kind: WallKind | undefined): WallKind | null {
  switch (kind) {
    case 'door':
    case 'door_locked':
    case 'secret_door':
      return 'door_open'
    case 'portcullis':
      return 'door_open'
    case 'door_open':
      return 'door'
    default:
      return null
  }
}

export const DOOR_TOAST: Partial<Record<WallKind, string>> = {
  door: 'Tür geöffnet',
  door_open: 'Tür geschlossen',
  door_locked: 'Verschlossene Tür geöffnet',
  secret_door: 'Geheimtür entdeckt und geöffnet',
  portcullis: 'Fallgitter hochgezogen',
}
