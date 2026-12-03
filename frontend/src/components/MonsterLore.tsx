import { markdownHtml, type MonsterDetails, sourceLabel } from '@/lib/monster'

const md = (text: string) => ({ __html: markdownHtml(text) })
const prose = 'space-y-2 text-sm leading-relaxed [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5'

/**
 * Hintergrund eines Monsters aus der Bibliothek: Fließtext, Habitat/Schätze, Würfeltabellen,
 * Zitate, Kästen und Hort-Abschnitt. Alles optional – fehlende Teile werden einfach weggelassen.
 */
export function MonsterLore({ details: d }: { details: MonsterDetails | null }) {
  if (!d) return null
  const source = sourceLabel(d)
  const hasAny =
    d.family_subtitle || d.habitat?.length || d.treasure?.length || d.family_lore || d.lore || d.tables?.length ||
    d.quotes?.length || d.sidebars?.length || d.lair || source
  if (!hasAny) return null

  return (
    <section aria-label="Hintergrund" className="space-y-4">
      {(d.family || d.family_subtitle) && (
        <header>
          {d.family && <h3 className="text-lg font-semibold">{d.family}</h3>}
          {d.family_subtitle && <p className="text-sm text-muted italic">{d.family_subtitle}</p>}
        </header>
      )}
      {(d.habitat?.length || d.treasure?.length || source) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-md bg-panel-2 px-3 py-2 text-sm">
          {!!d.habitat?.length && (
            <>
              <dt className="font-semibold">Habitat</dt>
              <dd>{d.habitat.join(', ')}</dd>
            </>
          )}
          {d.treasure && (
            <>
              <dt className="font-semibold">Schätze</dt>
              <dd>{d.treasure.length ? d.treasure.join(', ') : '–'}</dd>
            </>
          )}
          {source && (
            <>
              <dt className="font-semibold">Quelle</dt>
              <dd>{source}</dd>
            </>
          )}
        </dl>
      )}
      {d.family_lore && <div className={prose} dangerouslySetInnerHTML={md(d.family_lore)} />}
      {d.lore && (
        <div className="border-l-2 border-accent/50 pl-3">
          <div className={prose} dangerouslySetInnerHTML={md(d.lore)} />
        </div>
      )}
      {d.tables?.map((t, i) => (
        <table key={i} className="w-full border-collapse text-sm">
          {t.title && (
            <caption className="mb-1 text-left font-serif text-base font-semibold">{t.title}</caption>
          )}
          <thead>
            <tr className="border-b border-border text-left">
              <th className="w-14 py-1 pr-2">{t.dice ?? ''}</th>
              <th className="py-1">{t.header ?? ''}</th>
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, j) => (
              <tr key={j} className="border-b border-border/60 align-top even:bg-panel-2/60">
                <td className="py-1 pr-2 font-semibold tabular-nums">{r.roll}</td>
                <td className="py-1">{r.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      {d.sidebars?.map((b, i) => (
        <aside key={i} className="rounded-md border border-border bg-panel-2 px-3 py-2">
          {b.title && <h4 className="mb-1 font-semibold">{b.title}</h4>}
          <div className={prose} dangerouslySetInnerHTML={md(b.text)} />
        </aside>
      ))}
      {d.lair && (
        <section className="rounded-md border border-accent/40 px-3 py-2">
          <h4 className="mb-1 font-semibold">{d.lair.title ?? 'Hort'}</h4>
          {d.lair.intro && <div className={prose} dangerouslySetInnerHTML={md(d.lair.intro)} />}
          {d.lair.effects?.map((e, i) => (
            <p key={i} className="mt-1 text-sm">
              <span className="font-semibold italic">{e.name}: </span>
              {e.description}
            </p>
          ))}
          {d.lair.outro && <div className={`${prose} mt-1`} dangerouslySetInnerHTML={md(d.lair.outro)} />}
        </section>
      )}
      {d.quotes?.map((q, i) => (
        <blockquote key={i} className="read-aloud text-sm">
          {q.text}
          {q.by && <footer className="mt-1 text-right text-xs not-italic text-muted">– {q.by}</footer>}
        </blockquote>
      ))}
    </section>
  )
}
