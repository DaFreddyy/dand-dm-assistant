import { Moon, MonitorPlay, MonitorUp, Plus, Radio, Search, Sun, Swords } from 'lucide-react'
import { openPresentationWindow, usePlayerState } from '@/api/world'
import { useState } from 'react'
import { NavLink } from 'react-router'
import { useCampaigns } from '@/api/campaigns'
import { Button, Kbd } from '@/components/ui'
import { NewCampaignDialog } from '@/components/NewCampaignDialog'
import { MusicButton } from '@/components/music/MusicButton'
import { DiceButton } from '@/components/DicePanel'
import { AboutButton, UpdateDialog } from '@/components/UpdateDialog'
import { cn } from '@/lib/utils'
import { CURRENT_PHASE, MODULES } from '@/modules'
import { useApp, usePlayerMode } from '@/stores/app'

export function Sidebar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { campaignId, setCampaign, theme, toggleTheme } = useApp()
  const { data: campaigns = [] } = useCampaigns()
  const [newOpen, setNewOpen] = useState(false)
  const togglePlayer = usePlayerMode((s) => s.toggle)
  const { data: player } = usePlayerState(5000)

  return (
    <aside className="wood flex w-60 shrink-0 flex-col border-r-2 border-border shadow-[inset_-1px_0_0_rgb(255_255_255/0.06)]">
      <div className="border-b border-border p-3">
        <div className="mb-2 flex items-center gap-2 font-display text-[15px] font-bold tracking-wide">
          <img src="/favicon.svg" alt="" className="size-5" />
          DM-Assistent
        </div>
        <div className="flex gap-1">
          <select
            aria-label="Kampagne wählen"
            className="h-8 min-w-0 flex-1 rounded-md border border-border bg-panel-2 px-2 text-sm"
            value={campaignId ?? ''}
            onChange={(e) => setCampaign(e.target.value ? Number(e.target.value) : null)}
          >
            {campaigns.length === 0 && <option value="">Keine Kampagne</option>}
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button size="icon" onClick={() => setNewOpen(true)} aria-label="Neue Kampagne" title="Neue Kampagne">
            <Plus className="size-4" />
          </Button>
        </div>
      </div>

      <button
        onClick={onOpenPalette}
        className="mx-3 mt-3 flex h-8 items-center gap-2 rounded-md border border-border bg-panel-2 px-2 text-sm text-muted hover:text-fg"
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">Suchen…</span>
        <Kbd>Strg K</Kbd>
      </button>

      <nav className="flex-1 overflow-y-auto p-2">
        {MODULES.map((m) => (
          <NavLink
            key={m.path}
            to={m.path}
            end={m.path === '/'}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg',
                isActive && 'bg-panel-2 font-medium text-fg',
              )
            }
          >
            <m.icon className="size-4" />
            <span className="flex-1">{m.label}</span>
            {m.phase > CURRENT_PHASE && !m.ready && <span className="text-[10px] text-muted/70">P{m.phase}</span>}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-1 border-t border-border p-2">
        <button
          onClick={togglePlayer}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg"
        >
          <MonitorPlay className="size-4" />
          <span className="flex-1 text-left">Spieleransicht</span>
          {player && player.mode !== 'blank' && (
            <span className="size-2 rounded-full bg-success" title={player.map ? `Gezeigt: ${player.map.name}` : 'Spieler sehen gerade etwas'} />
          )}
          <Kbd>F9</Kbd>
        </button>
        <button
          onClick={openPresentationWindow}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg"
        >
          <MonitorUp className="size-4" />
          Präsentationsfenster
        </button>
        <MusicButton />
        <DiceButton />
        <NavLink
          to="/spieltisch"
          className={({ isActive }) =>
            cn(
              'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-accent hover:bg-panel-2',
              isActive && 'bg-accent/15',
            )
          }
        >
          <Radio className="size-4" />
          Sitzungsmodus
        </NavLink>
        <NavLink
          to="/kampf"
          className={({ isActive }) =>
            cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg', isActive && 'bg-panel-2 text-fg')
          }
        >
          <Swords className="size-4" />
          Kampfkarte
        </NavLink>
        <button
          onClick={toggleTheme}
          className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg"
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          {theme === 'dark' ? 'Pergament (hell)' : 'Taverne (dunkel)'}
        </button>
        <AboutButton />
      </div>

      <NewCampaignDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <UpdateDialog />
    </aside>
  )
}
