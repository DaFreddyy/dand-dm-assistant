import DOMPurify from 'dompurify'
import { marked } from 'marked'
import { ChevronDown, ChevronRight, Home } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { abilityMod, CATEGORY_LABEL, DATA_LABEL, UI } from '@/rules/labels'
import { otherLang, type Rulebooks } from '@/rules/rulebook'
import type { Lang, Rule } from '@/rules/types'
import { cn } from '@/lib/utils'

const MAX_REFS = 12
const HIDDEN_DATA = new Set([
  'konzentration',
  'ritual',
  'einstimmung',
  'schuleCode',
  'seltenheitCode',
  'hgWert',
  'quelle',
  'attribute',
  'klasse',
  'stufe',
  'art',
])

function renderMarkdown(md: string): string {
  return DOMPurify.sanitize(marked.parse(md, { async: false }))
}

function formatValue(v: unknown): string {
  if (Array.isArray(v)) return v.join(', ')
  if (typeof v === 'boolean') return v ? '✓' : '–'
  return String(v)
}

export function RuleCategoryPill({
  rule,
  lang,
  compact = false,
}: {
  rule: Pick<Rule, 'kategorie' | 'unterkategorie'>
  lang: Lang
  /** ohne Unterkategorie (enge Listen) */
  compact?: boolean
}) {
  return (
    <span className={cn('shrink-0 rounded border border-current/40 px-1.5 py-0.5 text-[11px] font-medium', `rule-cat-${rule.kategorie}`)}>
      {CATEGORY_LABEL[lang][rule.kategorie]}
      {!compact && rule.unterkategorie && rule.unterkategorie !== CATEGORY_LABEL[lang][rule.kategorie] && (
        <span className="text-muted"> · {rule.unterkategorie}</span>
      )}
    </span>
  )
}

function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'accent' }) {
  return (
    <span
      className={cn(
        'rounded px-1.5 py-0.5 text-[11px] font-medium',
        tone === 'accent' ? 'bg-accent text-accent-fg' : 'bg-panel-2 text-fg',
      )}
    >
      {children}
    </span>
  )
}

/**
 * Regelkarte: Titel, Kurzfassung, Werte, Mechanik-Tabelle, Volltext (aufklappbar),
 * Hausregel-Hinweise und Querverweise. `onOpenRule` öffnet einen Verweis.
 */
