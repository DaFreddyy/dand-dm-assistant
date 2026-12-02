import { type DragEvent, useState } from 'react'
import type { NPC } from '@/api/entities'
import { applyTemplatePatch, ownStats, TEMPLATE_DRAG_TYPE, usePatchNpc, useStatTemplates } from '@/api/statTemplates'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

/** Ablagefläche für gezogene Vorlagen */
export function useTemplateDrop(onDrop: (templateId: number) => void) {
  const [over, setOver] = useState(false)
  const accepts = (e: DragEvent) => e.dataTransfer.types.includes(TEMPLATE_DRAG_TYPE)
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!accepts(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
        if (!over) setOver(true)
      },
      onDragLeave: () => setOver(false),
      onDrop: (e: DragEvent) => {
        setOver(false)
        const id = Number(e.dataTransfer.getData(TEMPLATE_DRAG_TYPE))
        if (!accepts(e) || !id) return
        e.preventDefault()
        onDrop(id)
      },
    },
  }
}

/**
 * Vorlage auf einen NPC anwenden: verknüpft ihn und leert seine eigenen Stat-Werte, damit die der
 * Vorlage gelten. Rückgängig stellt die vorherigen Werte und Verknüpfung wieder her.
 */
export function useApplyTemplate() {
  const patch = usePatchNpc()
  const toast = useToasts((s) => s.show)
  const cid = useApp((s) => s.campaignId)
  const { data: templates = [] } = useStatTemplates(cid)
  return async (npc: NPC, templateId: number) => {
    const before = ownStats(npc)
    const updated = await patch.mutateAsync({ id: npc.id, body: applyTemplatePatch(templateId) })
    const name = templates.find((t) => t.id === templateId)?.name ?? updated.template_name ?? 'Vorlage'
    toast(`„${name}“ auf „${npc.name}“ angewendet`, {
      label: 'Rückgängig',
      run: () => patch.mutate({ id: npc.id, body: before }),
    })
    return updated
  }
}
