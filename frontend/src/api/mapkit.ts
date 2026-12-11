import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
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

/** Layout (Wände, Türen, Gegenstände) über eine Bildkarte legen – danach liegt ihr Raster fest */
export function useCreateOverlay() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (mapId: number) => unwrap(await api.POST('/api/maps/{map_id}/layout', { params: { path: { map_id: mapId } } })),
    onSuccess: (_, mapId) =>
      Promise.all([qc.invalidateQueries({ queryKey: ['maps'] }), qc.invalidateQueries({ queryKey: ['map', mapId] }), qc.invalidateQueries({ queryKey: ['map-layout', mapId] })]),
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

// ------------------------------------------------------------- Bausteine

export type Stamp = S['StampOut']

export function useMapStamps(cid: number | null) {
  return useQuery({
    queryKey: ['map-stamps', cid],
    queryFn: async () => unwrap(await api.GET('/api/map-stamps', { params: { query: cid ? { campaign_id: cid } : {} } })),
  })
}

export function useCreateStamp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['StampIn']) => unwrap(await api.POST('/api/map-stamps', { body })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['map-stamps'] }),
  })
}

export function useDeleteStamp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await api.DELETE('/api/map-stamps/{stamp_id}', { params: { path: { stamp_id: id } } })
      if (res.error) throw new Error('Löschen fehlgeschlagen')
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['map-stamps'] }),
  })
}

export function useRestoreStamp() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => unwrap(await api.POST('/api/map-stamps/{stamp_id}/restore', { params: { path: { stamp_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['map-stamps'] }),
  })
}

export type FloorRef = S['FloorRef']

/** Stockwerke des Gebäudes, zu dem die Karte gehört (oben zuerst). */
export function useMapFloors(mapId: number | null | undefined) {
  return useQuery({
    queryKey: ['map-floors', mapId],
    enabled: !!mapId,
    queryFn: async () => unwrap(await api.GET('/api/maps/{map_id}/floors', { params: { path: { map_id: mapId! } } })),
  })
}

/** Layouts aller Stockwerke des Gebäudes nach Ebene (für Sicht und Fernkampf zwischen Ebenen). */
export function useFloorLayouts(mapId: number | null | undefined): Map<number, Layout> {
  const { data: floors = [] } = useMapFloors(mapId)
  const results = useQueries({
    queries: floors.map((f) => ({
      queryKey: ['map-layout', f.id],
      retry: false,
      queryFn: async () => unwrap(await api.GET('/api/maps/{map_id}/layout', { params: { path: { map_id: f.id } } })),
    })),
  })
  // gleiche Map, solange sich weder Stockwerke noch Layouts ändern (für useMemo der Aufrufer)
  const key = floors.map((f, i) => `${f.id}@${f.level}:${results[i]?.dataUpdatedAt ?? 0}`).join(';')
  return useMemo(() => {
    const out = new Map<number, Layout>()
    floors.forEach((f, i) => {
      const l = results[i]?.data
      if (l) out.set(f.level, l)
    })
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}

/** Neues Stockwerk über dem obersten bzw. unter dem untersten. */
export function useCreateFloor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ mapId, ...body }: S['FloorCreate'] & { mapId: number }) =>
      unwrap(await api.POST('/api/maps/{map_id}/floors', { params: { path: { map_id: mapId } }, body })),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['maps'] })
      qc.invalidateQueries({ queryKey: ['map-floors'] })
    },
  })
}
