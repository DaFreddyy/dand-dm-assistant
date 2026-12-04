import { useMemo } from 'react'
import type { Combatant } from '@/api/combat'
import { type NPC, type PC, useNpcs, usePcs } from '@/api/entities'
import { type CombatAction, type Defense, actionsFromNpc, actionsFromSheet, npcDefense, pcDefense } from '@/lib/actions'
import type { Sheet } from '@/lib/character'
import { getRulebooks } from '@/rules/useRulebooks'

export type CombatEntities = { pcs: Map<number, PC>; npcs: Map<number, NPC> }

/** SC und NPCs der Kampagne, nach ID – für Aktionen (Bogen/Stat-Block) und Verteidigung der Ziele. */
export function useCombatEntities(cid: number | null): CombatEntities {
  const { data: pcs = [] } = usePcs(cid)
  const { data: npcs = [] } = useNpcs(cid)
  return useMemo(() => ({ pcs: new Map(pcs.map((p) => [p.id, p])), npcs: new Map(npcs.map((n) => [n.id, n])) }), [pcs, npcs])
}

/** Aktionen eines Teilnehmers: SC aus dem Charakterbogen, NPC aus dem Stat-Block. */
export function actionsFor(c: Combatant, ents: CombatEntities): CombatAction[] {
  if (c.pc_id) {
    const pc = ents.pcs.get(c.pc_id)
    return pc?.sheet ? actionsFromSheet(pc.sheet as Sheet, pc.level ?? 1, (id) => getRulebooks().de.rules.get(id)?.details) : []
  }
  if (c.npc_id) return actionsFromNpc(ents.npcs.get(c.npc_id)?.actions ?? [])
  return []
}

/** Verteidigung eines Ziels; die RK im Kampf (Teilnehmer) hat Vorrang vor dem Bogen. */
export function defenseFor(c: Combatant, ents: CombatEntities): Defense {
  const pc = c.pc_id ? ents.pcs.get(c.pc_id) : undefined
  if (pc) return pcDefense(pc, c.ac)
  const npc = c.npc_id ? ents.npcs.get(c.npc_id) : undefined
  if (npc) return npcDefense(npc, c.ac)
  return {
    ac: c.ac,
    saves: { str: null, dex: null, con: null, int: null, wis: null, cha: null },
    resistances: [],
    immunities: [],
    vulnerabilities: [],
  }
}
