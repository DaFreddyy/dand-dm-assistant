import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { useCampaigns } from '@/api/campaigns'
import { MentionMenu } from '@/components/MentionMenu'
import { QuickCapture } from '@/components/QuickCapture'
import { Toaster } from '@/components/Toaster'
import { WelcomePage } from '@/pages/WelcomePage'
import { usePresent } from '@/api/world'
import { PlayerView } from '@/components/PlayerView'
import { useHotkey } from '@/hooks/useHotkey'
import { HouseRuleEditor } from '@/components/rules/HouseRuleEditor'
import { HouseRulesSync } from '@/components/rules/HouseRulesSync'
import { RuleHoverPreview } from '@/components/rules/RuleHoverPreview'
import { RuleOverlay } from '@/components/rules/RuleOverlay'
import { prepareRuleSearchWhenIdle } from '@/rules/useRulebooks'
import { useApp, usePlayerMode } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useToasts } from '@/stores/toast'
import { CommandPalette } from './CommandPalette'
import { ContextPanel } from './ContextPanel'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'

export function AppShell() {
  const { theme, campaignId, setCampaign, contextPanelOpen } = useApp()
  const campaigns = useCampaigns()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const playerMode = usePlayerMode()
  const { pathname } = useLocation()
  // Spieltisch und Kartenansicht brauchen die volle Breite
  const hideContext = pathname === '/spieltisch' || /^\/karten\/\d+/.test(pathname)
  const present = usePresent()
  const toast = useToasts((s) => s.show)
  const openRule = useRules((s) => s.openRule)
  useHotkey('f9', playerMode.toggle)
  useHotkey('alt+r', () => openRule())
  useEffect(() => prepareRuleSearchWhenIdle(), [])
  useHotkey('alt+b', () => present.mutate({ mode: 'blank' }, { onSuccess: () => toast('Schwarzbild für die Spieler') }))

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Gespeicherte Kampagne existiert nicht mehr → erste verfügbare wählen
  useEffect(() => {
    if (!campaigns.data) return
    if (!campaigns.data.some((c) => c.id === campaignId)) setCampaign(campaigns.data[0]?.id ?? null)
  }, [campaigns.data, campaignId, setCampaign])

  if (campaigns.isError) {
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div>
          <p className="font-semibold">Backend nicht erreichbar</p>
          <p className="text-sm text-muted">Läuft der DM-Assistent? Starte ihn mit „uv run dm-assistant“.</p>
        </div>
      </div>
    )
  }
  if (campaigns.isPending) return null
  if (campaigns.data.length === 0) return <WelcomePage />

  if (playerMode.on) {
    return (
      <PlayerView
        banner={
          <button
            onClick={() => playerMode.set(false)}
            className="fixed top-2 right-2 rounded bg-white/10 px-2 py-1 text-[11px] text-white/50 hover:text-white"
          >
            SPIELERANSICHT · F9 zurück
          </button>
        }
      />
    )
  }

  return (
    <div className="flex h-full">
      <Sidebar onOpenPalette={() => setPaletteOpen(true)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TabBar />
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1 overflow-y-auto">
            <Outlet />
          </main>
          {contextPanelOpen && !hideContext && <ContextPanel />}
        </div>
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <RuleOverlay />
      <HouseRuleEditor />
      <HouseRulesSync />
      <RuleHoverPreview />
      <Toaster />
      <MentionMenu />
      <QuickCapture />
    </div>
  )
}
