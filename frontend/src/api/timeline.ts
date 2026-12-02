import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type TimelineEntry = S['TimelineEntry']
export type TimelineEvent = S['TimelineEventOut']
export type TimelineEventPatch = S['TimelineEventUpdate']

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['timeline'] })
  void qc.invalidateQueries({ queryKey: ['search'] })
  void qc.invalidateQueries({ queryKey: ['backlinks'] })
}

export function useTimeline(cid: number | null, tagId: number | null = null) {
  return useQuery({
    queryKey: ['timeline', cid, tagId],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/timeline', {
          params: { path: { campaign_id: cid! }, query: tagId ? { tag_id: tagId } : {} },
        }),
      ),
  })
}

export function useTimelineEvent(id: number | null) {
  return useQuery({
    queryKey: ['timeline-event', id],
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/timeline-events/{event_id}', { params: { path: { event_id: id! } } })),
  })
}

export function useCreateTimelineEvent(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['TimelineEventCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/timeline-events', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: (e) => {
      qc.setQueryData(['timeline-event', e.id], e)
      refresh(qc)
    },
  })
}

export function useUpdateTimelineEvent(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: TimelineEventPatch) =>
      unwrap(await api.PATCH('/api/timeline-events/{event_id}', { params: { path: { event_id: id } }, body })),
    onSuccess: (e) => {
      qc.setQueryData(['timeline-event', id], e)
      refresh(qc)
    },
  })
}

export function useTrashTimelineEvent() {
  const qc = useQueryClient()
  return {
    remove: useMutation({
      mutationFn: async (id: number) => {
        const res = await api.DELETE('/api/timeline-events/{event_id}', { params: { path: { event_id: id } } })
        if (res.error) throw new Error('Löschen fehlgeschlagen')
      },
      onSuccess: () => refresh(qc),
    }),
    restore: useMutation({
      mutationFn: async (id: number) =>
        unwrap(await api.POST('/api/timeline-events/{event_id}/restore', { params: { path: { event_id: id } } })),
      onSuccess: () => refresh(qc),
    }),
  }
}
