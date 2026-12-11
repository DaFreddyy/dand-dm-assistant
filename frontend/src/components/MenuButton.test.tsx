import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MenuButton } from './MenuButton'

afterEach(cleanup)

describe('Menü-Knopf', () => {
  it('klappt auf, schließt nach Klick auf einen Eintrag, bleibt bei data-keep-open offen', () => {
    const rest = vi.fn()
    render(
      <MenuButton label="Mehr">
        <button onClick={rest}>Kurze Rast</button>
        <button data-keep-open>Lange Rast</button>
      </MenuButton>,
    )
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Mehr/ }))
    fireEvent.click(screen.getByText('Lange Rast'))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Kurze Rast'))
    expect(rest).toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('Esc und Klick daneben schließen', () => {
    render(
      <div>
        <span>draußen</span>
        <MenuButton label="Zeigen">
          <button>Schwarzbild</button>
        </MenuButton>
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Zeigen/ }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Zeigen/ }))
    fireEvent.mouseDown(screen.getByText('draußen'))
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
