import { CalendarDays, History, NotebookPen, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useSessions } from '@/api/memory'
import { useTags } from '@/api/tags'
import {
  type TimelineEntry,
  type TimelineEvent,
  type TimelineEventPatch,
  useCreateTimelineEvent,
  useTimeline,
  useTimelineEvent,
  useTrashTimelineEvent,
  useUpdateTimelineEvent,
} from '@/api/timeline'
import { EmptyState } from '@/components/ListLayout'
import { RichTextField } from '@/components/RichText'
import { TagEditor } from '@/components/TagEditor'
import { Button, Input, Kbd, Label, Modal, SaveIndicator } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { groupByDate, TIMELINE_KINDS, type TimelineKind } from '@/lib/timeline'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

const KIND_ICON = { session: CalendarDays, interaction: NotebookPen, event: History } as const

/** Zeitleiste der In-Game-Daten: Sitzungen, Begegnungen und eigene Ereignisse chronologisch. */
export function TimelinePage() {
  useTab('Zeitleiste')
  const cid = useApp((s) => s.campaignId)!
  const [params, setParams] = useSearchParams()
  const tagId = Number(params.get('tag')) || null
  const eventId = Number(params.get('ereignis')) || null
  const { data: entries = [], isPending } = useTimeline(cid, tagId)
  const { data: tags = [] } = useTags(cid)
  const create = useCreateTimelineEvent(cid)
  const [hidden, setHidden] = useState<TimelineKind[]>([])

  const visible = useMemo(() => entries.filter((e) => !hidden.includes(e.kind)), [entries, hidden])
  const groups = useMemo(() => groupByDate(visible), [visible])

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  async function onCreate() {
    const e = await create.mutateAsync({ title: 'Neues Ereignis' })
    setParam('ereignis', String(e.id))
  }
  useHotkey('alt+n', onCreate)

  useEffect(() => {
    if (eventId) document.getElementById(`event-${eventId}`)?.scrollIntoView?.({ block: 'center' })
  }, [eventId, entries.length])

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">Zeitleiste</h1>
        <div className="flex gap-1" role="group" aria-label="Anzeigen">
          {(Object.keys(TIMELINE_KINDS) as TimelineKind[]).map((k) => {
            const Icon = KIND_ICON[k]
            const on = !hidden.includes(k)
            return (
              <button
                key={k}
                aria-pressed={on}
                onClick={() => setHidden((h) => (on ? [...h, k] : h.filter((x) => x !== k)))}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs',
                  on ? 'border-accent/60 bg-accent/10 text-fg' : 'border-border text-muted line-through',
                )}
              >
                <Icon className="size-3.5" /> {TIMELINE_KINDS[k]}
              </button>
            )
          })}
        </div>
        {tags.length > 0 && (
          <select
            aria-label="Nach Tag filtern"
            value={tagId ?? ''}
            onChange={(e) => setParam('tag', e.target.value || null)}
            className="h-8 rounded-md border border-border bg-panel px-2 text-sm"
          >
            <option value="">Alle Tags</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
        <Button variant="primary" onClick={() => void onCreate()} title="Neues Ereignis (Alt+N)">
          <Plus className="size-4" /> Ereignis <Kbd>Alt N</Kbd>
        </Button>
      </header>
      <p className="text-sm text-muted">
        Sortiert nach In-Game-Datum der Sitzungen, Begegnungen und eigener Ereignisse. Erkannt werden z. B. „15. Mirtul
        1492“, „3.4.1210“ oder „Jahr 1000“; Begegnungen ohne eigenes Datum übernehmen das ihrer Sitzung.
      </p>

      {!isPending && entries.length === 0 ? (
        <EmptyState
          icon={<History />}
          text={
            tagId
              ? 'Mit diesem Tag gibt es noch nichts auf der Zeitleiste.'
              : 'Noch nichts auf der Zeitleiste. Trage bei Sitzungen ein In-Game-Datum ein oder lege ein Ereignis an.'
          }
          action={<Button onClick={() => void onCreate()}>Erstes Ereignis anlegen</Button>}
        />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => {
            return (
              <section key={g.key}>
                {g.showYear && <div className="mb-3 font-serif text-xl font-semibold text-accent">{g.year}</div>}
                <h2 className="mb-2 text-sm font-semibold">
                  {g.label ?? <span className="text-muted">Ohne erkennbares In-Game-Datum</span>}
                </h2>
                <ol className="space-y-2 border-l-2 border-border pl-5">
                  {g.items.map((e) => (
                    <EntryCard
                      key={`${e.kind}:${e.id}`}
                      entry={e}
                      highlighted={e.kind === 'event' && e.id === eventId}
                      onOpenEvent={() => setParam('ereignis', String(e.id))}
                      showDate={g.label !== null && e.ingame_date !== g.label}
                    />
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
      )}

      <Modal open={eventId !== null} onClose={() => setParam('ereignis', null)} title="Ereignis" className="max-w-2xl">
        {eventId !== null && (
          <EventDialog
            key={eventId}
            cid={cid}
            id={eventId}
            dateRecognized={entries.find((e) => e.kind === 'event' && e.id === eventId)?.sort_key != null}
            onClose={() => setParam('ereignis', null)}
          />
        )}
      </Modal>
    </div>
  )
}

function EntryCard({
  entry: e,
  highlighted,
  onOpenEvent,
  showDate,
}: {
  entry: TimelineEntry
  highlighted: boolean
  onOpenEvent: () => void
  showDate: boolean
}) {
  const Icon = KIND_ICON[e.kind]
  const title = <span className="font-medium">{e.title}</span>
  return (
    <li
      id={e.kind === 'event' ? `event-${e.id}` : undefined}
      className={cn('relative rounded-lg border border-border bg-panel p-3', highlighted && 'border-accent ring-1 ring-accent')}
    >
      <span className="absolute top-4 -left-[27px] grid size-3 place-items-center rounded-full border-2 border-border bg-bg" />
      <div className="flex items-start gap-2">
        <Icon className={cn('mt-0.5 size-4 shrink-0', e.kind === 'event' ? 'text-accent' : 'text-muted')} />
        <div className="min-w-0 flex-1">
          {e.kind === 'event' ? (
            <button onClick={onOpenEvent} className="text-left hover:text-accent">
              {title}
            </button>
          ) : (
            <Link to={e.kind === 'session' ? `/sitzungen/${e.id}` : `/gedaechtnis?eintrag=${e.id}`} className="hover:text-accent">
              {title}
            </Link>
          )}
          <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
            {e.subtitle && <span>{e.subtitle}</span>}
            {e.kind !== 'session' && e.session_number != null && e.session_id != null && (
              <Link to={`/sitzungen/${e.session_id}`} className="hover:text-fg">
                Sitzung {e.session_number}
              </Link>
            )}
            {(showDate || (e.sort_key == null && e.ingame_date)) && <span>{e.ingame_date}</span>}
            {e.date_inherited && <span title="Die Begegnung hat kein eigenes Datum">Datum der Sitzung</span>}
          </div>
          {e.text && <p className="mt-1 line-clamp-3 text-sm text-muted">{e.text}</p>}
        </div>
      </div>
    </li>
  )
}

function EventDialog({ cid, id, dateRecognized, onClose }: { cid: number; id: number; dateRecognized: boolean; onClose: () => void }) {
  const { data: event, isError } = useTimelineEvent(id)
  if (isError) return <p className="p-4 text-sm text-muted">Ereignis nicht gefunden.</p>
  if (!event) return null
  return <EventEditor cid={cid} event={event} dateRecognized={dateRecognized} onClose={onClose} />
}

function EventEditor({
  cid,
  event,
  dateRecognized,
  onClose,
}: {
  cid: number
  event: TimelineEvent
  dateRecognized: boolean
  onClose: () => void
}) {
  const update = useUpdateTimelineEvent(event.id)
  const { remove, restore } = useTrashTimelineEvent()
  const { data: sessions = [] } = useSessions(cid)
  const toast = useToasts((s) => s.show)
  const { draft, set, state, flush } = useEntityDraft<TimelineEvent>(event, (p) => update.mutateAsync(p as TimelineEventPatch))

  async function onDelete() {
    await flush()
    await remove.mutateAsync(event.id)
    onClose()
    toast(`„${event.title}“ in den Papierkorb verschoben`, { label: 'Rückgängig', run: () => void restore.mutateAsync(event.id) })
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2">
        <Input
          aria-label="Titel"
          value={draft.title}
          onChange={(e) => set('title', e.target.value)}
          onBlur={(e) => !e.target.value.trim() && set('title', 'Unbenannt')}
          className="text-base font-semibold"
          autoFocus
        />
        <SaveIndicator state={state} />
        <Button variant="ghost" size="icon" onClick={() => void onDelete()} title="In den Papierkorb" aria-label="Ereignis löschen">
          <Trash2 className="size-4" />
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="event-date">In-Game-Datum</Label>
          <Input
            id="event-date"
            value={draft.ingame_date ?? ''}
            onChange={(e) => set('ingame_date', e.target.value || null)}
            placeholder="z. B. 15. Mirtul 1492"
          />
          {draft.ingame_date && !dateRecognized && state !== 'pending' && state !== 'saving' && (
            <p className="mt-1 text-xs text-muted">Datum nicht erkannt – steht unter „Ohne erkennbares In-Game-Datum“.</p>
          )}
        </div>
        <div>
          <Label htmlFor="event-session">Sitzung (optional)</Label>
          <select
            id="event-session"
            value={draft.session_id ?? ''}
            onChange={(e) => set('session_id', e.target.value ? Number(e.target.value) : null)}
            className="h-9 w-full rounded-md border border-border bg-panel px-2 text-sm"
          >
            <option value="">– keine –</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                Sitzung {s.number}
                {s.title ? `: ${s.title}` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>
      <RichTextField label="Beschreibung" rows={5} value={draft.description} onChange={(v) => set('description', v)} />
      <div>
        <Label>Tags</Label>
        <TagEditor cid={cid} target={{ type: 'timeline_event', id: event.id }} />
      </div>
      <div className="flex justify-end">
        <Button
          onClick={() => {
            void flush()
            onClose()
          }}
        >
          Fertig
        </Button>
      </div>
    </div>
  )
}
