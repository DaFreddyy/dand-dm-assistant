import { CreatureToNpcButton, CreatureToTemplateButton } from '@/components/rules/CreatureToNpcButton'
import { Modal } from '@/components/ui'
import { useRules } from '@/stores/rules'
import { RuleBrowser } from './RuleBrowser'

/** Schnellsuche für Regeln (Alt+R) – von überall aufrufbar, ohne die aktuelle Seite zu verlassen. */
export function RuleOverlay() {
  const { overlayOpen, overlayRuleId, closeOverlay } = useRules()
  return (
    <Modal open={overlayOpen} onClose={closeOverlay} className="mt-16 mb-auto h-[min(42rem,80vh)] max-w-4xl overflow-hidden">
      <RuleBrowser
        initialRuleId={overlayRuleId}
        className="h-full"
        cardActions={(rule) => (
          <>
            <CreatureToNpcButton rule={rule} />
            <CreatureToTemplateButton rule={rule} />
          </>
        )}
      />
    </Modal>
  )
}
