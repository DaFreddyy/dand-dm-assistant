import { Pin, X } from 'lucide-react'
import { useRuleRefs } from '@/api/memory'
import { otherLang } from '@/rules/rulebook'
import { getRulebooks, resolveRef } from '@/rules/useRulebooks'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { Kbd } from '@/components/ui'
import { RuleCategoryPill } from './RuleCard'

/**
 * Regel-Pins am Spieltisch: die #-Verweise der aktiven Szene plus von Hand angeheftete Regeln,
 * jeweils mit Kurzfassung – lesbar ohne Klick, Klick öffnet die volle Karte.
 */
export function RulePins({ sceneId }: { sceneId: number | null }) {
  const cid = useApp((s) => s.campaignId)
  const { data: refs = [] } = useRuleRefs(cid, sceneId ? { type: 'scene', id: sceneId } : null)
  const { pins, togglePin, openRule, lang } = useRules()
  const books = getRulebooks()

  const fromScene = refs.flatMap((r) => {
    const id = resolveRef(r.ref)
    return id ? [id] : []
  })
  const ids = [...new Set([...fromScene, ...pins])]
  const sceneSet = new Set(fromScene)

  // nichts angeheftet: eine Zeile statt eines leeren Kastens
  if (ids.length === 0)
    return (
      <p className="flex items-center gap-2 text-xs text-muted" title="Verweise in der Szene („#“ im Text) erscheinen hier automatisch; weitere Regeln in der Regelsuche anheften">
        <Pin className="size-3.5" /> Keine Regeln angeheftet · <Kbd>Alt+R</Kbd> sucht
      </p>
    )
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Pin className="size-4 text-muted" /> Regeln
        <span className="ml-auto font-sans text-xs font-normal text-muted [font-size-adjust:none]">
          <Kbd>Alt+R</Kbd> suchen, <Kbd>Enter</Kbd> heftet an
        </span>
      </h2>
      <ul className="space-y-1.5">
        {ids.map((id) => {
          const rule = books[lang].rules.get(id) ?? books[otherLang(lang)].rules.get(id)
          if (!rule) return null
          return (
            <li key={id} className="rounded-md border border-border bg-panel">
              <div className="flex items-center gap-2 px-2 pt-2">
                <button data-rule={id} onClick={() => openRule(id)} className="min-w-0 flex-1 truncate text-left text-sm font-medium hover:underline">
                  {rule.titel}
                </button>
                <RuleCategoryPill rule={rule} lang={lang} compact />
                {sceneSet.has(id) ? (
                  <span className="text-[10px] text-muted" title="Verweis aus der Szene">
                    Szene
                  </span>
                ) : (
                  <button
                    onClick={() => togglePin(id)}
                    aria-label={`${rule.titel} lösen`}
                    title="Lösen"
                    className="rounded p-0.5 text-muted hover:bg-panel-2 hover:text-fg"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
              <button data-rule={id} onClick={() => openRule(id)} className="block w-full px-2 pt-1 pb-2 text-left">
                <ul className="list-disc space-y-0.5 pl-4 text-xs text-muted">
                  {rule.kurzfassung.slice(0, 2).map((line, i) => (
                    <li key={i} className="line-clamp-2">
                      {line}
                    </li>
                  ))}
                </ul>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
