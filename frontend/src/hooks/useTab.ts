import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { useApp } from '@/stores/app'

/** Registriert die aktuelle Seite als Tab (bzw. aktualisiert ihren Titel). */
export function useTab(title: string | undefined) {
  const { pathname } = useLocation()
  const openTab = useApp((s) => s.openTab)
  // Bei Kampagnenwechsel werden die Tabs geleert → aktuelle Seite neu registrieren
  const campaignId = useApp((s) => s.campaignId)
  useEffect(() => {
    if (title) openTab({ path: pathname, title })
    document.title = title ? `${title} · DM-Assistent` : 'DM-Assistent'
  }, [pathname, title, openTab, campaignId])
}
