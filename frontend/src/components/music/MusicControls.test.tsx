import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MusicLibrary } from '@/api/music'
import { music, useMusic } from '@/lib/music'
import { MusicPanel } from './MusicControls'

const state = vi.hoisted(() => ({ lib: undefined as MusicLibrary | undefined, folders: [] as (string | null)[] }))

vi.mock('@/api/music', () => ({
  useMusicLibrary: () => ({ data: state.lib, refetch: vi.fn(), isFetching: false }),
  useSetMusicFolder: () => ({
    mutate: (folder: string | null, opts?: { onSuccess?: () => void }) => {
      state.folders.push(folder)
      opts?.onSuccess?.()
    },
  }),
  openMusicFolder: vi.fn(async () => undefined),
}))

const lib = (moods: MusicLibrary['moods']): MusicLibrary => ({
  folder: '/daten/musik',
  default_folder: '/daten/musik',
  is_default: true,
  exists: true,
  moods,
})

afterEach(cleanup)
beforeEach(() => {
  state.folders = []
  useMusic.setState({ mood: null, track: null, playing: false, volume: 0.6, fadeSeconds: 3, sceneControl: true, error: null })
})

describe('MusicPanel', () => {
  it('zeigt Stimmungen mit Kürzelnummer, leere Ordner gesperrt', () => {
    state.lib = lib([
      { name: 'Kampf', tracks: [{ path: 'Kampf/a.mp3', title: 'a' }] },
      { name: 'Taverne', tracks: [] },
      { name: 'Dungeon', tracks: [{ path: 'Dungeon/b.ogg', title: 'b' }] },
    ])
    render(<MusicPanel />)
    expect(screen.getByRole('button', { name: /Kampf/ })).toHaveAttribute('title', '1 Titel · Alt+1')
    expect(screen.getByRole('button', { name: /Taverne/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Dungeon/ })).toHaveAttribute('title', '1 Titel · Alt+2')
    expect(screen.getByText('/daten/musik (Standard)')).toBeInTheDocument()
  })

  it('Klick auf eine Stimmung startet sie', () => {
    const kampf = { name: 'Kampf', tracks: [{ path: 'Kampf/a.mp3', title: 'a' }] }
    state.lib = lib([kampf])
    const spy = vi.spyOn(music, 'playMood').mockReturnValue(true)
    render(<MusicPanel />)
    fireEvent.click(screen.getByRole('button', { name: /Kampf/ }))
    expect(spy).toHaveBeenCalledWith(kampf)
    spy.mockRestore()
  })

  it('erklärt, wie Musik hinzukommt, wenn alles leer ist', () => {
    state.lib = lib([{ name: 'Kampf', tracks: [] }])
    render(<MusicPanel />)
    expect(screen.getByText(/Noch keine Musik/)).toBeInTheDocument()
  })

  it('eigenen Ordner wählen und Einstellungen ändern', () => {
    state.lib = lib([])
    render(<MusicPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Ordner ändern…' }))
    fireEvent.change(screen.getByLabelText('Eigener Musikordner'), { target: { value: 'D:\\Musik' } })
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(state.folders).toEqual(['D:\\Musik'])

    fireEvent.click(screen.getByLabelText(/Szenen wechseln die Musik/))
    expect(useMusic.getState().sceneControl).toBe(false)
    fireEvent.change(screen.getByLabelText('Lautstärke'), { target: { value: '0.3' } })
    expect(useMusic.getState().volume).toBe(0.3)
  })
})
