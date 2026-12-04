/**
 * Katalog des Kartenbaus: Untergründe, Gegenstände und Wandarten mit Regelwirkung (Regeln 2024).
 * Texturen und Grafiken sind eigene Werke (tools/mapkit/generate_textures.py, objectArt.ts).
 */
import carpet from '@/assets/mapkit/terrain/carpet.webp'
import caveFloor from '@/assets/mapkit/terrain/cave_floor.webp'
import chasm from '@/assets/mapkit/terrain/chasm.webp'
import cobblestone from '@/assets/mapkit/terrain/cobblestone.webp'
import dirt from '@/assets/mapkit/terrain/dirt.webp'
import forestFloor from '@/assets/mapkit/terrain/forest_floor.webp'
import grass from '@/assets/mapkit/terrain/grass.webp'
import ice from '@/assets/mapkit/terrain/ice.webp'
import lava from '@/assets/mapkit/terrain/lava.webp'
import moss from '@/assets/mapkit/terrain/moss.webp'
import mud from '@/assets/mapkit/terrain/mud.webp'
import openAir from '@/assets/mapkit/terrain/open_air.webp'
import road from '@/assets/mapkit/terrain/road.webp'
import rockWall from '@/assets/mapkit/terrain/rock_wall.webp'
import rubble from '@/assets/mapkit/terrain/rubble.webp'
import sand from '@/assets/mapkit/terrain/sand.webp'
import snow from '@/assets/mapkit/terrain/snow.webp'
import stoneFloor from '@/assets/mapkit/terrain/stone_floor.webp'
import tallGrass from '@/assets/mapkit/terrain/tall_grass.webp'
import tiles from '@/assets/mapkit/terrain/tiles.webp'
import waterDeep from '@/assets/mapkit/terrain/water_deep.webp'
import waterShallow from '@/assets/mapkit/terrain/water_shallow.webp'
import woodPlanks from '@/assets/mapkit/terrain/wood_planks.webp'

export type Cover = 'half' | 'three_quarters' | 'total'

/** Regelwirkung eines Untergrunds oder Gegenstands. */
export type Effects = {
  /** Schwieriges Gelände: jedes Feld kostet 1,5 m extra */
  difficult?: boolean
  /** Feld nicht betretbar */
  blocksMove?: boolean
  /** blockiert die Sicht (für spätere Sichtlinien) */
  blocksSight?: boolean
  cover?: Cover
  /** Schwimmen nötig */
  swim?: boolean
  /** Hinweis auf Gefahr (Lava, Abgrund) – nur Anzeige */
  hazard?: string
  /** Öffnung zum Stockwerk darunter (Galerie, Luftraum): Sicht und Fernkampf zwischen den Ebenen */
  opening?: boolean
}

export type TerrainCategory = 'innen' | 'natur' | 'wasser' | 'besonders'
export type TerrainDef = Effects & {
  id: string
  label: string
  category: TerrainCategory
  texture: string
  /** Farbe für Übersicht/Minikarte und solange die Textur lädt */
  color: string
}

export const TERRAIN_CATEGORIES: { value: TerrainCategory; label: string }[] = [
  { value: 'innen', label: 'Gebäude & Dungeon' },
  { value: 'natur', label: 'Natur' },
  { value: 'wasser', label: 'Wasser & Eis' },
  { value: 'besonders', label: 'Besonderes' },
]

