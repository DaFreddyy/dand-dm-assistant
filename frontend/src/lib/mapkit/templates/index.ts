import { CAVES } from './caves'
import { DUNGEONS } from './dungeons'
import { FORTRESS } from './fortress'
import type { MapTemplate } from './build'
import { SETTLEMENT } from './settlement'
import { SHOPS } from './shops'
import { SPECIAL } from './special'
import { TAVERNS } from './taverns'
import { WILDERNESS } from './wilderness'

export { TEMPLATE_CATEGORIES, type MapTemplate, type TemplateCategory } from './build'

/** Alle mitgelieferten Kartenvorlagen (eigene Entwürfe, im Repo). */
export const MAP_TEMPLATES: MapTemplate[] = [...TAVERNS, ...SHOPS, ...SETTLEMENT, ...CAVES, ...DUNGEONS, ...FORTRESS, ...SPECIAL, ...WILDERNESS]

export const TEMPLATE_BY_KEY = new Map(MAP_TEMPLATES.map((t) => [t.key, t]))
