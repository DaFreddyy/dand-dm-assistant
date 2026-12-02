import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type Combat = S['CombatOut']
export type Combatant = S['CombatantOut']
export type CombatantPatch = S['CombatantPatch']
export type PlayerInitiative = S['PlayerInitiative']
export type CombatArea = S['CombatAreaOut']
export type CombatAreaIn = S['CombatAreaFields']

const key = (cid: number | null) => ['combat', cid] as const

export function useCombat(cid: number | null) {
  return useQuery({
    queryKey: key(cid),
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/combat', { params: { path: { campaign_id: cid! } } })),
  })
}

/** Alle Kampf-Aktionen liefern den ganzen Kampf zurück → direkt in den Cache schreiben. */
function useCombatMutation<T>(cid: number | null, fn: (arg: T) => Promise<Combat | null>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (combat) => {
      qc.setQueryData(key(cid), combat && combat.status === 'active' ? combat : null)
      // TP von Spielercharakteren liegen am Charakter
      void qc.invalidateQueries({ queryKey: ['pcs'] })
      void qc.invalidateQueries({ queryKey: ['pc'] })
    },
  })
}

export function useCombatActions(cid: number | null, combatId: number | null) {
  const id = combatId ?? 0
  return {
    start: useCombatMutation(cid, async (body: S['CombatStart']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/combat', { params: { path: { campaign_id: cid! } }, body })),
    ),
    patch: useCombatMutation(cid, async (body: S['CombatPatch']) =>
      unwrap(await api.PATCH('/api/combats/{combat_id}', { params: { path: { combat_id: id } }, body })),
    ),
    next: useCombatMutation(cid, async () =>
      unwrap(await api.POST('/api/combats/{combat_id}/next', { params: { path: { combat_id: id } } })),
    ),
    prev: useCombatMutation(cid, async () =>
      unwrap(await api.POST('/api/combats/{combat_id}/prev', { params: { path: { combat_id: id } } })),
    ),
    roll: useCombatMutation(cid, async () =>
      unwrap(await api.POST('/api/combats/{combat_id}/roll', { params: { path: { combat_id: id } } })),
    ),
    end: useCombatMutation(cid, async () =>
      unwrap(await api.POST('/api/combats/{combat_id}/end', { params: { path: { combat_id: id } } })),
    ),
    add: useCombatMutation(cid, async (body: S['CombatantIn']) =>
      unwrap(await api.POST('/api/combats/{combat_id}/combatants', { params: { path: { combat_id: id } }, body })),
    ),
    update: useCombatMutation(cid, async ({ id: cId, body }: { id: number; body: CombatantPatch }) =>
      unwrap(await api.PATCH('/api/combatants/{combatant_id}', { params: { path: { combatant_id: cId } }, body })),
    ),
    remove: useCombatMutation(cid, async (cId: number) =>
      unwrap(await api.DELETE('/api/combatants/{combatant_id}', { params: { path: { combatant_id: cId } } })),
    ),
    addArea: useCombatMutation(cid, async (body: CombatAreaIn) =>
      unwrap(await api.POST('/api/combats/{combat_id}/areas', { params: { path: { combat_id: id } }, body })),
    ),
    removeArea: useCombatMutation(cid, async (areaId: number) =>
      unwrap(await api.DELETE('/api/combat-areas/{area_id}', { params: { path: { area_id: areaId } } })),
    ),
    restoreArea: useCombatMutation(cid, async (areaId: number) =>
      unwrap(await api.POST('/api/combat-areas/{area_id}/restore', { params: { path: { area_id: areaId } } })),
    ),
    restore: useCombatMutation(cid, async (cId: number) =>
      unwrap(await api.POST('/api/combatants/{combatant_id}/restore', { params: { path: { combatant_id: cId } } })),
    ),
  }
}

export function usePlayerInitiative(pollMs = 1000) {
  return useQuery({
    queryKey: ['player', 'initiative'],
    refetchInterval: pollMs,
    queryFn: async () => unwrap(await api.GET('/api/player/initiative')),
  })
}