export const TERRAINS: TerrainDef[] = [
  { id: 'stone_floor', label: 'Steinplatten', category: 'innen', texture: stoneFloor, color: '#7a7873' },
  { id: 'tiles', label: 'Fliesen', category: 'innen', texture: tiles, color: '#a89c86' },
  { id: 'wood_planks', label: 'Holzdielen', category: 'innen', texture: woodPlanks, color: '#7a5230' },
  { id: 'carpet', label: 'Teppich', category: 'innen', texture: carpet, color: '#7a2228' },
  { id: 'cobblestone', label: 'Kopfsteinpflaster', category: 'innen', texture: cobblestone, color: '#827c72' },
  { id: 'cave_floor', label: 'Höhlenboden', category: 'innen', texture: caveFloor, color: '#544e46' },
  { id: 'moss', label: 'Bemooster Stein', category: 'innen', texture: moss, color: '#5e6b48' },
  { id: 'rubble', label: 'Geröll', category: 'innen', texture: rubble, color: '#6a655d', difficult: true },
  { id: 'grass', label: 'Gras', category: 'natur', texture: grass, color: '#4e7232' },
  { id: 'tall_grass', label: 'Hohes Gras', category: 'natur', texture: tallGrass, color: '#3e5e2a', difficult: true },
  { id: 'forest_floor', label: 'Waldboden', category: 'natur', texture: forestFloor, color: '#5a4a2c' },
  { id: 'dirt', label: 'Erde', category: 'natur', texture: dirt, color: '#6e5638' },
  { id: 'road', label: 'Feldweg', category: 'natur', texture: road, color: '#8a7656' },
  { id: 'sand', label: 'Sand', category: 'natur', texture: sand, color: '#c8ac78' },
  { id: 'mud', label: 'Schlamm', category: 'natur', texture: mud, color: '#4a3a28', difficult: true },
  { id: 'snow', label: 'Schnee', category: 'wasser', texture: snow, color: '#dfe5ee' },
  { id: 'ice', label: 'Eis', category: 'wasser', texture: ice, color: '#a8cce0', difficult: true },
  { id: 'water_shallow', label: 'Flaches Wasser', category: 'wasser', texture: waterShallow, color: '#4a8a92', difficult: true },
  { id: 'water_deep', label: 'Tiefes Wasser', category: 'wasser', texture: waterDeep, color: '#1c4266', swim: true },
  { id: 'lava', label: 'Lava', category: 'besonders', texture: lava, color: '#a8401a', hazard: 'Feuerschaden' },
  { id: 'rock_wall', label: 'Massiver Fels', category: 'besonders', texture: rockWall, color: '#34302c', blocksMove: true, blocksSight: true },
  { id: 'chasm', label: 'Abgrund', category: 'besonders', texture: chasm, color: '#0e0d10', blocksMove: true, hazard: 'Sturz' },
  { id: 'open_air', label: 'Luftraum (Blick nach unten)', category: 'besonders', texture: openAir, color: '#22263a', blocksMove: true, hazard: 'Sturz', opening: true },
]

export const TERRAIN_BY_ID = new Map(TERRAINS.map((t) => [t.id, t]))

export type ObjectCategory = 'natur' | 'einrichtung' | 'werkstatt' | 'dungeon' | 'draussen' | 'besonders'
export type ObjectDef = Effects & {
  id: string
  label: string
  category: ObjectCategory
  /** Standardgröße in Feldern (so ist auch die Grafik gezeichnet) */
  w: number
  h: number
  /** standardmäßig nur für den DM sichtbar (Falle) */
  hidden?: boolean
  /** Lichtquelle: heller Radius in m (dämmrig noch einmal so weit) */
  light?: number
}

export const OBJECT_CATEGORIES: { value: ObjectCategory; label: string }[] = [
  { value: 'natur', label: 'Natur' },
  { value: 'einrichtung', label: 'Einrichtung' },
  { value: 'werkstatt', label: 'Läden & Werkstatt' },
  { value: 'dungeon', label: 'Dungeon' },
  { value: 'draussen', label: 'Draußen' },
  { value: 'besonders', label: 'Schiff & Magie' },
]

