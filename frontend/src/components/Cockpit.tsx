import { ArrowRight, BookOpen, CalendarDays, History, Radio, ScrollText } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ADVENTURE_STATUS, useAdventures, useCampaignScenes } from '@/api/adventures'
import { useNpcs, usePcs } from '@/api/entities'
import { useHandouts } from '@/api/handouts'
import { THREAD_KINDS, useSessions, useThreads } from '@/api/memory'
import { useLocations } from '@/api/world'
import { RichTextView } from '@/components/RichText'
import { activeAdventure, recentItems, upcomingScenes } from '@/lib/cockpit'
import { plainText } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const BIG_LINK = 'inline-flex h-10 items-center gap-2 rounded-md px-4 text-sm font-medium'

function Card({ icon, title, action, children, className }: { icon: ReactNode; title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-3 rounded-lg border border-border bg-panel p-4', className)}>
      <div className="flex items-center gap-2">
        <span className="text-accent">{icon}</span>
        <h2 className="font-serif text-[17px] font-semibold">{title}</h2>
        <div className="ml-auto">{action}</div>
      </div>
      {children}
    </section>
  )
}

/**
 * Startseite als Cockpit (Nutzbarkeit Phase 2): wo du weitermachst – Sitzung starten, aktives
 * Abenteuer mit den nächsten Szenen, offene Fäden, zuletzt Bearbeitetes.
 */
export function Cockpit() {
  const cid = useApp((s) => s.campaignId)
  const { data: sessions = [] } = useSessions(cid)
  const { data: pcs = [] } = usePcs(cid)
  const { data: adventures = [] } = useAdventures(cid)
  const { data: scenes = [] } = useCampaignScenes(cid)
  const { data: threads = [] } = useThreads(cid, { thread_status: 'open' })
  const { data: npcs = [] } = useNpcs(cid)
  const { data: locations = [] } = useLocations(cid)
  const { data: handouts = [] } = useHandouts(cid)

  const last = [...sessions].sort((a, b) => b.number - a.number)[0]
  const adventure = activeAdventure(adventures)
  const next = adventure ? upcomingScenes(scenes, adventure.id) : []
  const active = pcs.filter((p) => p.is_active !== false)
  const recent = recentItems([
    { kind: 'NPC', path: (id) => `/npcs/${id}`, items: npcs },
    { kind: 'Ort', path: (id) => `/orte/${id}`, items: locations },
    { kind: 'Szene', path: (id) => `/szenen/${id}`, items: scenes },
    { kind: 'Abenteuer', path: (id) => `/abenteuer/${id}`, items: adventures },
    { kind: 'Handout', path: (id) => `/handouts/${id}`, items: handouts },
  ])

  return (
    <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,20rem),1fr))]" data-testid="cockpit">
      <Card
        icon={<CalendarDays className="size-4" />}
        title="Sitzung"
        action={
          sessions.length > 1 && (
            <Link to="/sitzungen" className="text-xs text-accent hover:underline">
              alle {sessions.length}
            </Link>
          )
        }
      >
        {last ? (
          <div className="space-y-1 text-sm">
            <div>
              <Link to={`/sitzungen/${last.id}`} className="font-medium hover:text-accent">
                Sitzung {last.number}
                {last.title ? `: ${last.title}` : ''}
              </Link>
              {last.real_date && <span className="text-muted"> · {new Date(last.real_date).toLocaleDateString('de-DE')}</span>}
            </div>
            {plainText(last.summary).trim() ? (
              <p className="line-clamp-3 text-muted">{plainText(last.summary)}</p>
            ) : (
              <p className="text-muted">{(last.pc_ids ?? []).length} Charaktere anwesend</p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">Noch keine Sitzung – der Spieltisch legt die erste an ({active.length} aktive Charaktere).</p>
        )}
        <div className="mt-auto">
          <Link to="/spieltisch" className={cn(BIG_LINK, 'bg-accent text-accent-fg hover:opacity-90')}>
            <Radio className="size-4" /> Zum Spieltisch
          </Link>
        </div>
      </Card>

      <Card
        icon={<BookOpen className="size-4" />}
        title="Abenteuer"
        action={adventure && <span className={cn('rounded-full border px-2 py-0.5 text-xs', ADVENTURE_STATUS[adventure.status ?? 'planned'].className)}>{ADVENTURE_STATUS[adventure.status ?? 'planned'].label}</span>}
      >
        {adventure ? (
          <div className="space-y-2 text-sm">
            <Link to={`/abenteuer/${adventure.id}`} className="font-medium hover:text-accent">
              {adventure.title}
            </Link>
            {adventure.main_goal && <RichTextView value={adventure.main_goal} className="line-clamp-2 text-muted" />}
            {next.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-muted uppercase">Nächste Szenen</div>
                <ol className="mt-1 space-y-0.5">
                  {next.map((s, i) => (
                    <li key={s.id}>
                      <Link to={`/szenen/${s.id}`} className="hover:text-accent">
                        {i + 1}. {s.title}
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">Kein laufendes oder geplantes Abenteuer.</p>
        )}
        <div className="mt-auto">
          <Link to={adventure ? `/abenteuer/${adventure.id}` : '/abenteuer'} className={cn(BIG_LINK, 'border border-border bg-panel-2 hover:bg-border/60')}>
            Weiter vorbereiten <ArrowRight className="size-4" />
          </Link>
        </div>
      </Card>

      <Card
        icon={<ScrollText className="size-4" />}
        title={`Offene Fäden (${threads.length})`}
        action={
          <Link to="/gedaechtnis" className="text-xs text-accent hover:underline">
            alle
          </Link>
        }
      >
        {threads.length ? (
          <ul className="space-y-1.5 text-sm">
            {threads.slice(0, 5).map((t) => (
              <li key={t.id} className="line-clamp-2">
                <span className="text-[11px] font-semibold text-muted uppercase">{THREAD_KINDS[t.kind ?? 'promise']}</span> {plainText(t.description)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Keine offenen Versprechen, Schulden oder Gerüchte.</p>
        )}
      </Card>

      <Card icon={<History className="size-4" />} title="Zuletzt bearbeitet">
        {recent.length ? (
          <ul className="space-y-1 text-sm">
            {recent.map((r) => (
              <li key={r.key} className="flex items-baseline gap-2">
                <Link to={r.path} className="min-w-0 flex-1 truncate hover:text-accent">
                  {r.title}
                </Link>
                <span className="shrink-0 text-xs text-muted">{r.kind}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Noch nichts angelegt.</p>
        )}
      </Card>

    </div>
  )
}
