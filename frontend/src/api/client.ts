import createClient from 'openapi-fetch'
import type { components, paths } from './schema'

/** Typsicherer API-Client – Typen werden aus dem OpenAPI-Schema des Backends generiert (`pnpm gen:api`). */
export const api = createClient<paths>({ baseUrl: '' })

export type Campaign = components['schemas']['CampaignOut']
export type Media = components['schemas']['MediaOut']

export function mediaUrl(id: number, variant: 'original' | 'preview' | 'thumb' = 'thumb') {
  return `/api/media/${id}/${variant}`
}

/** Wirft bei Fehlern, damit TanStack Query sie als Fehler behandelt. */
export function unwrap<T>(result: { data?: T; error?: unknown }): T {
  if (result.error !== undefined || result.data === undefined) {
    const detail = (result.error as { detail?: unknown } | undefined)?.detail
    throw new Error(typeof detail === 'string' ? detail : 'Anfrage fehlgeschlagen')
  }
  return result.data
}
