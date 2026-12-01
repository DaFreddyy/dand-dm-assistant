import { useEffect } from 'react'
import { useHouseRules } from '@/api/houseRules'
import { toHouseRules } from '@/rules/houseRules'
import { setHouseRules } from '@/rules/useRulebooks'
import { useApp } from '@/stores/app'

/** Hält die Hausregeln der aktiven Kampagne im Regelwerk aktuell (Suche, Karten, Verweise). */
export function HouseRulesSync() {
  const cid = useApp((s) => s.campaignId)
  const { data } = useHouseRules(cid)
  useEffect(() => {
    setHouseRules(toHouseRules(data ?? []))
  }, [data])
  return null
}
