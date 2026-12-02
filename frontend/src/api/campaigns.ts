import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, type Campaign, unwrap } from './client'

export const campaignKeys = {
  all: ['campaigns'] as const,
  one: (id: number) => ['campaigns', id] as const,
}

export function useCampaigns() {
  return useQuery({
    queryKey: campaignKeys.all,
    queryFn: async () => unwrap(await api.GET('/api/campaigns')),
  })
}

export function useCampaign(id: number | null) {
  return useQuery({
    queryKey: campaignKeys.one(id ?? 0),
    enabled: id !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}', { params: { path: { campaign_id: id! } } })),
  })
}

export function useCreateCampaign() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: { name: string; description?: string | null }) =>
      unwrap(await api.POST('/api/campaigns', { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: campaignKeys.all }),
  })
}

export function useUpdateCampaign(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: Partial<Pick<Campaign, 'name' | 'description' | 'ingame_calendar'>>) =>
      unwrap(
        await api.PATCH('/api/campaigns/{campaign_id}', {
          params: { path: { campaign_id: id } },
          body,
        }),
      ),
    onSuccess: (campaign) => {
      qc.setQueryData(campaignKeys.one(id), campaign)
      qc.setQueryData<Campaign[]>(campaignKeys.all, (list) =>
        list?.map((c) => (c.id === id ? campaign : c)),
      )
    },
  })
}

/** Kampagne aus Exportdatei (ZIP mit Bildern oder JSON) als neue Kampagne anlegen. */
export function useImportCampaign() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (file: File): Promise<Campaign> => {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/campaign-import', { method: 'POST', body: form })
      const body = (await res.json().catch(() => ({}))) as { detail?: unknown } & Partial<Campaign>
      if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'Import fehlgeschlagen')
      return body as Campaign
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: campaignKeys.all }),
  })
}

export type ExportFormat = 'zip' | 'json' | 'markdown'

export function exportUrl(campaignId: number, format: ExportFormat) {
  return `/api/campaigns/${campaignId}/export?format=${format}`
}
