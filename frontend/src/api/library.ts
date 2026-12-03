import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

export type MonsterLibrary = components['schemas']['MonsterLibraryOut']
export type LibraryMonster = components['schemas']['LibraryMonsterOut']

/**
 * Monster-Bibliothek: JSON-Dateien im lokalen Ordner, für alle Kampagnen. Das Backend liest den
 * Ordner bei jedem Abruf neu ein – „Neu einlesen“ ist darum einfach ein refetch.
 */
export function useMonsterLibrary() {
  return useQuery({
    queryKey: ['monster-library'],
    queryFn: async () => unwrap(await api.GET('/api/library/monsters')),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
}

export function useSetLibraryFolder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (folder: string | null) => unwrap(await api.PUT('/api/library/settings', { body: { folder } })),
    onSuccess: (lib) => qc.setQueryData(['monster-library'], lib),
  })
}

export async function openLibraryFolder() {
  const { error } = await api.POST('/api/library/open-folder')
  if (error) throw new Error('Ordner ließ sich nicht öffnen')
}

/** Monster als Vorlage in die Kampagne kopieren (samt Stat-Block-Details und Bild als Porträt).
 *  Gibt es die Kopie schon, liefert das Backend die vorhandene Vorlage. */
export function useCopyFromLibrary(cid: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.POST('/api/campaigns/{campaign_id}/library/copy', { params: { path: { campaign_id: cid } }, body: { id } })),
    onSuccess: (t) => {
      qc.setQueryData(['stat-template', t.id], t)
      void qc.invalidateQueries({ queryKey: ['stat-templates'] })
      void qc.invalidateQueries({ queryKey: ['search'] })
    },
  })
}
