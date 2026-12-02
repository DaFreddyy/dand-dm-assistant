import { useEffect } from 'react'
import { fetchUpdateInfo, useAppSettings } from '@/api/system'
import { useAbout } from '@/stores/about'
import { useToasts } from '@/stores/toast'

let checked = false

/** Opt-in (Standard aus): einmal pro Start nach Updates fragen, bei neuer Version dezenter Hinweis. */
export function useStartupUpdateCheck() {
  const { data: settings } = useAppSettings()
  const enabled = settings?.check_updates_on_start === true
  useEffect(() => {
    if (!enabled || checked) return
    checked = true
    fetchUpdateInfo()
      .then((info) => {
        if (!info.newer || !info.latest) return
        useToasts
          .getState()
          .show(`Version ${info.latest} ist verfügbar`, { label: 'Ansehen', run: () => useAbout.getState().setOpen(true) }, 12_000)
      })
      .catch(() => {
        // offline o. Ä. – beim Start bewusst still
      })
  }, [enabled])
}

/** Nur für Tests. */
export function resetStartupUpdateCheck() {
  checked = false
}
