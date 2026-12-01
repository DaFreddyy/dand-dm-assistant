import { ExternalLink, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useCreateNpc } from '@/api/entities'
import { Button } from '@/components/ui'
import { creatureToNpc } from '@/rules/creatureToNpc'
import type { Rule } from '@/rules/types'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useToasts } from '@/stores/toast'

/**
 * Kreatur aus dem SRD als NPC-Vorlage mit Stat-Block anlegen. Danach wird der Knopf zu
 * „NPC öffnen“ (Toasts liegen unter offenen Dialogen und wären dort nicht klickbar).
 */
export function CreatureToNpcButton({ rule }: { rule: Rule }) {
  const cid = useApp((s) => s.campaignId)
  const { lang, closeOverlay } = useRules()
  const create = useCreateNpc(cid ?? 0)
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)
  // zuletzt angelegter NPC je Regel – beim Wechsel der Karte wieder „Als NPC“
  const [created, setCreated] = useState<{ ruleId: string; npcId: number } | null>(null)
  if (rule.kategorie !== 'kreatur' || !cid) return null

  if (created?.ruleId === rule.id) {
    return (
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          closeOverlay()
          navigate(`/npcs/${created.npcId}`)
        }}
      >
        <ExternalLink className="size-4" /> NPC öffnen
      </Button>
    )
  }

  return (
    <Button
      size="sm"
      disabled={create.isPending}
      title="Als Gegner-Vorlage mit Stat-Block in die NPCs übernehmen"
      onClick={() =>
        create.mutate(creatureToNpc(rule, lang), {
          onSuccess: (npc) => {
            setCreated({ ruleId: rule.id, npcId: npc.id })
            toast(`„${npc.name}“ als NPC-Vorlage angelegt`)
          },
          onError: () => toast('NPC konnte nicht angelegt werden'),
        })
      }
    >
      <UserPlus className="size-4" /> Als NPC
    </Button>
  )
}
