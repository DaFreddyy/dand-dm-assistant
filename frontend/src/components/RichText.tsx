import Document from '@tiptap/extension-document'
import Mention from '@tiptap/extension-mention'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { Placeholder, UndoRedo } from '@tiptap/extensions'
import { EditorContent, useEditor } from '@tiptap/react'
import type { SuggestionOptions } from '@tiptap/suggestion'
import { Fragment, useId, useLayoutEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router'
import { type SearchHit, searchEntities } from '@/api/memory'
import { RuleChip } from '@/components/rules/RuleChip'
import { Label } from '@/components/ui'
import { bulletOf, entityPath, fromDoc, markSegments, parseLine, splitMentionId, toDoc } from '@/lib/richtext'
import { cn } from '@/lib/utils'
import { CATEGORY_LABEL } from '@/rules/labels'
import { getRulebooks, resolveRef } from '@/rules/useRulebooks'
import { useApp } from '@/stores/app'
import { type MenuItem, useMentionMenu } from '@/stores/mentionMenu'
import { useRules } from '@/stores/rules'

const MENTION_TYPES: SearchHit['type'][] = ['pc', 'npc', 'faction', 'location', 'map', 'session', 'adventure', 'scene', 'quest']

type Suggestion = Omit<SuggestionOptions<MenuItem>, 'editor'>

/** Gemeinsames Vorschlagsmenü für „@“ (Einträge) und „#“ (Regeln) */
function suggestion(char: string, items: (query: string) => MenuItem[] | Promise<MenuItem[]>): Suggestion {
  return {
    char,
    allowSpaces: true,
    items: ({ query }) => items(query),
    command: ({ editor, range, props }) => {
      const item = props as MenuItem
      editor
        .chain()
        .focus()
        .insertContentAt(range, [
          { type: 'mention', attrs: { id: `${item.type}:${item.id}`, label: item.title } },
          { type: 'text', text: ' ' },
        ])
        .run()
    },
    render: () => {
      const menu = useMentionMenu.getState
      const show = (p: { items: MenuItem[]; clientRect?: (() => DOMRect | null) | null; query: string; command: (i: MenuItem) => void }) =>
        menu().show({ items: p.items, rect: p.clientRect?.() ?? null, query: p.query, char, select: (i) => p.command(i) })
      return {
        onStart: show,
        onUpdate: show,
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
  }
}

const entitySuggestion = suggestion('@', async (query) => {
  const cid = useApp.getState().campaignId
  if (!cid || !query.trim()) return []
  try {
    return await searchEntities(cid, query, MENTION_TYPES, 8)
  } catch {
    return []
  }
})

const ruleSuggestion = suggestion('#', (query) => {
  if (!query.trim()) return []
  const lang = useRules.getState().lang
  return getRulebooks()[lang]
    .search.search(query, { limit: 8 })
    .map((h) => ({ type: 'regel', id: h.id, title: h.titel, subtitle: CATEGORY_LABEL[lang][h.kategorie] }))
})

/**
 * Textfeld mit Verweisen: „@“ + Name verlinkt Einträge ([[typ:id|Name]]), „#“ + Begriff
 * verlinkt Regeln ([[regel:<id>|Titel]]). Im Editor als Chips, anklickbar.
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
        renderHTML: ({ node }) => {
          const { type, id } = splitMentionId(String(node.attrs.id))
          const label = node.attrs.label ?? id
          if (type === 'regel') {
            const rule = resolveRef(id)
            return ['span', { class: 'mention-rule', 'data-mention': node.attrs.id, ...(rule && { 'data-rule': rule }) }, `#${label}`]
          }
          return ['span', { class: 'mention', 'data-mention': node.attrs.id, title: 'Klicken zum Öffnen' }, `@${label}`]
        },
        suggestions: [entitySuggestion, ruleSuggestion],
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
        const { type, id: ident } = splitMentionId(el.dataset.mention ?? '')
        if (type === 'regel') {
          const rule = resolveRef(ident)
          if (rule) useRules.getState().openRule(rule)
          return true
        }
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
      {value.split('\n').map((line, i) => {
        const item = bulletOf(line)
        return (
        <p key={i} className={item !== null ? 'pl-4 -indent-3' : undefined}>
          {item !== null && '• '}
          {parseLine(item ?? line).map((seg, j) => {
            if (!seg.link)
              return (
                <Fragment key={j}>
                  {markSegments(seg.text).map((m, k) => (m.bold ? <strong key={k}>{m.text}</strong> : m.italic ? <em key={k}>{m.text}</em> : <Fragment key={k}>{m.text}</Fragment>))}
                </Fragment>
              )
            if (seg.link.type === 'regel') return <RuleChip key={j} refId={seg.link.id} label={seg.link.label} />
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
        )
      })}
    </div>
  )
}
