import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Media, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type PC = S['PCOut']
export type PCPatch = S['PCUpdate']
export type NPC = S['NPCOut']
export type NPCPatch = S['NPCUpdate']
export type NPCAction = S['NPCActionIO']
export type PCSkill = S['PCSkillIO']
export type Faction = S['FactionOut']
export type FactionPatch = S['FactionUpdate']

export const keys = {
  pcs: (cid: number) => ['pcs', cid] as const,
  pc: (id: number) => ['pc', id] as const,
  npcs: (cid: number, filters: object = {}) => ['npcs', cid, filters] as const,
  npc: (id: number) => ['npc', id] as const,
  factions: (cid: number) => ['factions', cid] as const,
  faction: (id: number) => ['faction', id] as const,
}

// ------------------------------------------------------------- Spielercharaktere

export function usePcs(cid: number | null) {
  return useQuery({
    queryKey: keys.pcs(cid ?? 0),
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/pcs', { params: { path: { campaign_id: cid! } } })),
  })
}

export function usePc(id: number) {
  return useQuery({
    queryKey: keys.pc(id),
    queryFn: async () => unwrap(await api.GET('/api/pcs/{pc_id}', { params: { path: { pc_id: id } } })),
  })
}

/** SC ändern, ID beim Aufruf (z. B. Zauberplätze aus dem Kampf heraus verbrauchen). */
export function usePatchPc() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: number; body: PCPatch }) =>
      unwrap(await api.PATCH('/api/pcs/{pc_id}', { params: { path: { pc_id: id } }, body })),
    onSuccess: (pc) => {
      qc.setQueryData(keys.pc(pc.id), pc)
      void qc.invalidateQueries({ queryKey: ['pcs'] })
    },
  })
}

export function useCreatePc(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['PCCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/pcs', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: (pc) => {
      qc.setQueryData(keys.pc(pc.id), pc)
      void qc.invalidateQueries({ queryKey: ['pcs'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

export function useUpdatePc(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: PCPatch) =>
      unwrap(await api.PATCH('/api/pcs/{pc_id}', { params: { path: { pc_id: id } }, body })),
    onSuccess: (pc) => {
      qc.setQueryData(keys.pc(id), pc)
      void qc.invalidateQueries({ queryKey: ['pcs'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

// ------------------------------------------------------------- NPCs

export interface NpcFilters {
  q?: string
  npc_status?: NPC['status']
  faction_id?: number
}

export function useNpcs(cid: number | null, filters: NpcFilters = {}) {
  return useQuery({
    queryKey: keys.npcs(cid ?? 0, filters),
    enabled: cid !== null,
    placeholderData: (prev) => prev,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/npcs', {
          params: { path: { campaign_id: cid! }, query: filters },
        }),
      ),
  })
}

export function useNpc(id: number) {
  return useQuery({
    queryKey: keys.npc(id),
    queryFn: async () => unwrap(await api.GET('/api/npcs/{npc_id}', { params: { path: { npc_id: id } } })),
  })
}

export function useCreateNpc(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['NPCCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/npcs', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: (npc) => {
      qc.setQueryData(keys.npc(npc.id), npc)
      void qc.invalidateQueries({ queryKey: ['npcs'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

export function useUpdateNpc(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: NPCPatch) =>
      unwrap(await api.PATCH('/api/npcs/{npc_id}', { params: { path: { npc_id: id } }, body })),
    onSuccess: (npc) => {
      qc.setQueryData(keys.npc(id), npc)
      void qc.invalidateQueries({ queryKey: ['npcs'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

// ------------------------------------------------------------- Fraktionen

export function useFactions(cid: number | null) {
  return useQuery({
    queryKey: keys.factions(cid ?? 0),
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/factions', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useFaction(id: number) {
  return useQuery({
    queryKey: keys.faction(id),
    queryFn: async () =>
      unwrap(await api.GET('/api/factions/{faction_id}', { params: { path: { faction_id: id } } })),
  })
}

export function useCreateFaction(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['FactionCreate']) =>
      unwrap(
        await api.POST('/api/campaigns/{campaign_id}/factions', { params: { path: { campaign_id: cid } }, body }),
      ),
    onSuccess: (f) => {
      qc.setQueryData(keys.faction(f.id), f)
      void qc.invalidateQueries({ queryKey: ['factions'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

export function useUpdateFaction(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: FactionPatch) =>
      unwrap(await api.PATCH('/api/factions/{faction_id}', { params: { path: { faction_id: id } }, body })),
    onSuccess: (f) => {
      qc.setQueryData(keys.faction(id), f)
      void qc.invalidateQueries({ queryKey: ['factions'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

// ------------------------------------------------------------- Löschen / Wiederherstellen

export type EntityKind =
  | 'pcs'
  | 'npcs'
  | 'factions'
  | 'sessions'
  | 'locations'
  | 'maps'
  | 'adventures'
  | 'scenes'
  | 'quests'
  | 'handouts'
  | 'stat-templates'
  | 'random-tables'

/** Papierkorb: Löschen ist weich und lässt sich rückgängig machen. */
export function useTrash(kind: EntityKind) {
  const qc = useQueryClient()
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: [kind] }),
      qc.invalidateQueries({ queryKey: [kind.slice(0, -1)] }),
    ])
  const remove = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/${kind}/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Löschen fehlgeschlagen')
    },
    onSuccess: refresh,
  })
  const restore = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/${kind}/${id}/restore`, { method: 'POST' })
      if (!res.ok) throw new Error('Wiederherstellen fehlgeschlagen')
    },
    onSuccess: refresh,
  })
  return { remove, restore }
}

// ------------------------------------------------------------- Medien

export async function uploadMedia(cid: number, file: File, kind: Media['kind']): Promise<Media> {
  const form = new FormData()
  form.append('file', file)
  form.append('kind', kind)
  const res = await fetch(`/api/campaigns/${cid}/media`, { method: 'POST', body: form })
  const body = await res.json()
  if (!res.ok) throw new Error(typeof body?.detail === 'string' ? body.detail : 'Upload fehlgeschlagen')
  return body as Media
}
