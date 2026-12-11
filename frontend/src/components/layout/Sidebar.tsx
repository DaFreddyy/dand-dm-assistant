import { ChevronDown, Moon, MonitorPlay, MonitorUp, Plus, Radio, Search, Sun, Swords } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { openPresentationWindow, usePlayerState } from '@/api/world'
import { NavLink, useLocation } from 'react-router'
import { useCampaigns } from '@/api/campaigns'
import { Button, Kbd } from '@/components/ui'
import { NewCampaignDialog } from '@/components/NewCampaignDialog'
import { MusicButton } from '@/components/music/MusicButton'
import { DiceButton } from '@/components/DicePanel'
import { AboutButton, UpdateDialog } from '@/components/UpdateDialog'
import { cn } from '@/lib/utils'
import { CURRENT_PHASE, MODULES } from '@/modules'
import { type SidebarGroup, useLayout } from '@/stores/layout'
import { useApp, usePlayerMode } from '@/stores/app'

export function Sidebar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { campaignId, setCampaign, theme, toggleTheme } = useApp()
  const { data: campaigns = [] } = useCampaigns()
  const [newOpen, setNewOpen] = useState(false)
  const togglePlayer = usePlayerMode((s) => s.toggle)
  const { data: player } = usePlayerState(5000)
  const { pathname } = useLocation()
  const activeGroup = GROUPS.find((g) => g.paths.some((p) => pathname === p || pathname.startsWith(`${p}/`)))?.id
  const focusGroup = useLayout((s) => s.focusGroup)
  // Seite aus einer Gruppe geöffnet → nur diese Gruppe offen (sonst scrollt die Leiste am Laptop)
  useEffect(() => {
    if (activeGroup) focusGroup(activeGroup)
  }, [activeGroup, focusGroup])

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

      <nav className="flex-1 overflow-y-auto p-2" aria-label="Navigation">
        <ModuleLink path="/" />
        <Group id="table" label="Am Tisch">
          <NavLink to="/spieltisch" className={({ isActive }) => cn(ITEM, 'font-medium text-accent hover:text-accent', isActive && 'bg-accent/15')}>
            <Radio className="size-4" />
            Spieltisch
          </NavLink>
          <NavLink to="/kampf" className={({ isActive }) => cn(ITEM, isActive && 'bg-panel-2 font-medium text-fg')}>
            <Swords className="size-4" />
            Kampfkarte
          </NavLink>
          <button onClick={togglePlayer} className={ITEM} title="Spieleransicht in diesem Fenster ein-/ausschalten">
            <MonitorPlay className="size-4" />
            <span className="flex-1 text-left">Spieleransicht</span>
            {player && player.mode !== 'blank' && (
              <span className="size-2 rounded-full bg-success" title={player.map ? `Gezeigt: ${player.map.name}` : 'Spieler sehen gerade etwas'} />
            )}
            <Kbd>F9</Kbd>
          </button>
          <button onClick={openPresentationWindow} className={ITEM} title="Spieleransicht in einem eigenen Fenster (für Beamer oder zweiten Bildschirm)">
            <MonitorUp className="size-4" />
            Spielerfenster
          </button>
          <MusicButton />
          <DiceButton />
        </Group>
        {GROUPS.map((g) => (
          <Group key={g.id} id={g.id} label={g.label} paths={g.paths}>
            {g.paths.map((p) => (
              <ModuleLink key={p} path={p} />
            ))}
          </Group>
        ))}
      </nav>

      <div className="flex items-center gap-1 border-t border-border p-2">
        <div className="min-w-0 flex-1">
          <AboutButton />
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Pergament (hell)' : 'Taverne (dunkel)'}
          title={theme === 'dark' ? 'Pergament (hell)' : 'Taverne (dunkel)'}
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
      </div>

      <NewCampaignDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <UpdateDialog />
    </aside>
  )
}

/** Eintrag der Seitenleiste (Links und Knöpfe gleich hoch, damit alles auf einen Laptop passt) */
const ITEM = 'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1 text-sm text-muted hover:bg-panel-2 hover:text-fg'

/** Gruppen der Seitenleiste: was man am Tisch braucht oben, Selteneres eingeklappt */
const GROUPS: { id: SidebarGroup; label: string; paths: string[] }[] = [
  { id: 'prep', label: 'Vorbereitung', paths: ['/abenteuer', '/orte', '/npcs', '/fraktionen', '/karten', '/handouts', '/quests', '/spieler'] },
  { id: 'lookup', label: 'Nachschlagen', paths: ['/regeln', '/vorlagen', '/tabellen'] },
  { id: 'archive', label: 'Archiv', paths: ['/sitzungen', '/gedaechtnis', '/zeitleiste', '/beziehungen', '/tags', '/papierkorb'] },
]

function Group({ id, label, paths = [], children }: { id: SidebarGroup; label: string; paths?: string[]; children: ReactNode }) {
  const { collapsed, toggleGroup } = useLayout()
  const { pathname } = useLocation()
  // die Gruppe der geöffneten Seite ist immer offen
  const active = paths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  const open = active || !collapsed.includes(id)
  return (
    <section className="mt-2" data-testid={`nav-group-${id}`}>
      <button
        onClick={() => toggleGroup(id)}
        aria-expanded={open}
        disabled={active}
        className="flex w-full items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted/80 hover:text-fg disabled:cursor-default disabled:hover:text-muted/80"
      >
        <span className="flex-1 text-left">{label}</span>
        {!active && <ChevronDown className={cn('size-3.5 transition-transform', !open && '-rotate-90')} />}
      </button>
      {open && <div className="mt-0.5 space-y-px">{children}</div>}
    </section>
  )
}

function ModuleLink({ path }: { path: string }) {
  const m = MODULES.find((x) => x.path === path)
  if (!m) return null
  return (
    <NavLink to={m.path} end={m.path === '/'} title={m.description} className={({ isActive }) => cn(ITEM, isActive && 'bg-panel-2 font-medium text-fg')}>
      <m.icon className="size-4" />
      <span className="flex-1">{m.label}</span>
      {m.phase > CURRENT_PHASE && !m.ready && <span className="text-[10px] text-muted/70">P{m.phase}</span>}
    </NavLink>
  )
}
