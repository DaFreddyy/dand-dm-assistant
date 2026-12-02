import { Link2, NotebookPen, Scale, ScrollText, Tags } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { usePcs } from '@/api/entities'
import { ATTITUDES, THREAD_KINDS, useBacklinks, useCurrentAttitudes, useRuleRefs, useThreads, type SearchHit } from '@/api/memory'
import { RuleChip } from '@/components/rules/RuleChip'
import { TagEditor } from '@/components/TagEditor'
import { ENTITY_ICON } from '@/lib/entityIcons'
import { RichTextView } from '@/components/RichText'
import { entityPath } from '@/lib/richtext'
import { useApp } from '@/stores/app'

const ROUTES: [RegExp, SearchHit['type']][] = [
  [/^\/spieler\/(\d+)/, 'pc'],
  [/^\/npcs\/(\d+)/, 'npc'],
  [/^\/fraktionen\/(\d+)/, 'faction'],
  [/^\/sitzungen\/(\d+)/, 'session'],
  [/^\/orte\/(\d+)/, 'location'],
  [/^\/karten\/(\d+)/, 'map'],
  [/^\/abenteuer\/(\d+)/, 'adventure'],
  [/^\/szenen\/(\d+)/, 'scene'],
  [/^\/quests\/(\d+)/, 'quest'],
  [/^\/handouts\/(\d+)/, 'handout'],
  [/^\/vorlagen\/(\d+)/, 'stat_template'],
  [/^\/tabellen\/(\d+)/, 'random_table'],
]

function currentEntity(pathname: string): { type: SearchHit['type']; id: number } | null {
  for (const [re, type] of ROUTES) {
    const m = pathname.match(re)
    if (m) return { type, id: Number(m[1]) }
  }
  return null
}

/** Rechtes Kontextpanel: Backlinks, Haltungen und offene Fäden zum geöffneten Eintrag. */
export function ContextPanel() {
  const { pathname } = useLocation()
  const cid = useApp((s) => s.campaignId)
  const entity = currentEntity(pathname)

  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-border bg-panel p-4 lg:block">
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted">Kontext</h2>
      {!entity ? (
        <p className="text-xs text-muted">Öffne einen Charakter, NPC, eine Fraktion oder Sitzung, um hier Tags, Verweise, Haltungen und offene Fäden zu sehen.</p>
      ) : (
        <div className="space-y-5">
          {cid !== null && (
            <Section icon={Tags} title="Tags">
              <TagEditor key={`${entity.type}:${entity.id}`} cid={cid} target={entity} />
            </Section>
          )}
          {entity.type === 'npc' && <NpcAttitudes cid={cid} npcId={entity.id} />}
          {(entity.type === 'npc' || entity.type === 'pc') && (
            <OpenThreads cid={cid} filter={entity.type === 'npc' ? { npc_id: entity.id } : { pc_id: entity.id }} />
          )}
          <Backlinks cid={cid} entity={entity} />
          <RuleRefs cid={cid} entity={entity} />
        </div>
      )}
    </aside>
  )
}

function Section({ icon: Icon, title, children }: { icon: typeof Link2; title: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 flex items-center gap-2 text-sm font-medium">
        <Icon className="size-4 text-muted" />
        {title}
      </div>
      {children}
    </section>
  )
}

function RuleRefs({ cid, entity }: { cid: number | null; entity: { type: SearchHit['type']; id: number } }) {
  const { data = [] } = useRuleRefs(cid, entity)
  return (
    <Section icon={Scale} title={`Regeln (${data.length})`}>
      {data.length === 0 ? (
        <p className="text-xs text-muted">Tippe in einem Textfeld „#“ und einen Begriff, um eine Regel zu verlinken. Alt+R öffnet die Regelsuche.</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {data.map((r) => (
            <RuleChip key={r.ref} refId={r.ref} label={r.label} className="text-xs" />
          ))}
        </div>
      )}
    </Section>
  )
}

function Backlinks({ cid, entity }: { cid: number | null; entity: { type: SearchHit['type']; id: number } }) {
  const { data = [] } = useBacklinks(cid, entity)
  return (
    <Section icon={Link2} title={`Erwähnt in (${data.length})`}>
      {data.length === 0 ? (
        <p className="text-xs text-muted">Noch nirgends erwähnt. Tippe in einem Textfeld „@“ und den Namen.</p>
      ) : (
        <ul className="space-y-0.5">
          {data.map((b) => {
            const Icon = ENTITY_ICON[b.type]
            const path = entityPath(b.type, b.id) ?? '#'
            return (
              <li key={`${b.type}:${b.id}`}>
                <Link to={path} className="flex items-start gap-2 rounded px-1.5 py-1 text-sm hover:bg-panel-2">
                  <Icon className="mt-0.5 size-3.5 shrink-0 text-muted" />
                  <span className="min-w-0">
                    <span className="line-clamp-2">{b.title}</span>
                    <span className="block text-[11px] text-muted">{b.subtitle}</span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Section>
  )
}

function NpcAttitudes({ cid, npcId }: { cid: number | null; npcId: number }) {
  const { data = [] } = useCurrentAttitudes(cid, { npc_id: npcId })
  const { data: pcs = [] } = usePcs(cid)
  const pcName = new Map(pcs.map((p) => [p.id, p.name]))
  return (
    <Section icon={NotebookPen} title="Haltung">
      {data.length === 0 ? (
        <p className="text-xs text-muted">Noch keine Haltung erfasst.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {data.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2">
              <span className="truncate">{a.pc_id ? pcName.get(a.pc_id) : 'Gruppe'}</span>
              <span className={`rounded-full border px-2 py-0.5 text-xs ${ATTITUDES[a.attitude].className}`}>
                {ATTITUDES[a.attitude].label}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

function OpenThreads({ cid, filter }: { cid: number | null; filter: { npc_id?: number; pc_id?: number } }) {
  const { data = [] } = useThreads(cid, { ...filter, thread_status: 'open' })
  return (
    <Section icon={ScrollText} title={`Offene Fäden (${data.length})`}>
      {data.length === 0 ? (
        <p className="text-xs text-muted">Keine offenen Versprechen, Schulden oder Gerüchte.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {data.map((t) => (
            <li key={t.id} className="rounded border border-border p-2">
              <div className="text-[11px] font-semibold uppercase text-muted">{THREAD_KINDS[t.kind ?? 'promise']}</div>
              <RichTextView value={t.description} />
              {t.due_note && <div className="mt-1 text-xs text-muted">bis: {t.due_note}</div>}
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
