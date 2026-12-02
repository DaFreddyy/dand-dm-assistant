import { useCallback, useRef, useState } from 'react'
import { useAutosave } from './useAutosave'

/**
 * Lokaler Entwurf eines Eintrags + Autosave geänderter Felder.
 * Jede Änderung landet sofort im Entwurf (flüssiges Tippen) und wird gesammelt
 * als PATCH mit nur den geänderten Feldern gespeichert.
 */
export function useEntityDraft<T extends object>(initial: T, save: (patch: Partial<T>) => Promise<unknown>) {
  const [draft, setDraft] = useState<T>(initial)
  const patchRef = useRef<Partial<T>>({})

  const autosave = useAutosave<Partial<T>>(async (patch) => {
    if (patchRef.current === patch) patchRef.current = {}
    await save(patch)
  })

  const set = useCallback(
    <K extends keyof T>(key: K, value: T[K]) => {
      setDraft((d) => ({ ...d, [key]: value }))
      patchRef.current = { ...patchRef.current, [key]: value }
      autosave.schedule(patchRef.current)
    },
    [autosave],
  )

  /** Nur den Entwurf ändern, ohne zu speichern (z. B. nach einem eigenen PATCH) */
  const replace = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    if (key in patchRef.current) {
      const { [key]: _drop, ...rest } = patchRef.current
      patchRef.current = rest as Partial<T>
    }
  }, [])

  return { draft, set, replace, state: autosave.state, flush: autosave.flush }
}
