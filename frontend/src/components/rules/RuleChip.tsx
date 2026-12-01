import { resolveRef } from '@/rules/useRulebooks'
import { cn } from '@/lib/utils'
import { useRules } from '@/stores/rules'

/**
 * Regelverweis im Text: Klick öffnet die Regel in der Schnellsuche, Hover zeigt eine Vorschau
 * (siehe RuleHoverPreview, reagiert auf `data-rule`). Unbekannte Verweise bleiben als Text sichtbar.
 */
export function RuleChip({ refId, label, className }: { refId: string; label: string; className?: string }) {
  const openRule = useRules((s) => s.openRule)
  const id = resolveRef(refId)
  if (!id) {
    return (
      <span className={cn('mention-rule opacity-60', className)} title="Regel nicht gefunden">
        #{label}
      </span>
    )
  }
  return (
    <button
      type="button"
      data-rule={id}
      onClick={(e) => {
        e.stopPropagation()
        openRule(id)
      }}
      className={cn('mention-rule', className)}
    >
      #{label}
    </button>
  )
}
