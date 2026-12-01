import Document from '@tiptap/extension-document'
import Mention from '@tiptap/extension-mention'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { Placeholder, UndoRedo } from '@tiptap/extensions'
import { EditorContent, useEditor } from '@tiptap/react'
import { Fragment, useId, useLayoutEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { type SearchHit, searchEntities } from '@/api/memory'
import { Label } from '@/components/ui'
import { entityPath, fromDoc, parseLine, toDoc } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useMentionMenu } from '@/stores/mentionMenu'

const MENTION_TYPES: SearchHit['type'][] = ['pc', 'npc', 'faction', 'location', 'map', 'session', 'adventure', 'scene', 'quest']

/**
 * Textfeld mit @-Erwähnungen. Tippe „@“ und einen Namen – der Verweis wird als
 * [[typ:id|Name]] gespeichert, im Editor als Chip angezeigt und ist anklickbar.
 */
export function RichTextEditor({
  value,
  onChange,
  placeholder,
  minRows = 4,
  tone,
  id,
  autoFocus,
}: {
  value: string | null | undefined
  onChange: (value: string | null) => void
  placeholder?: string
  minRows?: number
  tone?: 'secret'
  id?: string
  autoFocus?: boolean
}) {
  const navigate = useNavigate()
  const onChangeRef = useRef(onChange)
  useLayoutEffect(() => {
    onChangeRef.current = onChange
  })

  const editor = useEditor({
    autofocus: autoFocus ? 'end' : false,
    extensions: [
      Document,
      Paragraph,
      Text,
      UndoRedo,
      Placeholder.configure({ placeholder: placeholder ?? '' }),
      Mention.configure({
        HTMLAttributes: { class: 'mention' },
        renderHTML: ({ node }) => [
          'span',
          {
            class: 'mention',
            'data-mention': node.attrs.id,
            title: 'Klicken zum Öffnen',
          },
          `@${node.attrs.label ?? node.attrs.id}`,
        ],
        suggestion: {
          char: '@',
          allowSpaces: true,
          items: async ({ query }) => {
            const cid = useApp.getState().campaignId
            if (!cid || !query.trim()) return []
            try {
              return await searchEntities(cid, query, MENTION_TYPES, 8)
            } catch {
              return []
            }
          },
          command: ({ editor, range, props }) => {
            const hit = props as unknown as SearchHit
            editor
              .chain()
              .focus()
              .insertContentAt(range, [
                { type: 'mention', attrs: { id: `${hit.type}:${hit.id}`, label: hit.title } },
                { type: 'text', text: ' ' },
              ])
              .run()
          },
          render: () => {
            const menu = useMentionMenu.getState
            return {
              onStart: (p) =>
                menu().show({ items: p.items as SearchHit[], rect: p.clientRect?.() ?? null, query: p.query, select: (i) => p.command(i as never) }),
              onUpdate: (p) =>
                menu().show({ items: p.items as SearchHit[], rect: p.clientRect?.() ?? null, query: p.query, select: (i) => p.command(i as never) }),
              onKeyDown: ({ event }) => {
                if (event.key === 'ArrowDown') return menu().move(1), true
                if (event.key === 'ArrowUp') return menu().move(-1), true
                if (event.key === 'Enter' || event.key === 'Tab') return menu().choose()
                if (event.key === 'Escape') return menu().hide(), true
                return false
              },
              onExit: () => menu().hide(),
            }
          },
        },
      }),
    ],
    content: toDoc(value),
    editorProps: {
      attributes: {
        ...(id && { id }),
        class: 'rich-text outline-none',
        style: `min-height: ${minRows * 1.5}rem`,
      },
      handleClick: (_view, _pos, event) => {
        const el = (event.target as HTMLElement).closest<HTMLElement>('[data-mention]')
        if (!el) return false
        const [type, ident] = (el.dataset.mention ?? '').split(':')
        const path = entityPath(type, ident)
        if (path) navigate(path)
        return true
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current(fromDoc(editor.getJSON()) || null),
  })

  return (
    <div
      className={cn(
        'rounded-md border border-border bg-panel px-3 py-2 text-sm focus-within:border-accent',
        tone === 'secret' && 'border-danger/40 bg-danger/5',
      )}
      onClick={() => editor?.commands.focus()}
    >
      <EditorContent editor={editor} />
    </div>
  )
}

export function RichTextField({
  label,
  className,
  rows,
  ...props
}: Omit<Parameters<typeof RichTextEditor>[0], 'minRows' | 'id'> & { label: string; className?: string; rows?: number }) {
  const id = useId()
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <RichTextEditor id={id} minRows={rows ?? 4} {...props} />
    </div>
  )
}

/** Nur-Lese-Anzeige mit klickbaren Verweisen. */
export function RichTextView({ value, className }: { value: string | null | undefined; className?: string }) {
  if (!value) return null
  return (
    <div className={cn('space-y-1 whitespace-pre-wrap', className)}>
      {value.split('\n').map((line, i) => (
        <p key={i}>
          {parseLine(line).map((seg, j) => {
            if (!seg.link) return <Fragment key={j}>{seg.text}</Fragment>
            const path = entityPath(seg.link.type, seg.link.id)
            return path ? (
              <Link key={j} to={path} className="mention" onClick={(e) => e.stopPropagation()}>
                @{seg.link.label}
              </Link>
            ) : (
              <span key={j} className="mention">
                {seg.link.label}
              </span>
            )
          })}
        </p>
      ))}
    </div>
  )
}
