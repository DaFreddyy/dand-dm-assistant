import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { registerAssets } from '@/lib/mapkit/assets'
import { api, unwrap } from './client'
import type { components } from './schema'

export type AssetLibrary = components['schemas']['AssetLibrary']
export type Asset = components['schemas']['AssetOut']

async function load(): Promise<AssetLibrary> {
  const lib = unwrap(await api.GET('/api/assets'))
  registerAssets(lib.assets)
  return lib
}

/** Eigene Grafiken (lokaler Ordner). Neu eingelesen nur auf Wunsch („Neu einlesen“). */
export function useAssets() {
  return useQuery({ queryKey: ['assets'], queryFn: load, staleTime: Infinity, refetchOnWindowFocus: false, retry: false })
}

export function useAssetSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: { folder?: string | null; cell_px?: number | null }) => {
      const lib = unwrap(await api.PUT('/api/assets/settings', { body }))
      registerAssets(lib.assets)
      return lib
    },
    onSuccess: (lib) => qc.setQueryData(['assets'], lib),
  })
}

export async function openAssetFolder() {
  const { error } = await api.POST('/api/assets/open-folder')
  if (error) throw new Error('Ordner ließ sich nicht öffnen')
}
