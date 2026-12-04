import { useMemo } from 'react'
import type { Combatant } from '@/api/combat'
import { type NPC, type PC, useNpcs, usePcs } from '@/api/entities'
import { type CombatAction, type Defense, actionsFromNpc, actionsFromSheet, npcDefense, pcDefense } from '@/lib/actions'
import type { Sheet } from '@/lib/character'
import { SPELLCASTING_NAME, mergeSpellLists, npcSpellMod, parseSpellcasting, spellActions, spellFinder } from '@/lib/npcSpells'
import { getRulebooks } from '@/rules/useRulebooks'

let finder: ((name: string) => ReturnType<ReturnType<typeof spellFinder>>) | null = null
const findSpell = (name: string) => {
  const books = getRulebooks()
  finder ??= spellFinder([books.de.rules.values(), books.en.rules.values()], (id) => books.de.rules.get(id))
  return finder(name)
}

/** Aktionen eines NPC inkl. Zauber aus „Zauberwirken“ (Liste → je Zauber eine Aktion). */
export function npcActions(actions: NonNullable<NPC['actions']>, npc?: Pick<NPC, 'str_score' | 'dex_score' | 'con_score' | 'int_score' | 'wis_score' | 'cha_score' | 'challenge'>): CombatAction[] {
  const merged = mergeSpellLists(actions)
  const scores = { str: npc?.str_score, dex: npc?.dex_score, con: npc?.con_score, int: npc?.int_score, wis: npc?.wis_score, cha: npc?.cha_score }
  const spells = merged.flatMap((a, i) => {
    if (!SPELLCASTING_NAME.test(a.name.trim())) return []
    const casting = parseSpellcasting(a.description)
    return casting ? spellActions(casting, `z:${i}`, findSpell, npcSpellMod(casting, scores, npc?.challenge)) : []
  })
  return [...actionsFromNpc(merged), ...spells]
}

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
  if (c.npc_id) {
    const npc = ents.npcs.get(c.npc_id)
    return npcActions(npc?.actions ?? [], npc)
  }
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
