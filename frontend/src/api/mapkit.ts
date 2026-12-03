import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type LayoutIO = S['LayoutIO']
export type LayoutData = S['LayoutData']
export type LayoutWall = S['LayoutWall']
export type LayoutObject = S['LayoutObject']
export type LayoutLabel = S['LayoutLabel']
export type BuiltMapCreate = S['BuiltMapCreate']
/** Layout, wie es Renderer und Editor brauchen (ohne Revision). */
export type Layout = { cols: number; rows: number; data: LayoutData }

/** Fehler beim Speichern, weil ein anderes Fenster inzwischen gespeichert hat. */
export class LayoutConflict extends Error {
  constructor() {
    super('Die Karte wurde inzwischen an anderer Stelle geändert')
  }
}

export function useMapLayout(mapId: number | null | undefined, enabled = true) {
  return useQuery({
    queryKey: ['map-layout', mapId],
    enabled: !!mapId && enabled,
    queryFn: async () => unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: mapId! } } })),
  })
}

export async function saveLayout(mapId: number, body: LayoutIO): Promise<LayoutIO> {
  const res = await api.PUT('/api/maps/{map_id}/layout', { params: { path: { map_id: mapId } }, body })
  if (res.response.status === 409) throw new LayoutConflict()
  return unwrap(res)
}

export function useCreateBuiltMap(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: BuiltMapCreate) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/maps/built', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['maps'] }),
  })
}

export function useDuplicateMap() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (mapId: number) =>
      unwrap(await api.POST('/api/maps/{map_id}/duplicate', { params: { path: { map_id: mapId } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['maps'] }),
  })
}
