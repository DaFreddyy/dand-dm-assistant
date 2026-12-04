import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RuleHoverPreview } from './RuleHoverPreview'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('RuleHoverPreview', () => {
  it('Verweis: Kurzfassung und „Klicken öffnet die Regel“', () => {
    vi.useFakeTimers()
    render(
      <>
        <RuleHoverPreview />
        <button data-rule="srd521:spell/fireball">Feuerball</button>
      </>,
    )
    fireEvent.mouseOver(screen.getByText('Feuerball'))
    act(() => vi.advanceTimersByTime(400))
    const tip = screen.getByRole('tooltip')
    expect(tip).toHaveTextContent('Klicken öffnet die Regel')
    expect(screen.queryByTestId('rule-hover-details')).toBeNull()
  })

  it('Aktionsfeld: Werte und ganze Beschreibung, eigener Hinweis', () => {
    vi.useFakeTimers()
    render(
      <>
        <RuleHoverPreview />
        <button data-rule="srd521:spell/fireball" data-rule-full="" data-rule-hint="Klicken wählt die Aktion">
          Feuerball wählen
        </button>
      </>,
    )
    fireEvent.mouseOver(screen.getByText('Feuerball wählen'))
    act(() => vi.advanceTimersByTime(400))
    expect(screen.getByTestId('rule-hover-mechanics')).toHaveTextContent('Reichweite45 Meter')
    expect(screen.getByTestId('rule-hover-details')).toHaveTextContent(/Geschicklichkeitsrettungswurf/)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Klicken wählt die Aktion')
  })
})