export const OBJECTS: ObjectDef[] = [
  { id: 'tree_oak', label: 'Laubbaum', category: 'natur', w: 2, h: 2, cover: 'three_quarters', blocksSight: true },
  { id: 'tree_pine', label: 'Nadelbaum', category: 'natur', w: 2, h: 2, cover: 'three_quarters', blocksSight: true },
  { id: 'bush', label: 'Busch', category: 'natur', w: 1, h: 1, difficult: true, cover: 'half' },
  { id: 'rock_small', label: 'Fels', category: 'natur', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'rock_large', label: 'Großer Fels', category: 'natur', w: 2, h: 2, blocksMove: true, cover: 'three_quarters', blocksSight: true },
  { id: 'log', label: 'Baumstamm', category: 'natur', w: 2, h: 1, difficult: true, cover: 'half' },
  { id: 'mushrooms', label: 'Pilze', category: 'natur', w: 1, h: 1 },
  { id: 'table_round', label: 'Runder Tisch', category: 'einrichtung', w: 1, h: 1, difficult: true, cover: 'half' },
  { id: 'table_long', label: 'Langer Tisch', category: 'einrichtung', w: 2, h: 1, difficult: true, cover: 'half' },
  { id: 'chair', label: 'Stuhl', category: 'einrichtung', w: 1, h: 1 },
  { id: 'bench', label: 'Bank', category: 'einrichtung', w: 2, h: 1, difficult: true },
  { id: 'bed', label: 'Bett', category: 'einrichtung', w: 1, h: 2, difficult: true, cover: 'half' },
  { id: 'shelf', label: 'Regal', category: 'einrichtung', w: 2, h: 1, blocksMove: true, cover: 'three_quarters' },
  { id: 'counter', label: 'Theke', category: 'einrichtung', w: 3, h: 1, blocksMove: true, cover: 'half' },
  { id: 'fireplace', label: 'Kamin', category: 'einrichtung', w: 2, h: 1, blocksMove: true, hazard: 'Feuer', light: 6 },
  { id: 'barrel', label: 'Fass', category: 'einrichtung', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'crate', label: 'Kiste', category: 'einrichtung', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'chest', label: 'Truhe', category: 'einrichtung', w: 1, h: 1, difficult: true },
  { id: 'throne', label: 'Thron', category: 'einrichtung', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'candelabra', label: 'Kerzenleuchter', category: 'einrichtung', w: 1, h: 1, light: 1.5 },
  { id: 'pillar', label: 'Säule', category: 'dungeon', w: 1, h: 1, blocksMove: true, cover: 'three_quarters', blocksSight: true },
  { id: 'statue', label: 'Statue', category: 'dungeon', w: 1, h: 1, blocksMove: true, cover: 'three_quarters' },
  { id: 'altar', label: 'Altar', category: 'dungeon', w: 2, h: 1, blocksMove: true, cover: 'half' },
  { id: 'sarcophagus', label: 'Sarkophag', category: 'dungeon', w: 1, h: 2, blocksMove: true, cover: 'half' },
  { id: 'stalagmite', label: 'Stalagmit', category: 'dungeon', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'rubble_pile', label: 'Schutthaufen', category: 'dungeon', w: 1, h: 1, difficult: true, cover: 'half' },
  { id: 'bones', label: 'Knochen', category: 'dungeon', w: 1, h: 1 },
  { id: 'web', label: 'Spinnennetz', category: 'dungeon', w: 1, h: 1, difficult: true },
  { id: 'stairs_down', label: 'Treppe abwärts', category: 'dungeon', w: 1, h: 2 },
  { id: 'stairs_up', label: 'Treppe aufwärts', category: 'dungeon', w: 1, h: 2 },
  { id: 'ladder', label: 'Leiter', category: 'dungeon', w: 1, h: 1 },
  { id: 'trapdoor', label: 'Falltür', category: 'dungeon', w: 1, h: 1 },
  { id: 'trap', label: 'Falle', category: 'dungeon', w: 1, h: 1, hidden: true, hazard: 'Falle' },
  { id: 'campfire', label: 'Lagerfeuer', category: 'draussen', w: 1, h: 1, hazard: 'Feuer', light: 6 },
  { id: 'tent', label: 'Zelt', category: 'draussen', w: 2, h: 2, blocksMove: true, blocksSight: true, cover: 'total' },
  { id: 'wagon', label: 'Wagen', category: 'draussen', w: 2, h: 3, blocksMove: true, cover: 'three_quarters' },
  { id: 'well', label: 'Brunnen', category: 'draussen', w: 2, h: 2, blocksMove: true, cover: 'half' },
  { id: 'fence', label: 'Zaun', category: 'draussen', w: 1, h: 1, cover: 'half', difficult: true },
  { id: 'bridge', label: 'Brücke', category: 'draussen', w: 2, h: 1 },
  { id: 'boat', label: 'Boot', category: 'draussen', w: 2, h: 3 },
  // Läden, Werkstätten, Tempel, Friedhof, Schiff, Magie (Grafiken: objectArtMore.ts)
  { id: 'tree_dead', label: 'Toter Baum', category: 'natur', w: 2, h: 2, cover: 'half' },
  { id: 'reeds', label: 'Schilf', category: 'natur', w: 1, h: 1, difficult: true },
  { id: 'bookshelf', label: 'Bücherregal', category: 'einrichtung', w: 2, h: 1, blocksMove: true, cover: 'three_quarters', blocksSight: true },
  { id: 'desk', label: 'Schreibtisch', category: 'einrichtung', w: 2, h: 1, difficult: true, cover: 'half', light: 1.5 },
  { id: 'pew', label: 'Kirchenbank', category: 'einrichtung', w: 3, h: 1, difficult: true, cover: 'half' },
  { id: 'torch_wall', label: 'Wandfackel', category: 'einrichtung', w: 1, h: 1, light: 6 },
  { id: 'sack', label: 'Säcke', category: 'einrichtung', w: 1, h: 1, difficult: true, cover: 'half' },
  { id: 'anvil', label: 'Amboss', category: 'werkstatt', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'forge', label: 'Esse', category: 'werkstatt', w: 2, h: 2, blocksMove: true, cover: 'three_quarters', hazard: 'Feuer', light: 3 },
  { id: 'workbench', label: 'Werkbank', category: 'werkstatt', w: 2, h: 1, blocksMove: true, cover: 'half' },
  { id: 'weapon_rack', label: 'Waffenständer', category: 'werkstatt', w: 2, h: 1, blocksMove: true, cover: 'half' },
  { id: 'armor_stand', label: 'Rüstungsständer', category: 'werkstatt', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'display_case', label: 'Vitrine', category: 'werkstatt', w: 2, h: 1, blocksMove: true, cover: 'half' },
  { id: 'cauldron', label: 'Kessel', category: 'werkstatt', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'alchemy_table', label: 'Alchemietisch', category: 'werkstatt', w: 2, h: 1, blocksMove: true, cover: 'half' },
  { id: 'training_dummy', label: 'Übungspuppe', category: 'werkstatt', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'brazier', label: 'Kohlebecken', category: 'dungeon', w: 1, h: 1, blocksMove: true, hazard: 'Feuer', light: 3 },
  { id: 'mine_cart', label: 'Lore', category: 'dungeon', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'market_stall', label: 'Marktstand', category: 'draussen', w: 2, h: 2, blocksMove: true, cover: 'three_quarters' },
  { id: 'lamp_post', label: 'Laternenpfahl', category: 'draussen', w: 1, h: 1, blocksMove: true, light: 9 },
  { id: 'hay', label: 'Heuballen', category: 'draussen', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'trough', label: 'Tränke', category: 'draussen', w: 2, h: 1, blocksMove: true, cover: 'half' },
  { id: 'gravestone', label: 'Grabstein', category: 'draussen', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'grave', label: 'Offenes Grab', category: 'draussen', w: 1, h: 2, difficult: true, hazard: 'Grube' },
  { id: 'menhir', label: 'Menhir', category: 'draussen', w: 1, h: 1, blocksMove: true, cover: 'three_quarters', blocksSight: true },
  { id: 'mast', label: 'Mast', category: 'besonders', w: 1, h: 1, blocksMove: true, cover: 'three_quarters' },
  { id: 'ship_wheel', label: 'Steuerrad', category: 'besonders', w: 1, h: 1, blocksMove: true, cover: 'half' },
  { id: 'cannon', label: 'Kanone', category: 'besonders', w: 1, h: 2, blocksMove: true, cover: 'half' },
  { id: 'hammock', label: 'Hängematte', category: 'besonders', w: 1, h: 2, difficult: true },
  { id: 'telescope', label: 'Teleskop', category: 'besonders', w: 1, h: 1, blocksMove: true },
  { id: 'magic_circle', label: 'Zauberkreis', category: 'besonders', w: 3, h: 3, light: 1.5 },
]

