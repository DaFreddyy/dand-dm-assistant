import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type HouseRule = S['HouseRuleOut']
export type HouseRuleCreate = S['HouseRuleCreate']
export type HouseRulePatch = S['HouseRuleUpdate']

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['house-rules'] })
  void qc.invalidateQueries({ queryKey: ['search'] })
  void qc.invalidateQueries({ queryKey: ['backlinks'] })
}

export function useHouseRules(cid: number | null) {
  return useQuery({
    queryKey: ['house-rules', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/house-rules', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useCreateHouseRule(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: HouseRuleCreate) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/house-rules', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => refresh(qc),
  })
}

export function useUpdateHouseRule(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: HouseRulePatch) =>
      unwrap(await api.PATCH('/api/house-rules/{rule_id}', { params: { path: { rule_id: id } }, body })),
    onSuccess: () => refresh(qc),
  })
}

export function useDeleteHouseRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      await api.DELETE('/api/house-rules/{rule_id}', { params: { path: { rule_id: id } } })
      return id
    },
    onSuccess: () => refresh(qc),
  })
}

export function useRestoreHouseRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.POST('/api/house-rules/{rule_id}/restore', { params: { path: { rule_id: id } } })),
    onSuccess: () => refresh(qc),
  })
}
