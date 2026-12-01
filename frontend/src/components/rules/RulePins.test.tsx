import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useRules } from '@/stores/rules'
import { RulePins } from './RulePins'

const renderPins = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RulePins sceneId={null} />
    </QueryClientProvider>,
  )

describe('RulePins', () => {
  beforeEach(() => useRules.setState({ lang: 'de', pins: ['srd521:condition/prone', 'srd521:spell/fireball'], overlayOpen: false }))
  afterEach(cleanup)

  it('zeigt angeheftete Regeln mit Kurzfassung, öffnet und löst sie', () => {
    renderPins()
    expect(screen.getByText('Liegend')).toBeInTheDocument()
    expect(screen.getByText('Feuerball')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Feuerball'))
    expect(useRules.getState()).toMatchObject({ overlayOpen: true, overlayRuleId: 'srd521:spell/fireball' })
    fireEvent.click(screen.getByRole('button', { name: 'Liegend lösen' }))
    expect(useRules.getState().pins).toEqual(['srd521:spell/fireball'])
  })

  it('höchstens 8 Pins, älteste fallen heraus', () => {
    useRules.setState({ pins: [] })
    for (let i = 0; i < 10; i++) useRules.getState().togglePin(`x${i}`)
    expect(useRules.getState().pins).toEqual(['x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9'])
  })
})
