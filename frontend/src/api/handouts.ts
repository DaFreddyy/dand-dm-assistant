import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type Handout = S['HandoutOut']
export type HandoutPatch = S['HandoutUpdate']

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['handouts'] })
  void qc.invalidateQueries({ queryKey: ['search'] })
  void qc.invalidateQueries({ queryKey: ['backlinks'] })
}

export function useHandouts(cid: number | null) {
  return useQuery({
    queryKey: ['handouts', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/handouts', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useHandout(id: number) {
  return useQuery({
    queryKey: ['handout', id],
    queryFn: async () => unwrap(await api.GET('/api/handouts/{handout_id}', { params: { path: { handout_id: id } } })),
  })
}

export function useCreateHandout(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['HandoutCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/handouts', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: (h) => {
      qc.setQueryData(['handout', h.id], h)
      refresh(qc)
    },
  })
}

export function useUpdateHandout(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: HandoutPatch) =>
      unwrap(await api.PATCH('/api/handouts/{handout_id}', { params: { path: { handout_id: id } }, body })),
    onSuccess: (h) => {
      qc.setQueryData(['handout', id], h)
      refresh(qc)
    },
  })
}
