import { CalendarDays, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { usePcs } from '@/api/entities'
import { type GameSession, type SessionPatch, useCreateSession, useGameSession, useSessions, useUpdateSession } from '@/api/memory'
import { EntityHeader } from '@/components/EntityHeader'
import { TextField } from '@/components/fields'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { Portrait } from '@/components/Portrait'
import { RichTextField, RichTextView } from '@/components/RichText'
import { Timeline } from '@/components/Timeline'
import { Button, Input, Kbd, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useCapture } from '@/stores/capture'

const formatDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('de-DE') : null)

export function SessionListPage() {
  useTab('Sitzungen')
  const cid = useApp((s) => s.campaignId)!
  const { data: sessions = [] } = useSessions(cid)
  const { data: pcs = [] } = usePcs(cid)
  const create = useCreateSession(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return sessions.filter((s) => !needle || `${s.number} ${s.title ?? ''} ${s.summary ?? ''}`.toLowerCase().includes(needle))
  }, [sessions, q])

  async function onCreate() {
    const today = new Date().toISOString().slice(0, 10)
    const activeIds = pcs.filter((p) => p.is_active !== false).map((p) => p.id)
    const s = await create.mutateAsync({ real_date: today, pc_ids: activeIds })
    navigate(`/sitzungen/${s.id}`)
  }
  useHotkey('alt+n', onCreate)

  return (
    <ListLayout
      title="Sitzungen"
      count={sessions.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Sitzung"
      empty={
        <EmptyState
          icon={<CalendarDays />}
          text="Noch keine Sitzungen. Lege vor dem Spielabend eine an – alle aktiven Charaktere sind automatisch anwesend."
          action={<Button onClick={onCreate}>Erste Sitzung anlegen</Button>}
        />
      }
    >
      <div className="space-y-2">
        {filtered.map((s) => (
          <Link key={s.id} to={`/sitzungen/${s.id}`} className="flex items-center gap-4 rounded-lg border border-border bg-panel p-4 hover:border-accent">
            <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-panel-2 text-lg font-semibold tabular-nums">{s.number}</div>
            <div className="min-w-0 flex-1">
              <div className="font-medium">{s.title || `Sitzung ${s.number}`}</div>
              <div className="text-xs text-muted">
                {[formatDate(s.real_date), s.ingame_date, `${s.pc_ids?.length ?? 0} anwesend`].filter(Boolean).join(' · ')}
              </div>
              {s.summary && <RichTextView value={s.summary} className="mt-1 line-clamp-2 text-xs text-muted" />}
            </div>
          </Link>
        ))}
      </div>
    </ListLayout>
  )
}

export function SessionDetailPage() {
  const id = Number(useParams().id)
  const { data: session, isError } = useGameSession(id)
  if (isError) return <div className="p-8 text-muted">Sitzung nicht gefunden.</div>
  if (!session) return null
  return <SessionEditor key={session.id} session={session} />
}

function SessionEditor({ session }: { session: GameSession }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateSession(session.id)
  const { data: pcs = [] } = usePcs(cid)
  const openCapture = useCapture((s) => s.openCapture)
  const { draft, set, state } = useEntityDraft<GameSession>(session, (p) => update.mutateAsync(p as SessionPatch))
  const title = draft.title || `Sitzung ${draft.number}`
  useTab(`Sitzung ${draft.number}`)

  const attending = new Set(draft.pc_ids ?? [])
  const toggle = (pcId: number) =>
    set('pc_ids', attending.has(pcId) ? [...attending].filter((x) => x !== pcId) : [...attending, pcId])

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <EntityHeader
        kind="sessions"
        id={session.id}
        listPath="/sitzungen"
        name={title}
        onName={(v) => set('title', v === `Sitzung ${draft.number}` ? null : v)}
        saveState={state}
        subtitle={`Sitzung ${draft.number}`}
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="s-date">Spieltermin</Label>
          <Input id="s-date" type="date" value={draft.real_date ?? ''} onChange={(e) => set('real_date', e.target.value || null)} />
        </div>
        <TextField label="In-Game-Datum" value={draft.ingame_date} onChange={(v) => set('ingame_date', v)} placeholder="z. B. 3. Mirtul 1492 TZ" />
        <div>
          <Label>Anwesend</Label>
          <div className="flex flex-wrap gap-1.5">
            {pcs
              .filter((p) => p.is_active !== false || attending.has(p.id))
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p.id)}
                  aria-pressed={attending.has(p.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-xs',
                    attending.has(p.id) ? 'border-accent bg-accent/15 text-fg' : 'border-border text-muted line-through',
                  )}
                >
                  <Portrait mediaId={p.portrait_media_id} name={p.name} className="size-5 rounded-full text-[8px]" />
                  {p.name}
                </button>
              ))}
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <RichTextField
          label="Schnellnotizen"
          rows={6}
          value={draft.notes}
          onChange={(v) => set('notes', v)}
          placeholder="Während des Spiels mitschreiben … @ verlinkt NPCs und Charaktere."
        />
        <RichTextField
          label="Zusammenfassung"
          rows={6}
          value={draft.summary}
          onChange={(v) => set('summary', v)}
          placeholder="Was ist in dieser Sitzung passiert?"
        />
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Begegnungen dieser Sitzung</h2>
          <Button onClick={() => openCapture({ session_id: session.id })}>
            <Plus className="size-4" /> Begegnung <Kbd>Alt I</Kbd>
          </Button>
        </div>
        <Timeline filters={{ session_id: session.id }} emptyText="Noch keine Begegnungen in dieser Sitzung." />
      </section>
    </div>
  )
}
