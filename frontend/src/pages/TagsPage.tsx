import { Tags, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import type { SearchHit } from '@/api/memory'
import {
  TAG_COLORS,
  type Tag,
  type TagColor,
  tagStyle,
  useCreateTag,
  useDeleteTag,
  useTagEntities,
  useTags,
  useUpdateTag,
} from '@/api/tags'
import { EmptyState } from '@/components/ListLayout'
import { Button, Input } from '@/components/ui'
import { useTab } from '@/hooks/useTab'
import { ENTITY_ICON } from '@/lib/entityIcons'
import { ENTITY_LABEL, entityPath } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

/** Tags verwalten (umbenennen, Farbe, Papierkorb) und alle Einträge eines Tags sehen. */
export function TagsPage() {
  useTab('Tags')
  const cid = useApp((s) => s.campaignId)!
  const { data: tags = [] } = useTags(cid)
  const create = useCreateTag(cid)
  const [params, setParams] = useSearchParams()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const selectedId = Number(params.get('tag')) || null
  const selected = tags.find((t) => t.id === selectedId) ?? null

  async function onCreate() {
    if (!name.trim()) return
    try {
      const tag = await create.mutateAsync({ name: name.trim() })
      setName('')
      setError(null)
      setParams({ tag: String(tag.id) })
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">
          Tags <span className="text-base font-normal text-muted">({tags.length})</span>
        </h1>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void onCreate()
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Neuer Tag…" aria-label="Neuer Tag" className="w-56" />
          <Button variant="primary" type="submit" disabled={!name.trim()}>
            Anlegen
          </Button>
        </form>
      </header>
      {error && <p className="text-sm text-danger">{error}</p>}

      {tags.length === 0 ? (
        <EmptyState
          icon={<Tags />}
          text="Noch keine Tags. Vergib sie rechts im Kontextpanel eines NPC, Orts, einer Szene … oder lege hier welche an."
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-[320px_1fr]">
          <ul className="space-y-1" aria-label="Tags">
            {tags.map((t) => (
              <TagRow key={t.id} tag={t} active={t.id === selectedId} onSelect={() => setParams({ tag: String(t.id) })} />
            ))}
          </ul>
          <section className="min-w-0 rounded-lg border border-border bg-panel p-4">
            {selected ? (
              <TagDetail key={selected.id} cid={cid} tag={selected} onDeleted={() => setParams({})} />
            ) : (
              <p className="text-sm text-muted">Wähle links einen Tag, um alle Einträge damit zu sehen.</p>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function TagRow({ tag, active, onSelect }: { tag: Tag; active: boolean; onSelect: () => void }) {
  const style = tagStyle(tag.color)
  return (
    <li>
      <button
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className={cn(
          'flex w-full items-center gap-2 rounded-md border px-3 py-1.5 text-left text-sm hover:bg-panel-2',
          active ? 'border-accent bg-panel-2' : 'border-transparent',
        )}
      >
        <span className={cn('size-2.5 shrink-0 rounded-full', style.dot)} />
        <span className="flex-1 truncate">{tag.name}</span>
        <span className="text-xs text-muted">{tag.count}</span>
      </button>
    </li>
  )
}

function TagDetail({ cid, tag, onDeleted }: { cid: number; tag: Tag; onDeleted: () => void }) {
  const update = useUpdateTag()
  const { remove, restore } = useDeleteTag()
  const toast = useToasts((s) => s.show)
  const { data: entities = [] } = useTagEntities(cid, tag.id)
  const [name, setName] = useState(tag.name)
  const [error, setError] = useState<string | null>(null)

  async function saveName() {
    const next = name.trim()
    if (!next || next === tag.name) return setName(tag.name)
    try {
      await update.mutateAsync({ id: tag.id, name: next })
      setError(null)
    } catch (e) {
      setError((e as Error).message)
      setName(tag.name)
    }
  }

  async function onDelete() {
    await remove.mutateAsync(tag.id)
    onDeleted()
    toast(`Tag „${tag.name}“ in den Papierkorb verschoben`, {
      label: 'Rückgängig',
      run: () => void restore.mutateAsync(tag.id),
    })
  }

  const groups = new Map<SearchHit['type'], SearchHit[]>()
  for (const e of entities) groups.set(e.type, [...(groups.get(e.type) ?? []), e])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Tag-Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void saveName()}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="min-w-0 flex-1 bg-transparent text-xl font-semibold outline-none"
        />
        <Button variant="ghost" size="icon" onClick={() => void onDelete()} title="In den Papierkorb" aria-label="Tag löschen">
          <Trash2 className="size-4" />
        </Button>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Farbe">
        {(Object.keys(TAG_COLORS) as TagColor[]).map((c) => (
          <button
            key={c}
            role="radio"
            aria-checked={(tag.color ?? 'gray') === c}
            aria-label={TAG_COLORS[c].label}
            title={TAG_COLORS[c].label}
            onClick={() => update.mutate({ id: tag.id, color: c })}
            className={cn(
              'size-6 rounded-full border-2',
              TAG_COLORS[c].dot,
              (tag.color ?? 'gray') === c ? 'border-fg' : 'border-transparent',
            )}
          />
        ))}
      </div>

      {entities.length === 0 ? (
        <p className="text-sm text-muted">Noch keinem Eintrag zugeordnet. Tags vergibst du im Kontextpanel rechts auf jeder Detailseite.</p>
      ) : (
        <div className="space-y-4">
          {[...groups.entries()].map(([type, hits]) => {
            const Icon = ENTITY_ICON[type]
            return (
              <div key={type}>
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
                  {ENTITY_LABEL[type]} ({hits.length})
                </h3>
                <ul className="grid gap-1 sm:grid-cols-2">
                  {hits.map((h) => (
                    <li key={h.id}>
                      <Link to={entityPath(h.type, h.id) ?? '#'} className="flex items-start gap-2 rounded px-2 py-1 text-sm hover:bg-panel-2">
                        <Icon className="mt-0.5 size-3.5 shrink-0 text-muted" />
                        <span className="min-w-0">
                          <span className="line-clamp-1">{h.title}</span>
                          {h.subtitle && <span className="block text-[11px] text-muted">{h.subtitle}</span>}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
