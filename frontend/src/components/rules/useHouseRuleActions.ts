import { useCreateHouseRule, useDeleteHouseRule, useRestoreHouseRule } from '@/api/houseRules'
import { CATEGORY_TO_DB, fromRuleFile } from '@/rules/houseRules'
import type { Rule } from '@/rules/types'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useToasts } from '@/stores/toast'

/** Anlegen (leer oder zu einer SRD-Regel), Löschen mit Rückgängig, Import aus dem Regel-Assistenten */
export function useHouseRuleActions() {
  const cid = useApp((s) => s.campaignId) ?? 0
  const create = useCreateHouseRule(cid)
  const remove = useDeleteHouseRule()
  const restore = useRestoreHouseRule()
  const { editHouseRule, lang } = useRules()
  const toast = useToasts((s) => s.show)

  return {
    /** neue Hausregel; mit `base` ergänzt sie diese SRD-Regel */
    async start(base?: Rule) {
      const created = await create.mutateAsync(
        base
          ? {
              title: `${base.titel} (Hausregel)`,
              lang,
              category: CATEGORY_TO_DB[base.kategorie],
              overrides: base.id,
              override_mode: 'supplement',
            }
          : { title: lang === 'de' ? 'Neue Hausregel' : 'New house rule', lang },
      )
      editHouseRule(created.id)
    },
    async remove(id: number, title: string) {
      await remove.mutateAsync(id)
      editHouseRule(null)
      toast(`„${title}“ in den Papierkorb gelegt`, { label: 'Rückgängig', run: () => restore.mutate(id) })
    },
    async importFile(file: File) {
      try {
        const rules = fromRuleFile(JSON.parse(await file.text()), lang)
        for (const body of rules) await create.mutateAsync(body)
        toast(rules.length ? `${rules.length} Hausregeln importiert` : 'Keine Hausregeln in der Datei gefunden')
      } catch {
        toast('Datei konnte nicht gelesen werden (erwartet: JSON aus dem Regel-Assistenten)')
      }
    },
  }
}
