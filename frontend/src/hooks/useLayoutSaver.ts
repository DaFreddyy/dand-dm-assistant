import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef } from 'react'
import { type Layout, LayoutConflict, type LayoutIO, saveLayout } from '@/api/mapkit'
import { useToasts } from '@/stores/toast'

/**
 * Änderungen an einer gebauten Karte außerhalb des Editors (Kampfkarte: Tür öffnen, Gelände).
 * Zeigt sofort den neuen Stand (Query-Cache) und speichert der Reihe nach – schnelle
 * Folgeänderungen werden zusammengefasst, die Revision kommt immer aus dem letzten Speichern.
 */
export function useLayoutSaver(mapId: number) {
  const qc = useQueryClient()
  const toast = useToasts((s) => s.show)
  const key = ['map-layout', mapId]
  const pending = useRef<Layout | null>(null)
  const running = useRef(false)

  const flush = useCallback(async () => {
    running.current = true
    try {
      while (pending.current) {
        const next = pending.current
        pending.current = null
        const revision = qc.getQueryData<LayoutIO>(key)?.revision ?? 0
        const res = await saveLayout(mapId, { cols: next.cols, rows: next.rows, data: next.data, revision })
        const still = pending.current as Layout | null
        qc.setQueryData<LayoutIO>(key, still ? { ...res, cols: still.cols, rows: still.rows, data: still.data } : res)
      }
    } catch (e) {
      pending.current = null
      toast(e instanceof LayoutConflict ? 'Karte wurde woanders geändert – neu geladen' : 'Karte konnte nicht gespeichert werden')
      void qc.invalidateQueries({ queryKey: key })
    } finally {
      running.current = false
      void qc.invalidateQueries({ queryKey: ['player'] })
      void qc.invalidateQueries({ queryKey: ['map', mapId] })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapId, qc, toast])

  return useCallback(
    (next: Layout) => {
      qc.setQueryData<LayoutIO>(key, (old) => (old ? { ...old, cols: next.cols, rows: next.rows, data: next.data } : old))
      pending.current = next
      if (!running.current) void flush()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mapId, qc, flush],
  )
}
