import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type Location = S['LocationOut']
export type LocationPatch = S['LocationUpdate']
export type LocationSecret = S['LocationSecretIO']
export type LocationType = NonNullable<Location['type']>
export type GameMap = S['MapOut']
export type MapPatch = S['MapUpdate']
export type MapPin = S['MapPinIO']
export type Reveal = S['RevealIO']
export type PresentationState = S['PresentationState']

export const LOCATION_TYPES: Record<LocationType, string> = {
  world: 'Welt',
  region: 'Region',
  city: 'Stadt',
  area: 'Gebiet',
  building: 'Gebäude',
  dungeon: 'Dungeon',
  room: 'Raum',
  other: 'Ort',
}

/** Sinnvoller Typ für einen neuen Unterort. */
export const CHILD_TYPE: Record<LocationType, LocationType> = {
  world: 'region',
  region: 'city',
  city: 'building',
  area: 'building',
  building: 'room',
  dungeon: 'room',
  room: 'room',
  other: 'other',
}

const refreshWorld = (qc: ReturnType<typeof useQueryClient>) =>
  Promise.all(
    ['locations', 'location', 'maps', 'map', 'search', 'backlinks', 'player'].map((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    ),
  )

// ------------------------------------------------------------- Orte

export function useLocations(cid: number | null) {
  return useQuery({
    queryKey: ['locations', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/locations', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useLocation(id: number) {
  return useQuery({
    queryKey: ['location', id],
    queryFn: async () =>
      unwrap(await api.GET('/api/locations/{location_id}', { params: { path: { location_id: id } } })),
  })
}

export function useCreateLocation(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['LocationCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/locations', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => refreshWorld(qc),
  })
}

export function useUpdateLocation(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: LocationPatch) =>
      unwrap(await api.PATCH('/api/locations/{location_id}', { params: { path: { location_id: id } }, body })),
    onSuccess: (loc) => {
      qc.setQueryData(['location', id], loc)
      void qc.invalidateQueries({ queryKey: ['locations'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
      void qc.invalidateQueries({ queryKey: ['backlinks'] })
    },
  })
}

/** Pfad eines Orts von der Wurzel bis zu ihm selbst. */
export function locationPath(all: Location[], id: number | null | undefined): Location[] {
  const byId = new Map(all.map((l) => [l.id, l]))
  const path: Location[] = []
  const seen = new Set<number>()
  let cur = id != null ? byId.get(id) : undefined
  while (cur && !seen.has(cur.id)) {
    path.unshift(cur)
    seen.add(cur.id)
    cur = cur.parent_id != null ? byId.get(cur.parent_id) : undefined
  }
  return path
}

// ------------------------------------------------------------- Karten

export function useMaps(cid: number | null, locationId?: number) {
  return useQuery({
    queryKey: ['maps', cid, locationId ?? null],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/maps', {
          params: { path: { campaign_id: cid! }, query: locationId ? { location_id: locationId } : {} },
        }),
      ),
  })
}

export function useMap(id: number) {
  return useQuery({
    queryKey: ['map', id],
    queryFn: async () => unwrap(await api.GET('/api/maps/{map_id}', { params: { path: { map_id: id } } })),
  })
}

export function useCreateMap(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['MapCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/maps', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => refreshWorld(qc),
  })
}

export function useUpdateMap(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: MapPatch) =>
      unwrap(await api.PATCH('/api/maps/{map_id}', { params: { path: { map_id: id } }, body })),
    onSuccess: (m) => {
      qc.setQueryData(['map', id], m)
      void qc.invalidateQueries({ queryKey: ['maps'] })
      void qc.invalidateQueries({ queryKey: ['player'] })
    },
  })
}