export const OBJECT_BY_ID = new Map(OBJECTS.map((o) => [o.id, o]))

export type WallKind = 'wall' | 'door' | 'door_open' | 'door_locked' | 'secret_door' | 'window' | 'portcullis' | 'curtain' | 'railing'

export const WALL_KINDS: { value: WallKind; label: string; dmOnly?: boolean; blocksMove: boolean }[] = [
  { value: 'wall', label: 'Wand', blocksMove: true },
  { value: 'door', label: 'Tür (zu)', blocksMove: true },
  { value: 'door_open', label: 'Tür (offen)', blocksMove: false },
  { value: 'door_locked', label: 'Tür (verschlossen)', blocksMove: true, dmOnly: true },
  { value: 'secret_door', label: 'Geheimtür', blocksMove: true, dmOnly: true },
  { value: 'window', label: 'Fenster', blocksMove: true },
  { value: 'portcullis', label: 'Fallgitter', blocksMove: true },
  { value: 'curtain', label: 'Vorhang', blocksMove: false },
  { value: 'railing', label: 'Geländer', blocksMove: true },
]

/** Reihenfolge beim Durchschalten einer Tür per Klick. */
export const DOOR_CYCLE: WallKind[] = ['door', 'door_open', 'door_locked', 'secret_door', 'window', 'portcullis', 'curtain', 'wall']

export function effectSummary(e: Effects): string {
  const parts: string[] = []
  if (e.blocksMove) parts.push('nicht betretbar')
  if (e.difficult) parts.push('schwieriges Gelände')
  if (e.swim) parts.push('schwimmen')
  if (e.cover === 'half') parts.push('halbe Deckung')
  if (e.cover === 'three_quarters') parts.push('Dreivierteldeckung')
  if (e.cover === 'total') parts.push('volle Deckung')
  if (e.hazard) parts.push(e.hazard)
  if (e.opening) parts.push('Sicht zum Stockwerk darunter')
  return parts.join(' · ')
}
