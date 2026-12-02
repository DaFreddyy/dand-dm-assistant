import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

export type MusicLibrary = components['schemas']['MusicLibrary']

/** Musikordner: Unterordner = Stimmungen. Wird nur auf Wunsch neu eingelesen („Neu einlesen“). */
export function useMusicLibrary() {
  return useQuery({
    queryKey: ['music'],
    queryFn: async () => unwrap(await api.GET('/api/music')),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

export function useSetMusicFolder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (folder: string | null) => unwrap(await api.PUT('/api/music/settings', { body: { folder } })),
    onSuccess: (lib) => qc.setQueryData(['music'], lib),
  })
}

export async function openMusicFolder() {
  const { error } = await api.POST('/api/music/open-folder')
  if (error) throw new Error('Ordner ließ sich nicht öffnen')
}