/** Pins und aufgedeckte Bereiche einer Karte – nach jeder Änderung wird die Karte neu geladen. */
export function useMapEditing(mapId: number) {
  const qc = useQueryClient()
  const done = () =>
    Promise.all([qc.invalidateQueries({ queryKey: ['map', mapId] }), qc.invalidateQueries({ queryKey: ['player'] })])

  const addPin = useMutation({
    mutationFn: async (pin: MapPin) =>
      unwrap(await api.POST('/api/maps/{map_id}/pins', { params: { path: { map_id: mapId } }, body: pin })),
    onSuccess: done,
  })
  const savePin = useMutation({
    mutationFn: async (pin: MapPin) =>
      unwrap(await api.PUT('/api/pins/{pin_id}', { params: { path: { pin_id: pin.id! } }, body: pin })),
    onMutate: (pin) => {
      // sofort anzeigen (z. B. beim Verschieben), Server bestätigt danach
      qc.setQueryData<GameMap>(['map', mapId], (m) =>
        m ? { ...m, pins: (m.pins ?? []).map((p) => (p.id === pin.id ? pin : p)) } : m,
      )
    },
    onSuccess: done,
  })
  const deletePin = useMutation({
    mutationFn: async (pinId: number) => {
      await api.DELETE('/api/pins/{pin_id}', { params: { path: { pin_id: pinId } } })
    },
    onSuccess: done,
  })
  const addReveal = useMutation({
    mutationFn: async (r: Reveal) =>
      unwrap(await api.POST('/api/maps/{map_id}/reveals', { params: { path: { map_id: mapId } }, body: r })),
    onSuccess: done,
  })
  const deleteReveal = useMutation({
    mutationFn: async (revealId: number) => {
      await api.DELETE('/api/reveals/{reveal_id}', { params: { path: { reveal_id: revealId } } })
    },
    onSuccess: done,
  })
  const clearReveals = useMutation({
    mutationFn: async () => {
      await api.DELETE('/api/maps/{map_id}/reveals', { params: { path: { map_id: mapId } } })
    },
    onSuccess: done,
  })
  /** Felder aufdecken (Sichtlinien); der Server fasst sie zu Rechtecken zusammen und überspringt Sichtbares */
  const revealCells = useMutation({
    mutationFn: async (body: { cols: number; rows: number; cells: [number, number][] }) =>
      unwrap(await api.POST('/api/maps/{map_id}/reveals/cells', { params: { path: { map_id: mapId } }, body })),
    onSuccess: done,
  })
  return { addPin, savePin, deletePin, addReveal, deleteReveal, clearReveals, revealCells }
}

// ------------------------------------------------------------- Spieleransicht

export function usePlayerState(pollMs = 1000) {
  return useQuery({
    queryKey: ['player', 'state'],
    refetchInterval: pollMs,
    refetchOnWindowFocus: true,
    queryFn: async () => unwrap(await api.GET('/api/player/state')),
  })
}

export type PresentIn = S['PresentIn']
export type PresentationTarget = S['PresentationTarget']

/** DM-Seite: was gerade gesendet ist (IDs), um „An Spieler senden“-Knöpfe hervorzuheben. */
export function usePresentationTarget(pollMs = 3000) {
  return useQuery({
    queryKey: ['presentation'],
    refetchInterval: pollMs,
    queryFn: async () => unwrap(await api.GET('/api/presentation')),
  })
}

export function usePresent() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: PresentIn) => unwrap(await api.POST('/api/presentation', { body })),
    onSuccess: (state) => {
      qc.setQueryData(['player', 'state'], state)
      void qc.invalidateQueries({ queryKey: ['presentation'] })
    },
  })
}

const TARGET_KEYS = ['map_id', 'npc_id', 'pc_id', 'location_id', 'handout_id', 'quest_id', 'campaign_id', 'text'] as const

/** Zeigt die Präsentation gerade genau das, was `body` senden würde? */
export function isPresented(target: PresentationTarget | undefined, body: PresentIn): boolean {
  if (!target || target.mode !== body.mode || body.mode === 'blank') return false
  return TARGET_KEYS.every((k) => (body[k] ?? null) === (target[k] ?? null))
}

/** Zweites Fenster für Beamer/TV – im App-Fenster über pywebview, im Browser als Pop-up. */
export function openPresentationWindow() {
  const desktop = (window as unknown as { pywebview?: { api?: { open_presentation?: () => Promise<boolean> } } })
    .pywebview?.api
  if (desktop?.open_presentation) {
    void desktop.open_presentation()
    return
  }
  window.open('/praesentation', 'dm-praesentation', 'width=1280,height=800')
}
