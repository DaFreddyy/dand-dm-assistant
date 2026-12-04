import { useMemo } from 'react'
import { CONCENTRATION } from '@/lib/combatRules'
import { otherLang } from '@/rules/rulebook'
import { useRulebooks } from '@/rules/useRulebooks'
import { useRules } from '@/stores/rules'

/** Zustände aus dem Regelwerk (Konzentration zuerst) für Auswahllisten im Tracker und in Szenen. */
export function useConditionOptions() {
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)
  return useMemo(() => {
    const book = books[lang]
    const list = [...book.rules.values()]
      .filter((r) => r.kategorie === 'zustand' && !r.fallbackLang)
      .map((r) => ({ id: r.id, titel: r.titel }))
      .sort((a, b) => a.titel.localeCompare(b.titel, lang))
    const conc = book.rules.get(CONCENTRATION)
    return conc ? [{ id: conc.id, titel: conc.titel }, ...list] : list
  }, [books, lang])
}

/** Titel einer Regel (auch aus dem anderssprachigen Regelwerk), sonst die ID. */
export function useRuleTitle() {
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)
  return (id: string) => books[lang].rules.get(id)?.titel ?? books[otherLang(lang)].rules.get(id)?.titel ?? id
}
