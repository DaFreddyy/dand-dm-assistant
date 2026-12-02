import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type RandomTable = S['RandomTableOut']
export type RandomTablePatch = S['RandomTableUpdate']

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['random-tables'] })
  void qc.invalidateQueries({ queryKey: ['search'] })
  void qc.invalidateQueries({ queryKey: ['backlinks'] })
}

export function useRandomTables(cid: number | null) {
  return useQuery({
    queryKey: ['random-tables', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/random-tables', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useRandomTable(id: number) {
  return useQuery({
    queryKey: ['random-table', id],
    queryFn: async () => unwrap(await api.GET('/api/random-tables/{table_id}', { params: { path: { table_id: id } } })),
  })
}

export function useCreateRandomTable(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['RandomTableCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/random-tables', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: (t) => {
      qc.setQueryData(['random-table', t.id], t)
      refresh(qc)
    },
  })
}

export function useUpdateRandomTable(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: RandomTablePatch) =>
      unwrap(await api.PATCH('/api/random-tables/{table_id}', { params: { path: { table_id: id } }, body })),
    onSuccess: (t) => {
      qc.setQueryData(['random-table', id], t)
      refresh(qc)
    },
  })
}

/** Schnellnotiz an eine Sitzung anhängen („[HH:MM] …“, serverseitig). */
export function useQuickNote() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ sessionId, text }: { sessionId: number; text: string }) =>
      unwrap(await api.POST('/api/sessions/{session_id}/quick-note', { params: { path: { session_id: sessionId } }, body: { text } })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['sessions'] })
      void qc.invalidateQueries({ queryKey: ['session'] })
    },
  })
}
