import { useEffect, useState } from 'react'
import { renderMarkdown } from '@/rules/markdown'
import { otherLang } from '@/rules/rulebook'
import { getRulebooks } from '@/rules/useRulebooks'
import { useRules } from '@/stores/rules'
import { RuleCategoryPill } from './RuleCard'

const DELAY = 350

/**
 * Vorschau-Karte beim Überfahren eines Regelverweises. Ein Listener für die ganze App:
 * jedes Element mit `data-rule="<Regel-ID>"` (Chips im Editor, in Ansichten, im Kontextpanel).
 */
export function RuleHoverPreview() {
  const lang = useRules((s) => s.lang)
  const [state, setState] = useState<{ id: string; rect: DOMRect; full: boolean; hint: string | null } | null>(null)

  useEffect(() => {
    let timer: number | undefined
    let current: Element | null = null
    const over = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-rule]') ?? null
      if (el === current) return
      current = el
      window.clearTimeout(timer)
      if (!el) return setState(null)
      timer = window.setTimeout(() => {
        const id = el.getAttribute('data-rule')
        if (id) setState({ id, rect: el.getBoundingClientRect(), full: el.hasAttribute('data-rule-full'), hint: el.getAttribute('data-rule-hint') })
      }, DELAY)
    }
    const hide = () => {
      window.clearTimeout(timer)
      current = null
      setState(null)
    }
    document.addEventListener('mouseover', over)
    document.addEventListener('keydown', hide)
    document.addEventListener('mousedown', hide)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('mouseover', over)
      document.removeEventListener('keydown', hide)
      document.removeEventListener('mousedown', hide)
      window.removeEventListener('scroll', hide, true)
    }
  }, [])

  if (!state) return null
  const books = getRulebooks()
  const rule = books[lang].rules.get(state.id) ?? books[otherLang(lang)].rules.get(state.id)
  if (!rule) return null

  // Volle Ansicht (Aktionsfeld): Werte wie Reichweite/Dauer und die ganze Kurzfassung
  const full = state.full
  const width = full ? 380 : 320
  const below = state.rect.bottom + 6 + (full ? 360 : 220) < window.innerHeight
  const mechanics = full ? (rule.mechanik ?? []).filter((m) => !/^(grad|level|klassen|classes)$/i.test(m.betrifft)) : []
  return (
    <div
      role="tooltip"
      style={{
        left: Math.max(8, Math.min(state.rect.left, window.innerWidth - width - 8)),
        ...(below ? { top: state.rect.bottom + 6 } : { bottom: window.innerHeight - state.rect.top + 6 }),
        width,
      }}
      className="pointer-events-none fixed z-50 space-y-1.5 rounded-lg border border-border bg-panel p-3 text-xs shadow-2xl"
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{rule.titel}</span>
        <RuleCategoryPill rule={rule} lang={lang} compact />
      </div>
      {mechanics.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5" data-testid="rule-hover-mechanics">
          {mechanics.map((m) => (
            <div key={m.betrifft} className="contents">
              <dt className="text-muted">{m.betrifft}</dt>
              <dd>{m.effekt}</dd>
            </div>
          ))}
        </dl>
      )}
      {full && rule.details ? (
        <div className="rule-details max-h-[45vh] overflow-hidden" data-testid="rule-hover-details" dangerouslySetInnerHTML={{ __html: renderMarkdown(rule.details) }} />
      ) : (
        <ul className="list-disc space-y-0.5 pl-4">
          {rule.kurzfassung.slice(0, 3).map((line, i) => (
            <li key={i} className="line-clamp-3">
              {line}
            </li>
          ))}
        </ul>
      )}
      <div className="text-[10px] text-muted">{state.hint ?? 'Klicken öffnet die Regel'}</div>
    </div>
  )
}
