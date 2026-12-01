import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNpcs, usePcs } from '@/api/entities'
import { type InteractionFilters, type Thread, useSessions } from '@/api/memory'
import { AttitudeMatrix } from '@/components/AttitudeMatrix'
import { SectionTabs } from '@/components/fields'
import { ThreadList } from '@/components/ThreadList'
import { Timeline } from '@/components/Timeline'
import { Button, Kbd } from '@/components/ui'
import { useSection } from '@/hooks/useSection'
import { useTab } from '@/hooks/useTab'
import { useApp } from '@/stores/app'
import { useCapture } from '@/stores/capture'

const SECTIONS = ['zeitleiste', 'faeden', 'beziehungen'] as const
type Section = (typeof SECTIONS)[number]
const selectClass = 'h-9 rounded-md border border-border bg-panel px-2 text-sm'

/** Begegnungsgedächtnis: Zeitleiste, offene Fäden, Beziehungsmatrix. */
export function MemoryPage() {
  useTab('Begegnungen')
  const cid = useApp((s) => s.campaignId)!
  const [section, setSection] = useSection<Section>(SECTIONS, 'zeitleiste')
  const openCapture = useCapture((s) => s.openCapture)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: pcs = [] } = usePcs(cid)
  const { data: sessions = [] } = useSessions(cid)
  const [filters, setFilters] = useState<InteractionFilters>({})
  const [threadStatus, setThreadStatus] = useState<Thread['status'] | 'all'>('open')

  const setFilter = (key: keyof InteractionFilters, raw: string) =>
    setFilters((f) => {
      const next = { ...f }
      if (raw) next[key] = Number(raw)
      else delete next[key]
      return next
    })

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Begegnungsgedächtnis</h1>
        <Button variant="primary" onClick={() => openCapture(filters.session_id ? { session_id: filters.session_id } : {})}>
          <Plus className="size-4" /> Begegnung <Kbd>Alt I</Kbd>
        </Button>
      </header>

      <SectionTabs<Section>
        tabs={[
          { key: 'zeitleiste', label: 'Zeitleiste' },
          { key: 'faeden', label: 'Offene Fäden' },
          { key: 'beziehungen', label: 'Beziehungen' },
        ]}
        active={section}
        onChange={setSection}
      />

      {section === 'zeitleiste' && (
        <>
          <div className="flex flex-wrap gap-2">
            <select aria-label="NPC-Filter" className={selectClass} value={filters.npc_id ?? ''} onChange={(e) => setFilter('npc_id', e.target.value)}>
              <option value="">Alle NPCs</option>
              {npcs.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
            <select aria-label="Charakter-Filter" className={selectClass} value={filters.pc_id ?? ''} onChange={(e) => setFilter('pc_id', e.target.value)}>
              <option value="">Alle Charaktere</option>
              {pcs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select aria-label="Sitzungs-Filter" className={selectClass} value={filters.session_id ?? ''} onChange={(e) => setFilter('session_id', e.target.value)}>
              <option value="">Alle Sitzungen</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  Sitzung {s.number}
                  {s.title ? `: ${s.title}` : ''}
                </option>
              ))}
            </select>
          </div>
          <Timeline filters={filters} emptyText="Keine Begegnungen für diesen Filter. Mit Alt+I erfasst du eine neue." />
        </>
      )}

      {section === 'faeden' && (
        <>
          <div className="flex gap-1">
            {(
              [
                ['open', 'Offen'],
                ['resolved', 'Erledigt'],
                ['dropped', 'Verworfen'],
                ['all', 'Alle'],
              ] as const
            ).map(([k, label]) => (
              <Button key={k} size="sm" variant={threadStatus === k ? 'secondary' : 'ghost'} onClick={() => setThreadStatus(k)}>
                {label}
              </Button>
            ))}
          </div>
          <ThreadList status={threadStatus} />
        </>
      )}

      {section === 'beziehungen' && <AttitudeMatrix />}
    </div>
  )
}
