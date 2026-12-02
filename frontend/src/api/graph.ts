import { useQuery } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

type S = components['schemas']
export type RelationGraph = S['RelationGraph']
export type GraphNode = S['GraphNode']
export type GraphEdge = S['GraphEdge']
export type GraphNodeType = GraphNode['type']
export type GraphEdgeKind = GraphEdge['kind']

export function useRelationGraph(cid: number | null) {
  return useQuery({
    queryKey: ['graph', cid],
    enabled: cid !== null,
    refetchOnMount: 'always', // Beziehungen ändern sich überall in der App
    queryFn: async () =>
      unwrap(await api.GET('/api/campaigns/{campaign_id}/graph', { params: { path: { campaign_id: cid! } } })),
  })
}
