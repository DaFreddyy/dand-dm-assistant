import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { SearchHit } from './memory'
import type { components } from './schema'

type S = components['schemas']
export type Tag = S['TagOut']
export type TagColor = NonNullable<S['TagCreate']['color']>
export type TagTarget = { type: SearchHit['type']; id: number }

/** Farbpalette für Tags – feste Tailwind-Farben, in beiden Themen gut lesbar. */
export const TAG_COLORS: Record<TagColor, { label: string; dot: string; chip: string }> = {
  gray: { label: 'Grau', dot: 'bg-zinc-400', chip: 'border-zinc-400/50 bg-zinc-400/15' },
  red: { label: 'Rot', dot: 'bg-red-500', chip: 'border-red-500/50 bg-red-500/15' },
  orange: { label: 'Orange', dot: 'bg-orange-500', chip: 'border-orange-500/50 bg-orange-500/15' },
  amber: { label: 'Gold', dot: 'bg-amber-400', chip: 'border-amber-400/50 bg-amber-400/15' },
  green: { label: 'Grün', dot: 'bg-green-500', chip: 'border-green-500/50 bg-green-500/15' },
  teal: { label: 'Türkis', dot: 'bg-teal-500', chip: 'border-teal-500/50 bg-teal-500/15' },
  blue: { label: 'Blau', dot: 'bg-blue-500', chip: 'border-blue-500/50 bg-blue-500/15' },
  violet: { label: 'Violett', dot: 'bg-violet-500', chip: 'border-violet-500/50 bg-violet-500/15' },
  pink: { label: 'Rosa', dot: 'bg-pink-500', chip: 'border-pink-500/50 bg-pink-500/15' },
}

export function tagStyle(color: Tag['color']) {
  return TAG_COLORS[color ?? 'gray']
}

const refresh = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: ['tags'] })
  void qc.invalidateQueries({ queryKey: ['entity-tags'] })
  void qc.invalidateQueries({ queryKey: ['tag-entities'] })
  void qc.invalidateQueries({ queryKey: ['search'] })
}

export function useTags(cid: number | null) {
  return useQuery({
    queryKey: ['tags', cid],
    enabled: cid !== null,
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/tags', { params: { path: { campaign_id: cid! } } })),
  })
}

export function useEntityTags(cid: number | null, target: TagTarget | null) {
  return useQuery({
    queryKey: ['entity-tags', cid, target],
    enabled: cid !== null && target !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/entity-tags', {
          params: { path: { campaign_id: cid! }, query: target! },
        }),
      ),
  })
}

export function useTagEntities(cid: number | null, tagId: number | null) {
  return useQuery({
    queryKey: ['tag-entities', cid, tagId],
    enabled: cid !== null && tagId !== null,
    queryFn: async () =>
      unwrap(
        await api.GET('/api/campaigns/{campaign_id}/tags/{tag_id}/entities', {
          params: { path: { campaign_id: cid!, tag_id: tagId! } },
        }),
      ),
  })
}

export function useCreateTag(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: S['TagCreate']) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/tags', { params: { path: { campaign_id: cid } }, body })),
    onSuccess: () => refresh(qc),
  })
}

export function useUpdateTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...body }: S['TagUpdate'] & { id: number }) =>
      unwrap(await api.PATCH('/api/tags/{tag_id}', { params: { path: { tag_id: id } }, body })),
    onSuccess: () => refresh(qc),
  })
}

export function useDeleteTag() {
  const qc = useQueryClient()
  return {
    remove: useMutation({
      mutationFn: async (id: number) => {
        const res = await api.DELETE('/api/tags/{tag_id}', { params: { path: { tag_id: id } } })
        if (res.error) throw new Error('Löschen fehlgeschlagen')
      },
      onSuccess: () => refresh(qc),
    }),
    restore: useMutation({
      mutationFn: async (id: number) =>
        unwrap(await api.POST('/api/tags/{tag_id}/restore', { params: { path: { tag_id: id } } })),
      onSuccess: () => refresh(qc),
    }),
  }
}

export function useSetEntityTags(cid: number, target: TagTarget) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (tagIds: number[]) =>
      unwrap(
        await api.PUT('/api/campaigns/{campaign_id}/entity-tags', {
          params: { path: { campaign_id: cid }, query: target },
          body: { tag_ids: tagIds },
        }),
      ),
    onSuccess: (tags) => {
      qc.setQueryData(['entity-tags', cid, target], tags)
      refresh(qc)
    },
  })
}

/** Passende Vorschläge für die Tag-Eingabe: Präfix zuerst, dann Teiltreffer; schon gesetzte fehlen. */
export function suggestTags(all: Tag[], selected: number[], query: string, limit = 8): Tag[] {
  const q = query.trim().toLowerCase()
  const free = all.filter((t) => !selected.includes(t.id))
  if (!q) return free.slice(0, limit)
  const starts = free.filter((t) => t.name.toLowerCase().startsWith(q))
  const contains = free.filter((t) => !t.name.toLowerCase().startsWith(q) && t.name.toLowerCase().includes(q))
  return [...starts, ...contains].slice(0, limit)
}
