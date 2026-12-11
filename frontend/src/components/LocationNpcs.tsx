import { ChevronDown, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { NPC } from '@/api/entities'
import { EnemyPicker } from '@/components/EnemyPicker'
import { Portrait } from '@/components/Portrait'
import { PresentButton } from '@/components/PresentButton'
import { RichTextField, RichTextView } from '@/components/RichText'
import { Button, Label } from '@/components/ui'
import { type LocationNpc, type Presence, presenceLabel, presentAt, type TimeOfDay, TIMES, WHEN_SUGGESTIONS } from '@/lib/locationNpcs'
import { plainText } from '@/lib/richtext'

const inputCls = 'h-8 rounded border border-border bg-panel px-2 text-sm'

/** Wer ist hier anzutreffen? Wache am Tor, Ladenbesitzerin … – mit Spielerbeschreibung und Dialogen für diesen Ort. */
export function LocationNpcsEditor({
  campaignId,
  entries,
  npcs,
  onChange,
}: {
  campaignId: number
  entries: LocationNpc[]
  npcs: NPC[]
  onChange: (entries: LocationNpc[]) => void
}) {
  const byId = new Map(npcs.map((n) => [n.id, n]))
  const set = (i: number, patch: Partial<LocationNpc>) => onChange(entries.map((e, j) => (j === i ? { ...e, ...patch } : e)))
  return (
    <section aria-label="Hier anzutreffen" className="space-y-2">
      <Label>Hier anzutreffen</Label>
      {entries.map((e, i) => {
        const npc = byId.get(e.npc_id)
        return npc ? <EntryRow key={`${e.npc_id}-${i}`} npc={npc} entry={e} onChange={(patch) => set(i, patch)} onRemove={() => onChange(entries.filter((_, j) => j !== i))} /> : null
      })}
      <datalist id="when-suggestions">
        {WHEN_SUGGESTIONS.map((w) => (
          <option key={w} value={w} />
        ))}
      </datalist>
      <EnemyPicker
        campaignId={campaignId}
        placeholder="NPC hinzufügen: Kampagne, Vorlagen, Bibliothek, Regelwerk …"
        onPick={(npc, count) => onChange([...entries, { npc_id: npc.id, role: npc.title ?? null, count, when: null, player_description: null, dialogue: null }])}
      />
    </section>
  )
}

function EntryRow({ npc, entry: e, onChange, onRemove }: { npc: NPC; entry: LocationNpc; onChange: (patch: Partial<LocationNpc>) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(!!(e.player_description || e.dialogue))
  return (
    <div className="rounded-md border border-border bg-panel p-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button size="icon" variant="ghost" aria-expanded={open} aria-label={`Texte ${npc.name} ${open ? 'zuklappen' : 'aufklappen'}`} onClick={() => setOpen((v) => !v)}>
          <ChevronDown className={`size-4 transition-transform ${open ? '' : '-rotate-90'}`} />
        </Button>
        <Portrait mediaId={npc.portrait_media_id} name={npc.name} className="size-7 rounded-full text-[9px]" />
        <Link to={`/npcs/${npc.id}`} className="min-w-28 flex-1 truncate font-medium hover:text-accent">
          {npc.name}
        </Link>
        <input aria-label={`Rolle ${npc.name}`} placeholder="Rolle (z. B. Torwache)" className={`${inputCls} w-40`} value={e.role ?? ''} onChange={(ev) => onChange({ role: ev.target.value || null })} />
        <input
          aria-label={`Wann ${npc.name}`}
          placeholder="wann (tagsüber …)"
          list="when-suggestions"
          className={`${inputCls} w-36`}
          value={e.when ?? ''}
          onChange={(ev) => onChange({ when: ev.target.value || null })}
        />
        <span className="text-xs text-muted">×</span>
        <input
          aria-label={`Anzahl ${npc.name}`}
          type="number"
          min={1}
          max={100}
          className={`${inputCls} w-14 text-right tabular-nums`}
          value={e.count ?? 1}
          onChange={(ev) => {
            const n = Number.parseInt(ev.target.value, 10)
            if (n >= 1 && n <= 100) onChange({ count: n })
          }}
        />
        <Button size="icon" variant="ghost" aria-label={`${npc.name} entfernen`} onClick={onRemove}>
          <Trash2 className="size-4" />
        </Button>
      </div>
      {open && (
        <div className="mt-2 grid gap-3 md:grid-cols-2">
          <RichTextField label="Was die Spieler sehen" rows={3} value={e.player_description} onChange={(v) => onChange({ player_description: v })} placeholder="Zwei Wachen mit Hellebarden mustern jeden Wagen." />
          <RichTextField label="Dialog-Optionen hier" rows={3} tone="secret" value={e.dialogue} onChange={(v) => onChange({ dialogue: v })} placeholder={'**Zoll** – „Zwei Kupfer pro Rad, Freundchen.“'} />
        </div>
      )}
    </div>
  )
}

/** Wer am Ort der Szene anzutreffen ist (Sitzungsmodus): Beschreibung zeigen, Dialoge griffbereit. */
export function PresenceList({
  presence,
  npcs,
  showLocation,
  hereId,
  time = 'all',
}: {
  presence: Presence[]
  npcs: NPC[]
  showLocation?: boolean
  /** Ort, der ohnehin angezeigt wird – sein Name steht nicht noch einmal an jedem Eintrag */
  hereId?: number | null
  time?: TimeOfDay | 'all'
}) {
  const byId = new Map(npcs.map((n) => [n.id, n]))
  const known = presence.filter((p) => byId.has(p.entry.npc_id))
  if (!known.length) return null
  const items = known.filter((p) => presentAt(p.entry, time))
  const elsewhere = known.filter((p) => !presentAt(p.entry, time))
  const timeLabel = TIMES.find((t) => t.key === time)?.label
  return (
    <section className="space-y-1.5" aria-label="Hier anzutreffen">
      <div className="text-[11px] font-semibold text-muted uppercase">Hier anzutreffen{timeLabel ? ` · ${timeLabel}` : ''}</div>
      {!items.length && <p className="text-xs text-muted">Zu dieser Tageszeit ist hier niemand eingetragen.</p>}
      <PresenceCards items={items} byId={byId} showLocation={showLocation} hereId={hereId} />
      {elsewhere.length > 0 && (
        <details data-testid="presence-elsewhere">
          <summary className="cursor-pointer text-xs text-muted">+{elsewhere.length} zu anderen Zeiten</summary>
          <div className="mt-1.5 opacity-70">
            <PresenceCards items={elsewhere} byId={byId} showLocation={showLocation} hereId={hereId} />
          </div>
        </details>
      )}
    </section>
  )
}

function PresenceCards({ items, byId, showLocation, hereId }: { items: Presence[]; byId: Map<number, NPC>; showLocation?: boolean; hereId?: number | null }) {
  return (
      <div className="grid gap-2 2xl:grid-cols-2">
        {items.map(({ entry, location }, i) => {
          const npc = byId.get(entry.npc_id)!
          const label = presenceLabel(entry)
          return (
            <details key={`${location.id}-${entry.npc_id}-${i}`} className="rounded-md border border-border p-2" data-testid={`presence-${entry.npc_id}`}>
              <summary className="flex cursor-pointer items-center gap-2 text-sm">
                <Portrait mediaId={npc.portrait_media_id} name={npc.name} className="size-6 rounded-full text-[9px]" />
                <span className="flex-1 truncate font-medium">{npc.name}</span>
                {label && <span className="truncate text-xs text-muted">{label}</span>}
                {showLocation && location.id !== hereId && <span className="truncate text-xs text-muted">· {location.name}</span>}
              </summary>
              <div className="mt-2 space-y-2 text-sm">
                {entry.player_description && (
                  <div className="rounded border border-accent/40 p-1.5">
                    <div className="text-xs font-semibold text-muted">Was die Spieler sehen</div>
                    <RichTextView value={entry.player_description} />
                  </div>
                )}
                <PresentButton
                  body={{ mode: 'portrait', npc_id: npc.id, text: entry.player_description ? plainText(entry.player_description) : null }}
                  label="Den Spielern zeigen"
                  toastText={`${npc.public_name || npc.name} wird gezeigt`}
                  title="Porträt mit öffentlichem Namen und der Beschreibung für die Spieler"
                />
                {entry.dialogue && (
                  <div className="rounded border border-border p-1.5">
                    <div className="text-xs font-semibold text-muted">Dialoge hier</div>
                    <RichTextView value={entry.dialogue} />
                  </div>
                )}
                {npc.dialogue && (
                  <div className="rounded border border-border p-1.5">
                    <div className="text-xs font-semibold text-muted">Dialoge allgemein</div>
                    <RichTextView value={npc.dialogue} />
                  </div>
                )}
                {npc.voice && <RichTextView value={npc.voice} className="text-muted" />}
              </div>
            </details>
          )
        })}
      </div>
  )
}
