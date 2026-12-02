import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateInfo, UpdateProgress } from '@/api/system'
import { formatBytes } from '@/lib/updates'
import { useAbout } from '@/stores/about'
import { UpdateDialog } from './UpdateDialog'

const state = vi.hoisted(() => ({
  info: undefined as UpdateInfo | undefined,
  checkCalls: 0,
  installCalls: 0,
  installed: false,
  progress: undefined as UpdateProgress | undefined,
  settings: { check_updates_on_start: false } as { check_updates_on_start: boolean; backup_folder?: string | null; backup_folder_reachable?: boolean | null },
  settingsCalls: [] as unknown[],
  pageOpened: 0,
  backups: 0,
  backupResult: undefined as { file: string; external: string | null; external_error: string | null } | undefined,
}))

vi.mock('@/api/system', () => ({
  useAppVersion: () => ({ data: '0.8.0' }),
  useCheckUpdate: () => ({
    data: state.info,
    mutate: () => state.checkCalls++,
    isPending: false,
    isError: false,
  }),
  useInstallUpdate: () => ({
    mutate: () => state.installCalls++,
    isPending: false,
    isError: false,
    isSuccess: state.installed,
    data: state.installed ? { phase: 'downloading', received: 0 } : undefined,
  }),
  useUpdateProgress: () => ({ data: state.progress }),
  useAppSettings: () => ({ data: state.settings }),
  useSetAppSettings: () => ({ mutate: (b: unknown) => state.settingsCalls.push(b), isPending: false }),
  openReleasePage: async () => {
    state.pageOpened++
  },
  waitForNewVersion: () => new Promise(() => {}),
  useBackupNow: () => ({ mutate: () => state.backups++, isPending: false, data: state.backupResult }),
  folderPicker: () => null,
}))

const base: UpdateInfo = {
  current: '0.8.0',
  latest: null,
  newer: false,
  notes: '',
  published_at: null,
  release_url: 'https://github.com/DaFreddyy/dand-dm-assistant/releases/latest',
  asset_url: null,
  sha256_url: null,
  can_install: false,
  install_hint: null,
  error: null,
}

beforeAll(() => {
  // jsdom kennt showModal/close nicht
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
})

beforeEach(() => {
  Object.assign(state, {
    info: undefined,
    checkCalls: 0,
    installCalls: 0,
    installed: false,
    progress: undefined,
    settings: { check_updates_on_start: false },
    settingsCalls: [],
    pageOpened: 0,
    backups: 0,
    backupResult: undefined,
  })
  useAbout.setState({ open: true })
})
afterEach(cleanup)

