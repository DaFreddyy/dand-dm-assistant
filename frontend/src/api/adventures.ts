import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type Adventure = S['AdventureOut']
export type AdventurePatch = S['AdventureUpdate']
export type AdventureStatus = NonNullable<Adventure['status']>
export type Scene = S['SceneOut']
export type ScenePatch = S['SceneUpdate']
export type SceneType = NonNullable<Scene['type']>
export type SceneStatus = NonNullable<Scene['status']>
export type SceneRole = NonNullable<S['SceneParticipantIO']['role']>
export type SceneBranch = S['SceneBranchIO']
export type Quest = S['QuestOut']
export type QuestPatch = S['QuestUpdate']
export type QuestStatus = NonNullable<Quest['status']>
export type QuestType = NonNullable<Quest['type']>
export type Reward = S['RewardOut']

export const ADVENTURE_STATUS: Record<AdventureStatus, { label: string; className: string }> = {
  planned: { label: 'geplant', className: 'border-sky-500/40 text-sky-700 dark:text-sky-400' },
  running: { label: 'läuft', className: 'border-success/40 text-success' },
  finished: { label: 'abgeschlossen', className: 'border-muted/40 text-muted' },
  abandoned: { label: 'aufgegeben', className: 'border-danger/40 text-danger' },
}
export const SCENE_TYPE: Record<SceneType, string> = {
  combat: 'Kampf',
  social: 'Sozial',
  exploration: 'Erkundung',
  mixed: 'Gemischt',
}
export const SCENE_STATUS: Record<SceneStatus, string> = { planned: 'geplant', played: 'gespielt', skipped: 'übersprungen' }
export const SCENE_ROLE: Record<SceneRole, string> = {
  enemy: 'Gegner',
  ally: 'Verbündeter',
  neutral: 'Neutral',
  quest_giver: 'Auftraggeber',
}
export const QUEST_STATUS: Record<QuestStatus, { label: string; className: string }> = {
  open: { label: 'offen', className: 'border-sky-500/40 text-sky-700 dark:text-sky-400' },
  active: { label: 'aktiv', className: 'border-accent/50 text-accent' },
  completed: { label: 'abgeschlossen', className: 'border-success/40 text-success' },
  failed: { label: 'gescheitert', className: 'border-danger/40 text-danger' },
}
export const QUEST_TYPE: Record<QuestType, string> = { main: 'Hauptquest', side: 'Nebenquest', personal: 'Persönlich' }

