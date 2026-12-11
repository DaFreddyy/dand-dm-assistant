import { Check, Pencil } from 'lucide-react'
import type { ReactNode } from 'react'
import { RichTextView } from '@/components/RichText'
import { Button, Kbd } from '@/components/ui'
import { cn } from '@/lib/utils'

/** Knopf „Bearbeiten“ bzw. „Fertig“ für den Kopf der Seite */
export function ReadModeButton({ editing, onEdit, onDone }: { editing: boolean; onEdit: () => void; onDone: () => void }) {
  return editing ? (
    <Button size="sm" onClick={onDone} title="Zurück zur Leseansicht (Esc)" data-testid="read-done">
      <Check className="size-4" /> Fertig
    </Button>
  ) : (
    <Button size="sm" onClick={onEdit} title="Bearbeiten (E) – oder Doppelklick auf einen Abschnitt" data-testid="read-edit">
      <Pencil className="size-4" /> Bearbeiten <Kbd>E</Kbd>
    </Button>
  )
}

/**
 * Abschnitt der Leseansicht: Überschrift und Text mit klickbaren Verweisen. Leer → nicht da.
 * Doppelklick springt ins Formular an dieses Feld (`field` = Beschriftung im Formular).
 */
export function ReadBlock({
  label,
  value,
  tone,
  field,
  onEdit,
  className,
  children,
}: {
  label: string
  value?: string | null
  tone?: 'secret' | 'read'
  field?: string
  onEdit?: (field: string) => void
  className?: string
  children?: ReactNode
}) {
  if (!children && !value?.trim()) return null
  return (
    <section
      className={cn(
        'rounded-lg border p-3',
        tone === 'secret' ? 'border-danger/30 bg-danger/5' : tone === 'read' ? 'read-aloud border-accent/40 bg-accent/5' : 'border-border bg-panel',
        className,
      )}
      onDoubleClick={onEdit ? () => onEdit(field ?? label) : undefined}
      title={onEdit ? 'Doppelklick: bearbeiten' : undefined}
      data-testid={`read-${label}`}
    >
      <h3 className={cn('mb-1 text-[11px] font-semibold tracking-wide uppercase', tone === 'secret' ? 'text-danger' : 'text-muted')}>{label}</h3>
      {children ?? <RichTextView value={value} className={cn('text-sm', tone === 'read' && 'font-serif text-base italic')} />}
    </section>
  )
}

/** Kurze Angaben in einer Zeile (Art, Status, Fraktion …) */
export function ReadFacts({ items }: { items: (ReactNode | null | false | undefined)[] }) {
  const shown = items.filter(Boolean)
  if (!shown.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted" data-testid="read-facts">
      {shown.map((item, i) => (
        <span key={i}>{item}</span>
      ))}
    </div>
  )
}

/** Hinweis unter der Leseansicht, wenn kaum etwas eingetragen ist */
export function ReadEmptyHint({ onEdit }: { onEdit: () => void }) {
  return (
    <p className="text-sm text-muted">
      Hier steht noch wenig.{' '}
      <button className="text-accent hover:underline" onClick={onEdit}>
        Bearbeiten
      </button>
    </p>
  )
}
