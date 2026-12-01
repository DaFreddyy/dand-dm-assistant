import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { SaveState } from '@/components/ui'

/**
 * Autosave: Änderungen werden nach kurzer Pause automatisch gespeichert – kein Speichern-Knopf.
 * Beim Verlassen der Seite wird ein noch offener Speichervorgang sofort ausgeführt.
 */
export function useAutosave<T>(save: (value: T) => Promise<unknown>, delay = 500) {
  const [state, setState] = useState<SaveState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<{ value: T } | null>(null)
  const saveRef = useRef(save)
  useLayoutEffect(() => {
    saveRef.current = save
  })

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const job = pending.current
    if (!job) return
    pending.current = null
    setState('saving')
    try {
      await saveRef.current(job.value)
      setState(pending.current ? 'pending' : 'saved')
    } catch {
      setState('error')
    }
  }, [])

  const schedule = useCallback(
    (value: T) => {
      pending.current = { value }
      setState('pending')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(flush, delay)
    },
    [delay, flush],
  )

  useEffect(() => {
    const onHide = () => void flush()
    window.addEventListener('beforeunload', onHide)
    return () => {
      window.removeEventListener('beforeunload', onHide)
      void flush()
    }
  }, [flush])

  return { schedule, flush, state }
}