describe('UpdateDialog', () => {
  it('zeigt die Version und sucht auf Klick nach Updates', () => {
    render(<UpdateDialog />)
    expect(screen.getByText('Version 0.8.0')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Nach Updates suchen/ }))
    expect(state.checkCalls).toBe(1)
  })

  it('meldet, wenn die Version aktuell ist', () => {
    state.info = { ...base, latest: '0.8.0' }
    render(<UpdateDialog />)
    expect(screen.getByText(/neueste Version \(0\.8\.0\)/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Jetzt aktualisieren/ })).toBeNull()
  })

  it('bietet eine neue Version mit Notizen, Backup-Hinweis und Installation an', () => {
    state.info = { ...base, latest: '0.9.0', newer: true, notes: '- Battlemap', can_install: true }
    render(<UpdateDialog />)
    expect(screen.getByText(/Version 0\.9\.0 ist verfügbar/)).toBeTruthy()
    expect(screen.getByLabelText('Release-Notizen').textContent).toContain('Battlemap')
    expect(screen.getByText(/automatisch ein Backup/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Jetzt aktualisieren/ }))
    expect(state.installCalls).toBe(1)
  })

  it('verweist auf den Browser, wenn nicht per Knopf installiert werden kann', async () => {
    state.info = { ...base, latest: '0.9.0', newer: true, install_hint: 'Der Ordner der App ist nicht beschreibbar.' }
    render(<UpdateDialog />)
    expect(screen.queryByRole('button', { name: /Jetzt aktualisieren/ })).toBeNull()
    expect(screen.getByText(/nicht beschreibbar/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Im Browser herunterladen/ }))
    await vi.waitFor(() => expect(state.pageOpened).toBe(1))
  })

  it('zeigt Offline-Fehler verständlich', () => {
    state.info = { ...base, error: 'Keine Verbindung zu GitHub – bist du offline?' }
    render(<UpdateDialog />)
    expect(screen.getByText(/bist du offline/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Im Browser herunterladen/ })).toBeTruthy()
  })

  it('zeigt den Download-Fortschritt und den Neustart', () => {
    state.info = { ...base, latest: '0.9.0', newer: true, can_install: true }
    state.installed = true
    state.progress = { phase: 'downloading', received: 5 * 1024 * 1024, total: 10 * 1024 * 1024 }
    const { rerender } = render(<UpdateDialog />)
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50')
    expect(screen.getByText(/5,0 MB von 10,0 MB/)).toBeTruthy()
    expect((screen.getByRole('button', { name: /Jetzt aktualisieren/ }) as HTMLButtonElement).disabled).toBe(true)

    state.progress = { phase: 'restarting', received: 1, total: 1 }
    rerender(<UpdateDialog />)
    expect(screen.getByText(/startet neu/)).toBeTruthy()
  })

  it('zeigt Fehler der Installation, z. B. falsche Prüfsumme', () => {
    state.info = { ...base, latest: '0.9.0', newer: true, can_install: true }
    state.installed = true
    state.progress = { phase: 'error', received: 0, message: 'Prüfsumme stimmt nicht – Update abgebrochen.' }
    render(<UpdateDialog />)
    expect(screen.getByText(/Prüfsumme stimmt nicht/)).toBeTruthy()
  })

  it('speichert den Schalter für die Startprüfung (Standard aus)', () => {
    render(<UpdateDialog />)
    const box = screen.getByRole('checkbox', { name: /Beim Start nach Updates suchen/ }) as HTMLInputElement
    expect(box.checked).toBe(false)
    fireEvent.click(box)
    expect(state.settingsCalls).toEqual([{ check_updates_on_start: true }])
  })
})

describe('Backup-Ordner', () => {
  it('speichert den Pfad und sichert auf Knopfdruck', () => {
    render(<UpdateDialog />)
    fireEvent.change(screen.getByLabelText('Backup-Ordner'), { target: { value: 'D:\\Backups' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(state.settingsCalls).toEqual([{ backup_folder: 'D:\\Backups' }])
    fireEvent.click(screen.getByRole('button', { name: /Jetzt sichern/ }))
    expect(state.backups).toBe(1)
  })

  it('warnt bei nicht erreichbarem Ordner und zeigt das Ergebnis', () => {
    state.settings = { check_updates_on_start: false, backup_folder: 'E:\\Stick', backup_folder_reachable: false }
    state.backupResult = { file: 'dm-1-manuell.sqlite', external: null, external_error: 'Backup-Ordner nicht erreichbar: E:\\Stick' }
    render(<UpdateDialog />)
    expect(screen.getByText(/gerade nicht erreichbar/)).toBeTruthy()
    expect(screen.getByText(/Lokal gesichert: dm-1-manuell.sqlite/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ordner entfernen' }))
    expect(state.settingsCalls).toEqual([{ backup_folder: '' }])
  })
})

describe('formatBytes', () => {
  it('formatiert deutsch', () => {
    expect(formatBytes(512)).toBe('1 KB')
    expect(formatBytes(30 * 1024)).toBe('30 KB')
    expect(formatBytes(42.5 * 1024 * 1024)).toBe('42,5 MB')
  })
})
