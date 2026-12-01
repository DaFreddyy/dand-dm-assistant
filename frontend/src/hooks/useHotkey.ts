import { useEffect, useRef } from 'react'

/** Tastenkürzel, z. B. useHotkey('alt+n', neuAnlegen). Greift nicht, solange ein Dialog offen ist. */
export function useHotkey(combo: string, handler: () => void) {
  const ref = useRef(handler)
  useEffect(() => {
    ref.current = handler
  })

  useEffect(() => {
    const parts = combo.toLowerCase().split('+')
    const key = parts.pop()!
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (parts.includes('alt') !== e.altKey) return
      if (parts.includes('ctrl') !== (e.ctrlKey || e.metaKey)) return
      if (parts.includes('shift') !== e.shiftKey) return
      if (e.key.toLowerCase() !== key && e.code.toLowerCase() !== `key${key}`) return
      e.preventDefault()
      ref.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [combo])
}
