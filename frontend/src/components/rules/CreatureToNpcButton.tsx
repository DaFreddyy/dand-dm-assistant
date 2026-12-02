import { ExternalLink, LayoutTemplate, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useCreateNpc } from '@/api/entities'
import { useCreateStatTemplate } from '@/api/statTemplates'
import { Button } from '@/components/ui'
import { creatureToNpc, creatureToTemplate } from '@/rules/creatureToNpc'
import type { Rule } from '@/rules/types'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useToasts } from '@/stores/toast'

/**
 * Kreatur aus dem SRD als Gegnertyp (NPC) mit Stat-Block anlegen. Danach wird der Knopf zu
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
      title="Als Gegnertyp mit Stat-Block in die NPCs übernehmen"
      onClick={() =>
        create.mutate(creatureToNpc(rule, lang), {
          onSuccess: (npc) => {
            setCreated({ ruleId: rule.id, npcId: npc.id })
            toast(`„${npc.name}“ als Gegnertyp angelegt`)
          },
          onError: () => toast('NPC konnte nicht angelegt werden'),
        })
      }
    >
      <UserPlus className="size-4" /> Als NPC
    </Button>
  )
}

/** Kreatur aus dem SRD als Stat-Vorlage anlegen – danach „Vorlage öffnen“. */
export function CreatureToTemplateButton({ rule }: { rule: Rule }) {
  const cid = useApp((s) => s.campaignId)
  const { lang, closeOverlay } = useRules()
  const create = useCreateStatTemplate(cid ?? 0)
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)
  const [created, setCreated] = useState<{ ruleId: string; id: number } | null>(null)
  if (rule.kategorie !== 'kreatur' || !cid) return null

  if (created?.ruleId === rule.id) {
    return (
      <Button
        size="sm"
        variant="primary"
        onClick={() => {
          closeOverlay()
          navigate(`/vorlagen/${created.id}`)
        }}
      >
        <ExternalLink className="size-4" /> Vorlage öffnen
      </Button>
    )
  }

  return (
    <Button
      size="sm"
      disabled={create.isPending}
      title="Werte als Stat-Vorlage speichern – lässt sich danach auf beliebige NPCs ziehen"
      onClick={() =>
        create.mutate(creatureToTemplate(rule, lang), {
          onSuccess: (t) => {
            setCreated({ ruleId: rule.id, id: t.id })
            toast(`„${t.name}“ als Vorlage angelegt`)
          },
          onError: () => toast('Vorlage konnte nicht angelegt werden'),
        })
      }
    >
      <LayoutTemplate className="size-4" /> Als Vorlage
    </Button>
  )
}
