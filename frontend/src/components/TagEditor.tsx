import { Plus, X } from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'
import { Link } from 'react-router'
import {
  suggestTags,
  type Tag,
  type TagTarget,
  tagStyle,
  useCreateTag,
  useEntityTags,
  useSetEntityTags,
  useTags,
} from '@/api/tags'
import { cn } from '@/lib/utils'

/** Farbiger Tag-Chip; mit `onRemove` erscheint ein ×. */
export function TagChip({ tag, onRemove, to }: { tag: Pick<Tag, 'name' | 'color'>; onRemove?: () => void; to?: string }) {
  const style = tagStyle(tag.color)
  const body = (
    <>
      <span className={cn('size-2 shrink-0 rounded-full', style.dot)} />
      <span className="truncate">{tag.name}</span>
    </>
  )
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs', style.chip)}>
      {to ? (
        <Link to={to} className="inline-flex min-w-0 items-center gap-1.5 hover:underline">
          {body}
        </Link>
      ) : (
        body
      )}
      {onRemove && (
        <button onClick={onRemove} aria-label={`Tag ${tag.name} entfernen`} className="-mr-0.5 rounded-full text-muted hover:text-fg">
          <X className="size-3" />
        </button>
      )}
    </span>
  )
}

/** Tags eines Eintrags bearbeiten: tippen, Enter übernimmt Vorschlag oder legt neuen Tag an. */
export function TagEditor({ cid, target }: { cid: number; target: TagTarget }) {
  const { data: all = [] } = useTags(cid)
  const { data: current = [] } = useEntityTags(cid, target)
  const setTags = useSetEntityTags(cid, target)
  const create = useCreateTag(cid)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const selected = current.map((t) => t.id)
  const suggestions = suggestTags(all, selected, query)
  const exact = all.find((t) => t.name.toLowerCase() === query.trim().toLowerCase())
  const canCreate = query.trim().length > 0 && !exact
  const options = suggestions.length + (canCreate ? 1 : 0)
  const index = Math.min(active, Math.max(options - 1, 0))

  async function add(tag: Tag | null) {
    let chosen = tag
    if (!chosen) {
      const name = query.trim()
      if (!name) return
      chosen = exact ?? (await create.mutateAsync({ name }))
    }
    if (!selected.includes(chosen.id)) await setTags.mutateAsync([...selected, chosen.id])
    setQuery('')
    setActive(0)
  }

  function remove(id: number) {
    void setTags.mutateAsync(selected.filter((t) => t !== id))
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((index + 1) % Math.max(options, 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((index - 1 + options) % Math.max(options, 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (!query.trim() && !open) return
      void add(index < suggestions.length ? suggestions[index] : null)
    } else if (e.key === 'Escape') {
      setOpen(false)
    } else if (e.key === 'Backspace' && !query && current.length > 0) {
      remove(current[current.length - 1].id)
    }
  }

  return (
    <div className="space-y-1.5">
      {current.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {current.map((t) => (
            <TagChip key={t.id} tag={t} to={`/tags?tag=${t.id}`} onRemove={() => remove(t.id)} />
          ))}
        </div>
      )}
      <div className="relative">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
            setActive(0)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          placeholder="Tag hinzufügen…"
          aria-label="Tag hinzufügen"
          role="combobox"
          aria-expanded={open && options > 0}
          className="h-7 w-full rounded-md border border-border bg-panel-2 px-2 text-xs placeholder:text-muted focus:border-accent focus:outline-none"
        />
        {open && options > 0 && (
          <ul role="listbox" className="absolute z-20 mt-1 w-full overflow-hidden rounded-md border border-border bg-panel py-1 shadow-lg">
            {suggestions.map((t, i) => (
              <li
                key={t.id}
                role="option"
                aria-selected={i === index}
                onMouseDown={(e) => {
                  e.preventDefault()
                  void add(t)
                }}
                className={cn('flex cursor-pointer items-center gap-2 px-2 py-1 text-xs', i === index && 'bg-panel-2')}
              >
                <span className={cn('size-2 rounded-full', tagStyle(t.color).dot)} />
                <span className="flex-1 truncate">{t.name}</span>
                <span className="text-muted">{t.count}</span>
              </li>
            ))}
            {canCreate && (
              <li
                role="option"
                aria-selected={index === suggestions.length}
                onMouseDown={(e) => {
                  e.preventDefault()
                  void add(null)
                }}
                className={cn(
                  'flex cursor-pointer items-center gap-2 px-2 py-1 text-xs',
                  index === suggestions.length && 'bg-panel-2',
                )}
              >
                <Plus className="size-3" /> Neuer Tag „{query.trim()}“
              </li>
            )}
          </ul>
        )}
      </div>
    </div>
  )
}
