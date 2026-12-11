import { Dices, NotebookPen, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useSessions } from '@/api/memory'
import {
  type RandomTable,
  type RandomTablePatch,
  useCreateRandomTable,
  useQuickNote,
  useRandomTable,
  useRandomTables,
  useUpdateRandomTable,
} from '@/api/randomTables'
import { EntityHeader } from '@/components/EntityHeader'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { RichTextField, RichTextView } from '@/components/RichText'
import { Button, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { TABLE_CATEGORIES, type TableCategory, type TableEntry, chance, parseEntries, pickEntry, totalWeight } from '@/lib/randomTables'
import { plainText } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'


export function RandomTableListPage() {
  useTab('Zufallstabellen')
  const cid = useApp((s) => s.campaignId)!
  const { data: tables = [] } = useRandomTables(cid)
  const create = useCreateRandomTable(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const filtered = tables.filter((t) => t.name.toLowerCase().includes(needle) || (t.entries ?? '').toLowerCase().includes(needle))

  async function onCreate() {
    const t = await create.mutateAsync({ name: 'Neue Tabelle', category: 'encounters', entries: '' })
    navigate(`/tabellen/${t.id}`)
  }
  useHotkey('alt+n', onCreate)

  return (
    <ListLayout
      title="Zufallstabellen"
      count={tables.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Tabelle"
      empty={
        <EmptyState
          icon={<Dices />}
          text="Noch keine Zufallstabellen. Namen, Begegnungen, Beute, Wetter, Gerüchte – eine Zeile pro Eintrag, Würfeln per Klick."
          action={<Button onClick={onCreate}>Erste Tabelle anlegen</Button>}
        />
      }
    >
      <div className="space-y-6">
        {TABLE_CATEGORIES.map((cat) => {
          const list = filtered.filter((t) => t.category === cat.value)
          if (!list.length) return null
          return (
            <section key={cat.value} aria-label={cat.label}>
              <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{cat.label}</h2>
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
                {list.map((t) => (
                  <TableCard key={t.id} table={t} />
                ))}
              </div>
            </section>
          )
        })}
      </div>
    </ListLayout>
  )
}

function TableCard({ table }: { table: RandomTable }) {
  const entries = parseEntries(table.entries)
  return (
    <div className="space-y-2 rounded-lg border border-border bg-panel p-3 hover:border-accent">
      <Link to={`/tabellen/${table.id}`} className="block">
        <div className="font-semibold">{table.name}</div>
        <div className="text-xs text-muted">{entries.length} Einträge</div>
      </Link>
      <Roller table={table} entries={entries} compact />
    </div>
  )
}

export function RandomTableDetailPage() {
  const id = Number(useParams().id)
  const { data: table, isError } = useRandomTable(id)
  if (isError) return <div className="p-8 text-muted">Tabelle nicht gefunden.</div>
  if (!table) return null
  return <TableEditor key={table.id} table={table} />
}

function TableEditor({ table }: { table: RandomTable }) {
  const update = useUpdateRandomTable(table.id)
  const { draft, set, state } = useEntityDraft<RandomTable>(table, (p) => update.mutateAsync(p as RandomTablePatch))
  useTab(draft.name)
  const entries = parseEntries(draft.entries)
  const total = totalWeight(entries)

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <EntityHeader
        kind="random-tables"
        id={table.id}
        listPath="/tabellen"
        name={draft.name}
        onName={(v) => set('name', v)}
        saveState={state}
        subtitle="Zufallstabelle"
      />
      <Roller table={{ ...table, name: draft.name }} entries={entries} />
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <div>
            <Label htmlFor="table-entries">Einträge – eine Zeile pro Eintrag</Label>
            <textarea
              id="table-entries"
              rows={14}
              value={draft.entries ?? ''}
              onChange={(e) => set('entries', e.target.value)}
              placeholder={'3× Goblin-Patrouille\n2× Wölfe\nWanderhändler mit [[npc:1|Gundren]]\n# Kommentarzeilen zählen nicht'}
              className="w-full rounded-md border border-border bg-panel p-2 font-mono text-sm"
            />
            <p className="mt-1 text-xs text-muted">
              Gewicht vorne mit „3×“, „3x“ oder „3:“ – ohne Gewicht zählt ein Eintrag einfach. Verweise wie in allen Textfeldern mit [[…]].
            </p>
          </div>
          <RichTextField label="Notizen" value={draft.notes} onChange={(v) => set('notes', v)} />
        </div>
        <aside className="space-y-4">
          <div>
            <Label htmlFor="table-category">Kategorie</Label>
            <select
              id="table-category"
              value={draft.category}
              onChange={(e) => set('category', e.target.value as TableCategory)}
              className="h-9 w-full rounded-md border border-border bg-panel px-2 text-sm"
            >
              {TABLE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          {entries.length > 0 && (
            <div>
              <Label>Chancen</Label>
              <ol aria-label="Chancen" className="space-y-0.5 text-xs">
                {entries.map((e, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="w-10 shrink-0 text-right tabular-nums text-muted">{chance(e.weight, total)}</span>
                    <span className="min-w-0 truncate">{plainText(e.text)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

/** Würfeln per Klick; Ergebnis optional als Schnellnotiz an die letzte Sitzung. */
function Roller({ table, entries, compact = false }: { table: RandomTable; entries: TableEntry[]; compact?: boolean }) {
  const [result, setResult] = useState<{ entry: TableEntry; roll: number } | null>(null)
  const { data: sessions = [] } = useSessions(table.campaign_id)
  const latest = sessions.reduce<(typeof sessions)[number] | null>((best, s) => (!best || s.number > best.number ? s : best), null)
  const note = useQuickNote()
  const toast = useToasts((s) => s.show)
  const total = totalWeight(entries)

  function roll() {
    const r = pickEntry(entries)
    setResult(r ? { entry: r.entry, roll: r.roll } : null)
  }

  return (
    <div className={cn('space-y-2', !compact && 'rounded-lg border border-accent/40 bg-panel p-4')}>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={compact ? 'secondary' : 'primary'} onClick={roll} disabled={!total} aria-label={`${table.name} würfeln`}>
          {result ? <RotateCcw className="size-4" /> : <Dices className="size-4" />}
          {result ? 'Nochmal' : 'Würfeln'}
          {total > 0 && <span className="text-xs opacity-70">W{total}</span>}
        </Button>
        {result && latest && (
          <Button
            size="sm"
            variant="ghost"
            disabled={note.isPending}
            title={`An die Notizen von Sitzung ${latest.number} anhängen`}
            onClick={() =>
              note.mutate(
                { sessionId: latest.id, text: `${table.name}: ${plainText(result.entry.text)}` },
                { onSuccess: () => toast(`Als Schnellnotiz in Sitzung ${latest.number} gespeichert`) },
              )
            }
          >
            <NotebookPen className="size-4" /> Als Schnellnotiz
          </Button>
        )}
      </div>
      {result && (
        <div aria-live="polite" aria-label="Ergebnis" className={cn('rounded-md bg-panel-2 p-2', compact ? 'text-sm' : 'text-base font-medium')}>
          <RichTextView value={result.entry.text} />
          <div className="mt-1 text-xs text-muted tabular-nums">
            Wurf {result.roll} von {total}
          </div>
        </div>
      )}
      {!total && <p className="text-xs text-muted">Noch keine Einträge.</p>}
    </div>
  )
}
