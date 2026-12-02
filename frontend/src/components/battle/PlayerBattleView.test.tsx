import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { components } from '@/api/schema'
import { PlayerBattleView } from './PlayerBattleView'

type Battle = components['schemas']['PlayerBattle']
afterEach(cleanup)

const token: components['schemas']['PlayerToken'] = {
  id: 1,
  name: 'Thalia',
  is_pc: true,
  col: 1,
  row: 2,
  size: 'medium',
  current: true,
  defeated: false,
  badly_hurt: false,
  conditions: [],
  has_portrait: true,
}
const battle: Battle = {
  round: 3,
  map: { id: 5, name: 'Höhle', width: 400, height: 200, image_version: 'abc', pins: [], show_grid: true, grid_size_px: 50, grid_offset_x: 0, grid_offset_y: 0 },
  tokens: [
    token,
    { ...token, id: 2, name: 'Unbekannte Gestalt', is_pc: false, col: 4, row: 0, size: 'large', current: false, badly_hurt: true, has_portrait: false },
  ],
  areas: [{ shape: 'sphere', origin_x: 4, origin_y: 2, direction: 0, size_m: 3, width_m: 1.5, color: '#f97316', label: 'Feuerball' }],
}

describe('PlayerBattleView', () => {
  it('zeigt Karte, Figuren und nur grobe Hinweise', () => {
    render(<PlayerBattleView battle={battle} />)
    expect(screen.getByAltText('Höhle').getAttribute('src')).toBe('/api/player/map-image?v=abc')
    expect(screen.getByTestId('player-token-1').querySelector('image')?.getAttribute('href')).toBe('/api/player/token-image/1')
    const stranger = screen.getByTestId('player-token-2')
    expect(stranger.textContent).toContain('schwer verletzt')
    expect(stranger.querySelector('image')).toBeNull()
    expect(screen.getByTestId('player-token-1').textContent).not.toContain('schwer verletzt')
    expect(screen.getByTestId('area').getAttribute('r')).toBe('100') // 3 m = 2 Felder à 50 px
  })

  it('zeigt ohne Karte nur die Runde', () => {
    render(<PlayerBattleView battle={{ round: 2, map: null, tokens: [] }} />)
    expect(screen.getByLabelText('Kampf').textContent).toContain('Runde 2')
  })
})
