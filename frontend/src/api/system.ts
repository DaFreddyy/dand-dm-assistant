import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap } from './client'
import type { components } from './schema'

export type UpdateInfo = components['schemas']['UpdateInfo']
export type UpdateProgress = components['schemas']['UpdateProgress']
export type AppSettings = components['schemas']['AppSettings']

/** Einziger Netzzugriff der App: nur auf Klick bzw. per Opt-in beim Start. */
export async function fetchUpdateInfo(): Promise<UpdateInfo> {
  return unwrap(await api.GET('/api/system/update'))
}

export function useCheckUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fetchUpdateInfo,
    onSuccess: (info) => qc.setQueryData(['system', 'update'], info),
  })
}

export function useInstallUpdate() {
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/system/update/install')),
  })
}

/** Fortschritt der Installation; fragt nur, solange `active` ist. */
export function useUpdateProgress(active: boolean) {
  return useQuery({
    queryKey: ['system', 'update-progress'],
    queryFn: async () => unwrap(await api.GET('/api/system/update/progress')),
    enabled: active,
    refetchInterval: active ? 500 : false,
    retry: false,
  })
}

export async function openReleasePage() {
  const { error } = await api.POST('/api/system/update/open-page')
  if (error) throw new Error('Browser ließ sich nicht öffnen')
}

export function useAppSettings() {
  return useQuery({
    queryKey: ['system', 'settings'],
    queryFn: async () => unwrap(await api.GET('/api/system/settings')),
    staleTime: Infinity,
  })
}

export function useSetAppSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: components['schemas']['AppSettingsUpdate']) =>
      unwrap(await api.PUT('/api/system/settings', { body })),
    onSuccess: (s) => qc.setQueryData(['system', 'settings'], s),
  })
}

/** Nach dem Update: warten, bis die neue Version antwortet, dann Seite neu laden. */
export async function waitForNewVersion(oldVersion: string, timeoutMs = 120_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 2000))
    try {
      const res = await fetch('/api/health', { cache: 'no-store' })
      if (res.ok) {
        const { version } = (await res.json()) as { version: string }
        if (version !== oldVersion) return true
      }
    } catch {
      // Server ist gerade weg – weiter warten
    }
  }
  return false
}

/** Laufende Version (aus /api/health). */
export function useAppVersion() {
  return useQuery({
    queryKey: ['system', 'health'],
    queryFn: async () => unwrap(await api.GET('/api/health')).version,
    staleTime: Infinity,
  })
}

/** Backup jetzt anlegen (lokal und im eigenen Ordner, falls eingestellt). */
export function useBackupNow() {
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/api/system/backup')),
  })
}

type DesktopApi = { choose_folder?: () => Promise<string | null> }

/** Ordner-Dialog – nur im App-Fenster (pywebview); im Browser null. */
export function folderPicker(): (() => Promise<string | null>) | null {
  const desktop = (window as unknown as { pywebview?: { api?: DesktopApi } }).pywebview?.api
  return desktop?.choose_folder ? () => desktop.choose_folder!() : null
}
