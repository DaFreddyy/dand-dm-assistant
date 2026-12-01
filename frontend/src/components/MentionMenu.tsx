import { Scale } from 'lucide-react'
import { ENTITY_ICON } from '@/lib/entityIcons'
import type { EntityType } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useMentionMenu } from '@/stores/mentionMenu'


/** Schwebendes Vorschlagsmenü für @-Erwähnungen und #-Regelverweise. */
export function MentionMenu() {
  const { open, items, index, rect, query, char, select } = useMentionMenu()
  if (!open || !rect) return null

  const top = Math.min(rect.bottom + 6, window.innerHeight - 280)
  return (
    <div
      role="listbox"
      style={{ top, left: Math.min(rect.left, window.innerWidth - 340) }}
      className="fixed z-50 w-80 overflow-hidden rounded-lg border border-border bg-panel shadow-2xl"
      onMouseDown={(e) => e.preventDefault()} // Fokus im Editor halten
    >
      {items.length === 0 ? (
        <div className="px-3 py-2 text-sm text-muted">
          {query ? `Nichts zu „${query}“ gefunden` : char === '#' ? 'Regel tippen …' : 'Name tippen …'}
        </div>
      ) : (
        items.map((item, i) => {
          const Icon = item.type === 'regel' ? Scale : ENTITY_ICON[item.type as EntityType]
          return (
            <button
              key={`${item.type}:${item.id}`}
              role="option"
              aria-selected={i === index}
              onClick={() => select?.(item)}
              className={cn('flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm', i === index && 'bg-panel-2')}
            >
              <Icon className="size-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate">{item.title}</span>
              <span className="max-w-28 truncate text-xs text-muted">{item.subtitle}</span>
            </button>
          )
        })
      )}
    </div>
  )
}
