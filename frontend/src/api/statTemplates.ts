import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'
import type { NPC } from './entities'
import { useApp } from '@/stores/app'

type S = components['schemas']
export type StatTemplate = S['StatTemplateOut']
export type StatTemplatePatch = S['StatTemplateUpdate']
export type StatTemplateCreate = S['StatTemplateCreate']

/** Stat-Felder, die ein NPC von seiner Vorlage erben kann (wie STAT_FIELDS im Backend) */
export const STAT_FIELDS = [
  'ac',
  'hp_max',
  'speed',
  'size',
  'str_score',
  'dex_score',
  'con_score',
  'int_score',
  'wis_score',
  'cha_score',
  'challenge',
  'key_bonuses',
  'damage_resistances',
  'damage_immunities',
  'damage_vulnerabilities',
] as const
export type StatField = (typeof STAT_FIELDS)[number]

/** MIME-Typ für Drag & Drop einer Vorlage (Wert: Vorlagen-ID) */
export const TEMPLATE_DRAG_TYPE = 'application/x-dm-stat-template'

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['stat-templates'] })
  void qc.invalidateQueries({ queryKey: ['npcs'] })
  void qc.invalidateQueries({ queryKey: ['npc'] })
  void qc.invalidateQueries({ queryKey: ['search'] })
  void qc.invalidateQueries({ queryKey: ['backlinks'] })
}

/**
 * Alle Vorlagen – sie sind zentral und gelten in jeder Kampagne. `_cid` bleibt nur, damit die
 * Aufrufer unverändert bleiben; die Liste ist für alle Kampagnen dieselbe.
 */
export function useStatTemplates(_cid?: number | null) {
  return useQuery({
    queryKey: ['stat-templates'],
    queryFn: async () => unwrap(await api.GET('/api/stat-templates')),
  })
}

export function useStatTemplate(id: number | null | undefined) {
  return useQuery({
    queryKey: ['stat-template', id],
    enabled: id != null,
    queryFn: async () =>
      unwrap(await api.GET('/api/stat-templates/{template_id}', { params: { path: { template_id: id! } } })),
  })
}

/** Neue (zentrale) Vorlage anlegen */
export function useCreateStatTemplate(_cid?: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: StatTemplateCreate) => unwrap(await api.POST('/api/stat-templates', { body })),
    onSuccess: (t) => {
      qc.setQueryData(['stat-template', t.id], t)
      refresh(qc)
    },
  })
}

export function useUpdateStatTemplate(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: StatTemplatePatch) =>
      unwrap(await api.PATCH('/api/stat-templates/{template_id}', { params: { path: { template_id: id } }, body })),
    onSuccess: (t) => {
      qc.setQueryData(['stat-template', id], t)
      refresh(qc) // verknüpfte NPCs erben die neuen Werte
    },
  })
}

/** Neuen NPC aus einer Vorlage anlegen (erbt alle Werte) – in der aktiven Kampagne */
export function useNpcFromTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ templateId, ...body }: { templateId: number } & S['NpcFromTemplate']) =>
      unwrap(
        await api.POST('/api/stat-templates/{template_id}/npcs', {
          params: { path: { template_id: templateId } },
          body: { ...body, campaign_id: body.campaign_id ?? useApp.getState().campaignId },
        }),
      ),
    onSuccess: () => refresh(qc),
  })
}

/** Werte eines NPCs als Vorlage speichern (NPC wird damit verknüpft) */
export function useNpcToTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (npcId: number) =>
      unwrap(await api.POST('/api/npcs/{npc_id}/to-template', { params: { path: { npc_id: npcId } } })),
    onSuccess: () => refresh(qc),
  })
}

/** Von der Vorlage lösen: geerbte Werte werden fest in den NPC übernommen */
export function useDetachTemplate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (npcId: number) =>
      unwrap(await api.POST('/api/npcs/{npc_id}/detach-template', { params: { path: { npc_id: npcId } } })),
    onSuccess: (npc) => {
      qc.setQueryData(['npc', npc.id], npc)
      refresh(qc)
    },
  })
}

/** Eigene Stat-Werte eines NPCs (ohne Geerbtes) – für „Rückgängig“ nach dem Anwenden einer Vorlage */
export function ownStats(npc: NPC) {
  const inherited = new Set(npc.inherited ?? [])
  const out: Record<string, unknown> = { template_id: npc.template_id ?? null }
  for (const f of STAT_FIELDS) out[f] = inherited.has(f) ? null : (npc[f] ?? null)
  out.actions = inherited.has('actions') ? null : (npc.actions ?? [])
  return out as S['NPCUpdate']
}

/**
 * Vorlage auf einen NPC anwenden: verknüpfen und eigene Stat-Werte leeren, damit die Werte der
 * Vorlage gelten. Danach lässt sich jedes Feld wieder einzeln anpassen.
 */
export function applyTemplatePatch(templateId: number): S['NPCUpdate'] {
  const out: Record<string, unknown> = { template_id: templateId, actions: null }
  for (const f of STAT_FIELDS) out[f] = null
  return out as S['NPCUpdate']
}

/** Patch an einen NPC senden (unabhängig von der gerade geöffneten Seite) */
export function usePatchNpc() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: number; body: S['NPCUpdate'] }) =>
      unwrap(await api.PATCH('/api/npcs/{npc_id}', { params: { path: { npc_id: id } }, body })),
    onSuccess: (npc) => {
      qc.setQueryData(['npc', npc.id], npc)
      refresh(qc)
    },
  })
}
