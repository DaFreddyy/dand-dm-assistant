import { useEffect, useRef, useState } from 'react'
import { useMentionMenu } from '@/stores/mentionMenu'

/** Tippt der Nutzer gerade in ein Feld? Dann gehören Tasten wie „E“ dem Feld. */
function typing(target: EventTarget | null) {
  const el = target as HTMLElement | null
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}

/** Feld im Formular über seine Beschriftung finden und fokussieren (nach dem Umschalten). */
export function focusFieldByLabel(label: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = Array.from(document.querySelectorAll('label')).find((l) => l.textContent?.trim() === label)
      const field = el?.htmlFor ? document.getElementById(el.htmlFor) : null
      if (!field) return
      field.scrollIntoView({ block: 'center' })
      field.focus()
    }),
  )
}

/**
 * Lesen oder Bearbeiten (Nutzbarkeit Phase 3): Einträge öffnen zum Lesen, „E“ oder Doppelklick
 * auf einen Abschnitt schaltet ins Formular, „Fertig“ oder Esc zurück. Neue oder fast leere
 * Einträge öffnen gleich im Formular – wer anlegt, will tippen.
 */
export function useReadMode(empty: boolean, onLeave?: () => unknown) {
  const [editing, setEditing] = useState(empty)
  const leave = useRef(onLeave)
  useEffect(() => {
    leave.current = onLeave
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open], [role=dialog]')) return
      if (!editing && e.key.toLowerCase() === 'e' && !typing(e.target)) {
        e.preventDefault()
        setEditing(true)
      } else if (editing && e.key === 'Escape') {
        // offenes @/#-Menü schließt der Editor selbst
        if (useMentionMenu.getState().open) return
        // erst das Feld verlassen, beim zweiten Esc zurück zur Leseansicht
        if (typing(e.target)) {
          ;(e.target as HTMLElement).blur()
          return
        }
        void leave.current?.()
        setEditing(false)
      }
    }
    // Capture-Phase: der Texteditor fängt Esc sonst ab, bevor wir es sehen
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [editing])
  return {
    editing,
    edit: (label?: string) => {
      setEditing(true)
      if (label) focusFieldByLabel(label)
    },
    done: () => {
      void leave.current?.()
      setEditing(false)
    },
  }
}