export function RuleCard({
  rule,
  books,
  lang,
  showOther = false,
  onOpenRule,
  actions,
}: {
  rule: Rule
  books: Rulebooks
  lang: Lang
  showOther?: boolean
  onOpenRule?: (id: string) => void
  actions?: ReactNode
}) {
  const [fullText, setFullText] = useState(rule.kurzfassung.length === 0)
  const [allRefs, setAllRefs] = useState(false)
  const t = UI[lang]
  const book = books[lang]
  const other = books[otherLang(lang)].rules.get(rule.id)
  const house = book.houseRulesFor.get(rule.id) ?? []
  const details = useMemo(() => (fullText && rule.details ? renderMarkdown(rule.details) : ''), [fullText, rule.details])
  const abilities = rule.daten?.attribute as Record<string, number> | undefined
  // Steht die Mechanik-Tabelle schon da, wären die Werte doppelt
  const mechanics = (rule.mechanik ?? []).filter((m) => !abilities || !/^(attribute|abilities)$/i.test(m.betrifft))
  const data = rule.mechanik?.length
    ? []
    : Object.entries(rule.daten ?? {}).filter(([k, v]) => !HIDDEN_DATA.has(k) && v !== '' && v != null)
  const isHouse = rule.quelle.typ === 'custom'
  // Stichpunkte, die nur eine Zeile der Mechanik-Tabelle wiederholen, nicht doppelt zeigen
  const summary = rule.kurzfassung.filter((line) => !mechanics.some((m) => line.startsWith(`${m.betrifft}: `)))
  const refs = (rule.verweise ?? []).filter((id) => book.rules.has(id))
  const shownRefs = allRefs ? refs : refs.slice(0, MAX_REFS)

  return (
    <article className="space-y-3 text-sm" data-rule-id={rule.id}>
      <header className="space-y-1.5">
        <div className="flex items-start gap-2">
          <h2 className="min-w-0 flex-1 text-lg leading-tight font-semibold">{rule.titel}</h2>
          {actions}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <RuleCategoryPill rule={rule} lang={lang} />
          {rule.daten?.konzentration === true && <Badge>{t.concentration}</Badge>}
          {rule.daten?.ritual === true && <Badge>{t.ritual}</Badge>}
          {rule.daten?.einstimmung === true && <Badge>{t.attunement}</Badge>}
          {isHouse && <Badge tone="accent">{t.house}</Badge>}
          {rule.fallbackLang && <Badge>{UI[rule.fallbackLang].onlyIn}</Badge>}
          {other && other.titel !== rule.titel && <span className="text-xs text-muted">{other.titel}</span>}
        </div>
      </header>

      {house.map((h) => (
        <button
          key={h.id}
          onClick={() => onOpenRule?.(h.id)}
          className="flex w-full items-start gap-2 rounded-md border border-accent/50 bg-accent/10 px-3 py-2 text-left"
        >
          <Home className="mt-0.5 size-4 shrink-0 text-accent" />
          <span>
            <span className="font-medium">{h.ueberschreibModus === 'ersetzt' ? t.replaces : t.supplements}: </span>
            {h.titel} – <span className="text-muted">{h.kurzfassung[0]}</span>
          </span>
        </button>
      ))}

      {summary.length > 0 && (
        <ul className="list-disc space-y-1 pl-5">
          {summary.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      )}

      {data.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-md bg-panel-2 px-3 py-2 text-xs">
          {data.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted">{DATA_LABEL[lang][k] ?? k}</dt>
              <dd>{formatValue(v)}</dd>
            </div>
          ))}
        </dl>
      )}

      {abilities && (
        <div className="grid grid-cols-6 gap-1 text-center text-xs">
          {Object.entries(abilities).map(([k, v]) => (
            <div key={k} className="rounded-md border border-border py-1">
              <div className="text-[10px] font-semibold text-muted uppercase">{k}</div>
              <div>
                {v} <span className="text-muted">({abilityMod(v)})</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {mechanics.length > 0 && (
        <table className="w-full border-collapse text-xs">
          <caption className="mb-1 text-left text-[11px] font-semibold text-muted uppercase">{t.mechanics}</caption>
          <tbody>
            {mechanics.map((m, i) => (
              <tr key={i} className="border-t border-border align-top">
                <th className="w-1/4 py-1 pr-2 text-left font-medium">{m.betrifft}</th>
                <td className="py-1">
                  {m.effekt}
                  {m.bedingung && <span className="block text-muted">{m.bedingung}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {rule.beispiele && rule.beispiele.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold text-muted uppercase">{t.examples}</div>
          {rule.beispiele.map((b, i) => (
            <p key={i} className="mt-1 border-l-2 border-border pl-2 italic">
              {b}
            </p>
          ))}
        </div>
      )}

      {rule.details && (
        <div>
          <button
            onClick={() => setFullText((v) => !v)}
            className="flex items-center gap-1 text-[11px] font-semibold text-muted uppercase hover:text-fg"
            aria-expanded={fullText}
          >
            {fullText ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
            {t.fullText}
          </button>
          {/* Inhalt stammt aus den gebündelten SRD-Daten bzw. Hausregeln und wird bereinigt */}
          {fullText && <div className="rule-details mt-1" dangerouslySetInnerHTML={{ __html: details }} />}
        </div>
      )}

      {showOther && other && (
        <section className="rounded-md border border-border px-3 py-2">
          <div className="text-[11px] font-semibold text-muted uppercase">
            {otherLang(lang).toUpperCase()} · {other.titel}
          </div>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            {other.kurzfassung.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </section>
      )}

      {refs.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-muted uppercase">{t.seeAlso}</span>
          {shownRefs.map((id) => (
            <button key={id} data-rule={id} onClick={() => onOpenRule?.(id)} className="mention-rule text-xs">
              {book.rules.get(id)!.titel}
            </button>
          ))}
          {refs.length > MAX_REFS && (
            <button onClick={() => setAllRefs((v) => !v)} className="text-xs text-muted hover:text-fg">
              {allRefs ? t.fewer : `+${refs.length - MAX_REFS} ${t.more}`}
            </button>
          )}
        </div>
      )}

      <footer className="text-[11px] text-muted">
        {t.source}: {isHouse ? (rule.quelle.autor ?? t.house) : `${rule.quelle.werk ?? 'SRD'} ${rule.quelle.version ?? ''}`.trim()}
        {rule.quelle.abschnitt && ` · ${rule.quelle.abschnitt}`}
        {rule.quelle.lizenz && ` · ${rule.quelle.lizenz}`}
      </footer>
    </article>
  )
}