const refresh = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all(
    ['adventures', 'adventure', 'scenes', 'scene', 'quests', 'quest', 'rewards', 'search', 'backlinks'].map((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    ),
  )

// ------------------------------------------------------------- Abenteuer

export function useAdventures(cid: number | null) {
  return useQuery({
    queryKey: ['adventures', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/adventures', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useAdventure(id: number) {
  return useQuery({
    queryKey: ['adventure', id],
    queryFn: async () =>
      unwrap(await api.GET('/api/adventures/{adventure_id}', { params: { path: { adventure_id: id } } })),
  })
}

export function useCreateAdventure(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['AdventureCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/adventures', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => refresh(qc),
  })
}

export function useUpdateAdventure(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: AdventurePatch) =>
      unwrap(await api.PATCH('/api/adventures/{adventure_id}', { params: { path: { adventure_id: id } }, body })),
    onSuccess: (a) => {
      qc.setQueryData(['adventure', id], a)
      void qc.invalidateQueries({ queryKey: ['adventures'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

// ------------------------------------------------------------- Szenen

export function useScenes(adventureId: number) {
  return useQuery({
    queryKey: ['scenes', 'adventure', adventureId],
    queryFn: async () =>
      unwrap(await api.GET('/api/adventures/{adventure_id}/scenes', { params: { path: { adventure_id: adventureId } } })),
  })
}

export function useCampaignScenes(cid: number | null, status?: SceneStatus) {
  return useQuery({
    queryKey: ['scenes', 'campaign', cid, status ?? null],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/scenes', {
          params: { path: { campaign_id: cid! }, query: status ? { scene_status: status } : {} },
        }),
      ),
  })
}

export function useScene(id: number | null) {
  return useQuery({
    queryKey: ['scene', id],
    enabled: id !== null,
    queryFn: async () => unwrap(await api.GET('/api/scenes/{scene_id}', { params: { path: { scene_id: id! } } })),
  })
}

export function useCreateScene(adventureId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['SceneCreate']) =>
      unwrap(
        await api.POST('/api/adventures/{adventure_id}/scenes', { params: { path: { adventure_id: adventureId } }, body }),
      ),
    onSuccess: () => refresh(qc),
  })
}

export function useUpdateScene(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: ScenePatch) =>
      unwrap(await api.PATCH('/api/scenes/{scene_id}', { params: { path: { scene_id: id } }, body })),
    onSuccess: (s) => {
      qc.setQueryData(['scene', id], s)
      void qc.invalidateQueries({ queryKey: ['scenes'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

// ------------------------------------------------------------- Quests

export function useQuests(cid: number | null, filters: { quest_status?: QuestStatus; adventure_id?: number } = {}) {
  return useQuery({
    queryKey: ['quests', cid, filters],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/quests', {
          params: { path: { campaign_id: cid! }, query: filters },
        }),
      ),
  })
}

export function useQuest(id: number) {
  return useQuery({
    queryKey: ['quest', id],
    queryFn: async () => unwrap(await api.GET('/api/quests/{quest_id}', { params: { path: { quest_id: id } } })),
  })
}

export function useCreateQuest(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['QuestCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/quests', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => refresh(qc),
  })
}

export function useUpdateQuest() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...body }: QuestPatch & { id: number }) =>
      unwrap(await api.PATCH('/api/quests/{quest_id}', { params: { path: { quest_id: id } }, body })),
    onSuccess: (q) => {
      qc.setQueryData(['quest', q.id], q)
      void qc.invalidateQueries({ queryKey: ['quests'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}

export function useAddQuestUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ questId, ...body }: S['QuestUpdateIn'] & { questId: number }) =>
      unwrap(await api.POST('/api/quests/{quest_id}/updates', { params: { path: { quest_id: questId } }, body })),
    onSuccess: (q) => {
      qc.setQueryData(['quest', q.id], q)
      void qc.invalidateQueries({ queryKey: ['quests'] })
    },
  })
}

// ------------------------------------------------------------- Belohnungen

export function useRewards(cid: number | null, filters: { scene_id?: number; quest_id?: number; pc_id?: number }) {
  return useQuery({
    queryKey: ['rewards', cid, filters],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/rewards', {
          params: { path: { campaign_id: cid! }, query: filters },
        }),
      ),
  })
}

export function useRewardMutations(cid: number) {
  const qc = useQueryClient()
  const done = () => qc.invalidateQueries({ queryKey: ['rewards'] })
  const create = useMutation({
    mutationFn: async (body: S['RewardCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/rewards', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: done,
  })
  const update = useMutation({
    mutationFn: async ({ id, ...body }: S['RewardUpdate'] & { id: number }) =>
      unwrap(await api.PATCH('/api/rewards/{reward_id}', { params: { path: { reward_id: id } }, body })),
    onSuccess: done,
  })
  const remove = useMutation({
    mutationFn: async (id: number) => {
      await api.DELETE('/api/rewards/{reward_id}', { params: { path: { reward_id: id } } })
    },
    onSuccess: done,
  })
  return { create, update, remove }
}

// ------------------------------------------------------------- Sitzung abschließen

export function useCloseSession() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...body }: S['SessionCloseIn'] & { id: number }) =>
      unwrap(await api.POST('/api/sessions/{session_id}/close', { params: { path: { session_id: id } }, body })),
    onSuccess: () =>
      Promise.all(['sessions', 'session', 'scenes', 'scene', 'quests'].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  })
}

/** Kurze Rast für die anwesenden SC: Paktmagie und Ressourcen „kurze Rast“ auf den Bögen zurücksetzen. */
export function useShortRest(sessionId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/sessions/{session_id}/short-rest', { params: { path: { session_id: sessionId } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pcs'] })
      void qc.invalidateQueries({ queryKey: ['pc'] })
    },
  })
}

/** Lange Rast für die anwesenden SC: TP voll, temporäre TP weg, Bögen (Plätze, Ressourcen, Trefferwürfel, Erschöpfung) zurück. */
export function useLongRest(sessionId: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/sessions/{session_id}/long-rest', { params: { path: { session_id: sessionId } } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pcs'] })
      void qc.invalidateQueries({ queryKey: ['pc'] })
      void qc.invalidateQueries({ queryKey: ['combat'] })
    },
  })
}
