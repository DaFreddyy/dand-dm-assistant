import { Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNpcs, usePcs } from '@/api/entities'
import {
  ATTITUDES,
  type AttitudeValue,
  type InteractionCreate,
  THREAD_KINDS,
  type ThreadKind,
  useCreateInteraction,
  useSessions,
  useUpdateInteraction,
} from '@/api/memory'
import { EntityPicker } from '@/components/EntityPicker'
import { LocationSelect } from '@/components/LocationSelect'
import { Toggle } from '@/components/fields'
import { RichTextEditor } from '@/components/RichText'
import { Button, Input, Kbd, Label, Modal } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { useApp } from '@/stores/app'
import { useCapture } from '@/stores/capture'
import { useToasts } from '@/stores/toast'

const selectClass = 'h-9 rounded-md border border-border bg-panel px-2 text-sm'

interface AttitudeRow {
  npc_id: number
  pc_id: number | null
  attitude: AttitudeValue | ''
}
interface ThreadRow {
  kind: ThreadKind
  description: string
  npc_id: number | null
  due_note: string
}

/** Globaler Dialog „Begegnung erfassen“ (Alt+I). */
export function QuickCapture() {
  const { open, close, openCapture, editing } = useCapture()
  useHotkey('alt+i', () => openCapture())
  return (
    <Modal open={open} onClose={close} title={editing ? 'Begegnung bearbeiten' : 'Begegnung erfassen'} className="max-w-2xl">
      <CaptureForm />
    </Modal>
  )
}

