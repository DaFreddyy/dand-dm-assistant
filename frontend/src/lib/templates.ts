import type { DragEvent } from 'react'
import { type StatTemplate, TEMPLATE_DRAG_TYPE } from '@/api/statTemplates'

/** Kurzinfo einer Vorlage: „HG 1/8 · RK 12 · TP 11“ */
export function templateSummary(t: Pick<StatTemplate, 'challenge' | 'ac' | 'hp_max'>): string {
  return [t.challenge && `HG ${t.challenge}`, t.ac != null && `RK ${t.ac}`, t.hp_max != null && `TP ${t.hp_max}`]
    .filter(Boolean)
    .join(' · ')
}

export function startTemplateDrag(e: DragEvent, t: Pick<StatTemplate, 'id' | 'name'>) {
  e.dataTransfer.setData(TEMPLATE_DRAG_TYPE, String(t.id))
  e.dataTransfer.setData('text/plain', t.name)
  e.dataTransfer.effectAllowed = 'copyLink'
}
