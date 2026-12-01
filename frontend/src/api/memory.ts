import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type GameSession = S['SessionOut']
export type SessionPatch = S['SessionUpdate']
export type Interaction = S['InteractionOut']
export type InteractionCreate = S['InteractionCreate']
export type Attitude = S['AttitudeOut']
export type AttitudeValue = Attitude['attitude']
export type Thread = S['ThreadOut']
export type ThreadKind = NonNullable<Thread['kind']>
export type SearchHit = S['SearchHit']
export type Backlink = S['Backlink']
export type RuleRef = S['RuleRef']

export const ATTITUDES: Record<AttitudeValue, { label: string; className: string; dot: string }> = {
  allied: { label: 'verbündet', className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400', dot: 'bg-emerald-500' },
  friendly: { label: 'freundlich', className: 'border-lime-500/40 bg-lime-500/15 text-lime-700 dark:text-lime-400', dot: 'bg-lime-500' },
  neutral: { label: 'neutral', className: 'border-muted/40 bg-muted/15 text-muted', dot: 'bg-muted' },
  suspicious: { label: 'misstrauisch', className: 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400', dot: 'bg-amber-500' },
  hostile: { label: 'feindselig', className: 'border-danger/40 bg-danger/15 text-danger', dot: 'bg-danger' },
}

export const THREAD_KINDS: Record<ThreadKind, string> = {
  promise: 'Versprechen',
  debt: 'Schuld',
  rumor: 'Gerücht',
  consequence: 'Konsequenz',
}

const invalidateMemory = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all(
    ['sessions', 'session', 'interactions', 'attitudes', 'threads', 'backlinks', 'search'].map((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    ),
  )

// ------------------------------------------------------------- Sitzungen

export function useSessions(cid: number | null) {
  return useQuery({
    queryKey: ['sessions', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/sessions', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useGameSession(id: number) {
  return useQuery({
    queryKey: ['session', id],
    queryFn: async () =>
      unwrap(await api.GET('/api/sessions/{session_id}', { params: { path: { session_id: id } } })),
  })
}

export function useCreateSession(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['SessionCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/sessions', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => invalidateMemory(qc),
  })
}

export function useUpdateSession(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: SessionPatch) =>
      unwrap(await api.PATCH('/api/sessions/{session_id}', { params: { path: { session_id: id } }, body })),
    onSuccess: (s) => {
      qc.setQueryData(['session', id], s)
      void qc.invalidateQueries({ queryKey: ['sessions'] })
    },
  })
}

// ------------------------------------------------------------- Begegnungen

export interface InteractionFilters {
  session_id?: number
  npc_id?: number
  pc_id?: number
}

export function useInteractions(cid: number | null, filters: InteractionFilters = {}) {
  return useQuery({
    queryKey: ['interactions', cid, filters],
    enabled: cid !== null,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/interactions', {
          params: { path: { campaign_id: cid! }, query: filters },
        }),
      ),
  })
}

export function useCreateInteraction(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: InteractionCreate) =>
      unwrap(
        await api.POST('/api/campaigns/{campaign_id}/interactions', { params: { path: { campaign_id: cid } }, body }),
      ),
    onSuccess: () => invalidateMemory(qc),
  })
}

export function useUpdateInteraction() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...body }: S['InteractionUpdate'] & { id: number }) =>
      unwrap(
        await api.PATCH('/api/interactions/{interaction_id}', { params: { path: { interaction_id: id } }, body }),
      ),
    onSuccess: () => invalidateMemory(qc),
  })
}

// ------------------------------------------------------------- Haltungen

export function useCurrentAttitudes(cid: number | null, filters: { npc_id?: number; pc_id?: number } = {}) {
  return useQuery({
    queryKey: ['attitudes', cid, filters],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/attitudes', {
          params: { path: { campaign_id: cid! }, query: filters },
        }),
      ),
  })
}

export function useAttitudeHistory(npcId: number) {
  return useQuery({
    queryKey: ['attitudes', 'history', npcId],
    queryFn: async () =>
      unwrap(await api.GET('/api/npcs/{npc_id}/attitudes', { params: { path: { npc_id: npcId } } })),
  })
}

export function useSetAttitude(npcId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['AttitudeCreate']) =>
      unwrap(await api.POST('/api/npcs/{npc_id}/attitudes', { params: { path: { npc_id: npcId } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['attitudes'] }),
  })
}

// ------------------------------------------------------------- Offene Fäden

export function useThreads(
  cid: number | null,
  filters: { thread_status?: Thread['status']; npc_id?: number; pc_id?: number } = {},
) {
  return useQuery({
    queryKey: ['threads', cid, filters],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/threads', {
          params: { path: { campaign_id: cid! }, query: filters },
        }),
      ),
  })
}

export function useCreateThread(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['ThreadCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/threads', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => invalidateMemory(qc),
  })
}

export function useUpdateThread() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...body }: S['ThreadUpdate'] & { id: number }) =>
      unwrap(await api.PATCH('/api/threads/{thread_id}', { params: { path: { thread_id: id } }, body })),
    onSuccess: () => invalidateMemory(qc),
  })
}

// ------------------------------------------------------------- Suche & Backlinks

export async function searchEntities(cid: number, q: string, types: SearchHit['type'][] = [], limit = 8) {
  return unwrap(
    await api.GET('/api/campaigns/{campaign_id}/search', {
      params: { path: { campaign_id: cid }, query: { q, types, limit } },
    }),
  )
}

export function useSearch(cid: number | null, q: string) {
  return useQuery({
    queryKey: ['search', cid, q],
    enabled: cid !== null && q.trim().length > 0,
    placeholderData: keepPreviousData,
    queryFn: () => searchEntities(cid!, q, [], 12),
  })
}

export function useBacklinks(cid: number | null, target: { type: SearchHit['type']; id: number } | null) {
  return useQuery({
    queryKey: ['backlinks', cid, target],
    enabled: cid !== null && target !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/backlinks', {
          params: { path: { campaign_id: cid! }, query: target! },
        }),
      ),
  })
}

/**
 * Regeln, auf die ein Eintrag per #-Verweis zeigt. Der Schlüssel beginnt mit „backlinks“,
 * damit alle Stellen, die nach dem Speichern Backlinks auffrischen, auch diese Liste erneuern.
 */
export function useRuleRefs(cid: number | null, target: { type: SearchHit['type']; id: number } | null) {
  return useQuery({
    queryKey: ['backlinks', 'rules', cid, target],
    enabled: cid !== null && target !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/rule-refs', {
          params: { path: { campaign_id: cid! }, query: target! },
        }),
      ),
  })
}