function CaptureForm() {
  const cid = useApp((s) => s.campaignId)!
  const { defaults, editing, close } = useCapture()
  const { data: sessions = [] } = useSessions(cid)
  const { data: npcs = [] } = useNpcs(cid)
  const { data: pcs = [] } = usePcs(cid)
  const create = useCreateInteraction(cid)
  const update = useUpdateInteraction()
  const toast = useToasts((s) => s.show)

  // undefined = noch nicht gewählt → Vorgabe bzw. jüngste Sitzung
  const [sessionChoice, setSessionId] = useState<number | null | undefined>(editing ? editing.session_id : defaults.session_id)
  const [place, setPlace] = useState(editing?.place ?? '')
  const [locationId, setLocationId] = useState<number | null>(editing ? (editing.location_id ?? null) : (defaults.location_id ?? null))
  const [npcIds, setNpcIds] = useState<number[]>(editing?.npc_ids ?? defaults.npc_ids ?? [])
  const [pcIds, setPcIds] = useState<number[]>(editing?.pc_ids ?? defaults.pc_ids ?? [])
  const [wholeParty, setWholeParty] = useState(editing?.whole_party ?? !(defaults.pc_ids?.length))
  const [summary, setSummary] = useState<string | null>(editing?.summary ?? null)
  const [details, setDetails] = useState<string | null>(editing?.details ?? null)
  const [attitudes, setAttitudes] = useState<AttitudeRow[]>([])
  const [threads, setThreads] = useState<ThreadRow[]>([])
  const [error, setError] = useState<string | null>(null)

  const sessionId = sessionChoice === undefined ? (sessions[0]?.id ?? null) : sessionChoice

  const npcOptions = useMemo(() => npcs.map((n) => ({ id: n.id, name: n.name, sub: n.title, portrait: n.portrait_media_id })), [npcs])
  const pcOptions = useMemo(
    () => pcs.filter((p) => p.is_active !== false).map((p) => ({ id: p.id, name: p.name, sub: p.player_name, portrait: p.portrait_media_id })),
    [pcs],
  )
  const npcName = (id: number) => npcs.find((n) => n.id === id)?.name ?? '?'

  async function submit() {
    if (!summary?.trim()) {
      setError('Bitte kurz beschreiben, was passiert ist.')
      return
    }
    setError(null)
    const base = {
      session_id: sessionId,
      place: place || null,
      location_id: locationId,
      whole_party: wholeParty,
      summary,
      details,
      npc_ids: npcIds,
      pc_ids: wholeParty ? [] : pcIds,
    }
    try {
      if (editing) {
        await update.mutateAsync({ id: editing.id, ...base })
        toast('Begegnung aktualisiert')
      } else {
        const body: InteractionCreate = {
          ...base,
          attitude_changes: attitudes
            .filter((a) => a.attitude)
            .map((a) => ({ npc_id: a.npc_id, pc_id: a.pc_id, attitude: a.attitude as AttitudeValue })),
          new_threads: threads
            .filter((t) => t.description.trim())
            .map((t) => ({ kind: t.kind, description: t.description.trim(), npc_id: t.npc_id, due_note: t.due_note || null })),
        }
        await create.mutateAsync(body)
        toast('Begegnung gespeichert')
      }
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Speichern fehlgeschlagen')
    }
  }

  return (
    <div
      className="max-h-[75vh] space-y-4 overflow-y-auto p-4"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault()
          void submit()
        }
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="cap-session">Sitzung</Label>
          <select
            id="cap-session"
            className={`${selectClass} w-full`}
            value={sessionId ?? ''}
            onChange={(e) => setSessionId(e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">– ohne Sitzung –</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                Sitzung {s.number}
                {s.title ? `: ${s.title}` : ''}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="cap-location">Ort</Label>
          <LocationSelect id="cap-location" value={locationId} onChange={setLocationId} emptyLabel="– Ort wählen –" />
        </div>
      </div>
      <div>
        <Label htmlFor="cap-place">Ort-Zusatz (optional)</Label>
        <Input id="cap-place" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="z. B. am Brunnen – oder ein Ort, der noch nicht angelegt ist" />
      </div>

      <div>
        <Label>Beteiligte NPCs</Label>
        <EntityPicker options={npcOptions} value={npcIds} onChange={setNpcIds} placeholder="NPC suchen …" ariaLabel="NPCs auswählen" />
      </div>

      <div className="space-y-2">
        <Toggle label="Ganze Gruppe beteiligt" checked={wholeParty} onChange={setWholeParty} />
        {!wholeParty && (
          <EntityPicker options={pcOptions} value={pcIds} onChange={setPcIds} placeholder="Welche Charaktere?" ariaLabel="Charaktere auswählen" />
        )}
      </div>

      <div>
        <Label>Was ist passiert?</Label>
        <RichTextEditor
          value={summary}
          onChange={setSummary}
          minRows={2}
          autoFocus
          placeholder="z. B. Gruppe hat dem Händler geholfen, Rabatt erhalten. @ verlinkt Einträge."
        />
      </div>
      <div>
        <Label>Details (optional)</Label>
        <RichTextEditor value={details} onChange={setDetails} minRows={2} />
      </div>

      {!editing && (
        <>
          <section className="space-y-2 rounded-md border border-border p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Haltung geändert?</h3>
              <Button
                size="sm"
                variant="ghost"
                disabled={npcIds.length === 0}
                title={npcIds.length === 0 ? 'Erst NPCs auswählen' : undefined}
                onClick={() => setAttitudes([...attitudes, { npc_id: npcIds[0], pc_id: null, attitude: '' }])}
              >
                <Plus className="size-4" /> Haltung
              </Button>
            </div>
            {attitudes.map((a, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
                <select className={selectClass} aria-label="NPC" value={a.npc_id} onChange={(e) => setAttitudes(attitudes.map((x, j) => (j === i ? { ...x, npc_id: Number(e.target.value) } : x)))}>
                  {npcIds.map((id) => (
                    <option key={id} value={id}>
                      {npcName(id)}
                    </option>
                  ))}
                </select>
                <span className="text-muted">ist jetzt</span>
                <select
                  className={selectClass}
                  aria-label="Haltung"
                  value={a.attitude}
                  onChange={(e) => setAttitudes(attitudes.map((x, j) => (j === i ? { ...x, attitude: e.target.value as AttitudeValue } : x)))}
                >
                  <option value="">– wählen –</option>
                  {Object.entries(ATTITUDES).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <span className="text-muted">gegenüber</span>
                <select
                  className={selectClass}
                  aria-label="gegenüber"
                  value={a.pc_id ?? ''}
                  onChange={(e) => setAttitudes(attitudes.map((x, j) => (j === i ? { ...x, pc_id: e.target.value ? Number(e.target.value) : null } : x)))}
                >
                  <option value="">der Gruppe</option>
                  {pcOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => setAttitudes(attitudes.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </section>

          <section className="space-y-2 rounded-md border border-border p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium">Versprechen, Schulden, Gerüchte?</h3>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setThreads([...threads, { kind: 'promise', description: '', npc_id: npcIds[0] ?? null, due_note: '' }])}
              >
                <Plus className="size-4" /> Offener Faden
              </Button>
            </div>
            {threads.map((t, i) => {
              const upd = (patch: Partial<ThreadRow>) => setThreads(threads.map((x, j) => (j === i ? { ...x, ...patch } : x)))
              return (
                <div key={i} className="space-y-2 rounded border border-border/60 p-2">
                  <div className="flex gap-2">
                    <select className={selectClass} aria-label="Art" value={t.kind} onChange={(e) => upd({ kind: e.target.value as ThreadKind })}>
                      {Object.entries(THREAD_KINDS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <Input aria-label="Beschreibung" placeholder="z. B. Gruppe bringt Vorräte aus Neverwinter" value={t.description} onChange={(e) => upd({ description: e.target.value })} />
                    <Button size="icon" variant="ghost" aria-label="Entfernen" onClick={() => setThreads(threads.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                  <div className="flex gap-2">
                    <select className={selectClass} aria-label="betrifft NPC" value={t.npc_id ?? ''} onChange={(e) => upd({ npc_id: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">– kein NPC –</option>
                      {npcs.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.name}
                        </option>
                      ))}
                    </select>
                    <Input aria-label="Frist" placeholder="Frist (optional), z. B. bis zum Erntefest" value={t.due_note} onChange={(e) => upd({ due_note: e.target.value })} />
                  </div>
                </div>
              )
            })}
          </section>
        </>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex items-center justify-end gap-3">
        <span className="text-xs text-muted">
          <Kbd>Strg</Kbd> + <Kbd>Enter</Kbd> speichert
        </span>
        <Button variant="primary" onClick={() => void submit()} disabled={create.isPending || update.isPending}>
          {editing ? 'Speichern' : 'Begegnung speichern'}
        </Button>
      </div>
    </div>
  )
}
