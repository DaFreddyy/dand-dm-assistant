import { Link2, NotebookPen, Scale } from 'lucide-react'

/** Rechtes Kontextpanel: zeigt später Backlinks, Haltungen, offene Fäden und Regelvorschau. */
export function ContextPanel() {
  const sections = [
    { icon: Link2, title: 'Erwähnt in', hint: 'Backlinks folgen in Phase 2' },
    { icon: NotebookPen, title: 'Haltungen & offene Fäden', hint: 'Begegnungsgedächtnis in Phase 2' },
    { icon: Scale, title: 'Regelvorschau', hint: 'Regel-App-Anbindung in Phase 5' },
  ]
  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-border bg-panel p-4 lg:block">
      <h2 className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted">Kontext</h2>
      <div className="space-y-4">
        {sections.map((s) => (
          <section key={s.title} className="rounded-md border border-dashed border-border p-3">
            <div className="mb-1 flex items-center gap-2 text-sm font-medium">
              <s.icon className="size-4 text-muted" />
              {s.title}
            </div>
            <p className="text-xs text-muted">{s.hint}</p>
          </section>
        ))}
      </div>
    </aside>
  )
}
