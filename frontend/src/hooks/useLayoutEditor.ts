import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, unwrap } from '@/api/client'
import { type Layout, LayoutConflict, type LayoutIO, saveLayout } from '@/api/mapkit'
import { normalize } from '@/lib/mapkit/edit'

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error' | 'conflict'

const HISTORY = 100
const DELAY_MS = 700

/**
 * Bearbeitungsstand einer gebauten Karte: Rückgängig/Wiederholen (Schnappschüsse) und
 * Autosave mit Revision. Ein Strich (Pinsel ziehen, Objekt verschieben) ist ein Schritt.
 */
export function useLayoutEditor(mapId: number, initial: LayoutIO) {
  const qc = useQueryClient()
  const [layout, setLayout] = useState<Layout>(() => normalize(initial))
  const current = useRef(layout)
  const past = useRef<Layout[]>([])
  const future = useRef<Layout[]>([])
  const stroke = useRef<{ pushed: boolean } | null>(null)
  const revision = useRef(initial.revision ?? 0)
  const saved = useRef<Layout>(layout)
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [history, setHistory] = useState({ canUndo: false, canRedo: false })
  const [savedLayout, setSavedLayout] = useState<Layout>(layout)

  const set = useCallback((next: Layout) => {
    current.current = next
    setLayout(next)
    setHistory({ canUndo: past.current.length > 0, canRedo: future.current.length > 0 })
  }, [])

  /** Änderung anwenden; außerhalb eines Strichs ist jede Änderung ein eigener Schritt. */
  const apply = useCallback(
    (fn: (l: Layout) => Layout) => {
      const prev = current.current
      const next = fn(prev)
      if (next === prev) return
      if (!stroke.current || !stroke.current.pushed) {
        past.current = [...past.current.slice(-(HISTORY - 1)), prev]
        future.current = []
        if (stroke.current) stroke.current.pushed = true
      }
      set(next)
    },
    [set],
  )

  const beginStroke = useCallback(() => {
    stroke.current = { pushed: false }
  }, [])
  const endStroke = useCallback(() => {
    stroke.current = null
  }, [])

  const undo = useCallback(() => {
    const prev = past.current.at(-1)
    if (!prev) return
    past.current = past.current.slice(0, -1)
    future.current = [current.current, ...future.current]
    set(prev)
  }, [set])

  const redo = useCallback(() => {
    const next = future.current[0]
    if (!next) return
    future.current = future.current.slice(1)
    past.current = [...past.current, current.current]
    set(next)
  }, [set])

  const save = useCallback(
    async (force = false) => {
      const snapshot = current.current
      if (snapshot === saved.current && !force) return
      setStatus('saving')
      try {
        const res = await saveLayout(mapId, { cols: snapshot.cols, rows: snapshot.rows, data: snapshot.data, revision: revision.current })
        revision.current = res.revision ?? revision.current + 1
        saved.current = snapshot
        setSavedLayout(snapshot)
        qc.setQueryData(['map-layout', mapId], res)
        void qc.invalidateQueries({ queryKey: ['map', mapId] })
        void qc.invalidateQueries({ queryKey: ['maps'] })
        void qc.invalidateQueries({ queryKey: ['player'] })
        setStatus(current.current === snapshot ? 'saved' : 'pending')
      } catch (e) {
        setStatus(e instanceof LayoutConflict ? 'conflict' : 'error')
      }
    },
    [mapId, qc],
  )

  // Autosave: kurz nach der letzten Änderung
  const statusRef = useRef(status)
  useEffect(() => {
    statusRef.current = status
  }, [status])
  useEffect(() => {
    if (layout === savedLayout || status === 'conflict') return
    const t = window.setTimeout(() => void save(), DELAY_MS)
    return () => window.clearTimeout(t)
  }, [layout, savedLayout, status, save])

  // Beim Verlassen nichts verlieren
  useEffect(() => {
    const flush = () => {
      if (current.current !== saved.current && statusRef.current !== 'conflict') void save()
    }
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [save])

  /** Bei Konflikt: eigenen Stand trotzdem speichern (überschreibt den anderen). */
  const overwrite = useCallback(async () => {
    const fresh = unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: mapId } } }))
    revision.current = fresh.revision ?? revision.current
    await save(true)
  }, [mapId, save])

  /** Bei Konflikt: gespeicherten Stand laden und eigene Änderungen verwerfen. */
  const reload = useCallback(
    (fresh: LayoutIO) => {
      revision.current = fresh.revision ?? 0
      const l = normalize(fresh)
      saved.current = l
      setSavedLayout(l)
      past.current = []
      future.current = []
      set(l)
      setStatus('saved')
    },
    [set],
  )

  const dirty = layout !== savedLayout
  return {
    layout,
    apply,
    beginStroke,
    endStroke,
    undo,
    redo,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    status: dirty && status === 'saved' ? ('pending' as const) : status,
    save,
    overwrite,
    reload,
  }
}
