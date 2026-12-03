import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Layout } from '@/api/mapkit'
import { LayoutLayer } from './LayoutLayer'

afterEach(cleanup)

const layout: Layout = {
  cols: 4,
  rows: 3,
  data: {
    palette: ['grass', 'stone_floor'],
    terrain: [0, 0, 1, 1, 0, 0, 1, 1, -1, -1, 1, 1],
    walls: [
      { id: 'w1', x1: 2, y1: 0, x2: 2, y2: 3, kind: 'wall' },
      { id: 'd1', x1: 0, y1: 2, x2: 1, y2: 2, kind: 'secret_door' },
    ],
    objects: [
      { id: 'o1', type: 'barrel', col: 0, row: 0, w: 1, h: 1, rot: 0 },
      { id: 'o2', type: 'trap', col: 1, row: 1, w: 1, h: 1, rot: 0, hidden: true },
    ],
    labels: [{ id: 'l1', col: 3, row: 0, text: 'Altar', dm_only: true }],
  },
}

function draw(dm: boolean) {
  render(
    <svg>
      <LayoutLayer layout={layout} cell={70} dm={dm} />
    </svg>,
  )
}

describe('LayoutLayer', () => {
  it('fasst den Untergrund zu Rechtecken zusammen', () => {
    draw(true)
    const rects = document.querySelectorAll('[data-terrain]')
    expect(Array.from(rects, (r) => r.getAttribute('data-terrain')).sort()).toEqual(['grass', 'stone_floor'])
  })

  it('zeigt dem DM Verborgenes halbtransparent und Geheimtüren markiert', () => {
    draw(true)
    expect(screen.getByTestId('object-o2').getAttribute('opacity')).toBe('0.6')
    expect(screen.getByTestId('wall-d1').querySelectorAll('line').length).toBeGreaterThan(2)
    expect(screen.getByTestId('label-l1').textContent).toBe('Altar')
  })

  it('ohne DM-Ansicht bleiben verborgene Gegenstände unsichtbar', () => {
    draw(false)
    expect(screen.getByTestId('object-o2').getAttribute('opacity')).toBe('0')
    expect(screen.getByTestId('object-o1').getAttribute('opacity')).toBe('1')
    // Geheimtür ohne Markierung: nur die zwei Wandlinien
    expect(screen.getByTestId('wall-d1').querySelectorAll('line')).toHaveLength(2)
  })
})
