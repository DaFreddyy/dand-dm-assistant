import { PanelRight, X } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useContextPanel } from './contextPanelState'

export function TabBar() {
  const { tabs, closeTab } = useApp()
  const context = useContextPanel()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  function close(path: string) {
    const target = closeTab(path, pathname)
    if (target) navigate(target)
  }

  return (
    <div className="wood wood-h flex h-10 shrink-0 items-end border-b-2 border-border pr-2">
      <div role="tablist" className="flex min-w-0 flex-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.path === pathname
          return (
            <div
              key={tab.path}
              role="tab"
              aria-selected={active}
              onClick={() => navigate(tab.path)}
              onAuxClick={(e) => e.button === 1 && close(tab.path)}
              className={cn(
                'group flex h-9 max-w-48 shrink-0 cursor-pointer items-center gap-2 border-r border-border px-3 text-sm',
                active ? 'paper rounded-t-md bg-bg font-medium text-fg' : 'text-muted hover:bg-panel-2 hover:text-fg',
              )}
            >
              <span className="truncate">{tab.title}</span>
              <button
                aria-label={`${tab.title} schließen`}
                onClick={(e) => {
                  e.stopPropagation()
                  close(tab.path)
                }}
                className={cn('rounded p-0.5 hover:bg-border', !active && 'opacity-0 group-hover:opacity-100')}
              >
                <X className="size-3" />
              </button>
            </div>
          )
        })}
      </div>
      {context.entity && (
        <Button
          variant="ghost"
          size="icon"
          className="relative mb-1"
          onClick={context.toggle}
          aria-pressed={context.visible}
          aria-label="Kontext ein-/ausblenden"
          title={`Kontext: Tags, Erwähnungen, Haltungen, offene Fäden${context.count ? ` (${context.count} Verweise)` : ''}`}
        >
          <PanelRight className="size-4" />
          {!context.visible && context.count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-fg" data-testid="context-count">
              {context.count}
            </span>
          )}
        </Button>
      )}
    </div>
  )
}
