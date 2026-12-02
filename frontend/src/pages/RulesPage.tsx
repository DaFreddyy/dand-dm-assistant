import { CreatureToNpcButton, CreatureToTemplateButton } from '@/components/rules/CreatureToNpcButton'
import { useSearchParams } from 'react-router'
import { RuleBrowser } from '@/components/rules/RuleBrowser'

/** Modul „Regeln“: SRD 5.2.1 (DE/EN) mit Suche, Filtern und Regelkarten. */
export function RulesPage() {
  const [params] = useSearchParams()
  return (
    <RuleBrowser
      initialRuleId={params.get('id')}
      className="h-full"
      cardActions={(rule) => (
        <>
          <CreatureToNpcButton rule={rule} />
          <CreatureToTemplateButton rule={rule} />
        </>
      )}
    />
  )
}
