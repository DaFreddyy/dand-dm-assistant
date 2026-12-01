import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render as rtlRender, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useRules } from '@/stores/rules'
import { RuleBrowser } from './RuleBrowser'

const render = (ui: ReactElement) => rtlRender(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>)
const search = (text: string) => fireEvent.change(screen.getByLabelText('Regel suchen'), { target: { value: text } })
const card = () => document.querySelector('article[data-rule-id]')

describe('RuleBrowser', () => {
  beforeEach(() => useRules.setState({ lang: 'de', showOther: false }))
  afterEach(cleanup)

  it('findet „liegend“ und zeigt die Karte mit Kurzfassung', () => {
    render(<RuleBrowser />)
    search('liegend')
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Liegend')
    expect(card()).toHaveAttribute('data-rule-id', 'srd521:condition/prone')
    expect(screen.getByRole('heading', { name: 'Liegend' })).toBeInTheDocument()
  })

  it('wählt mit Pfeiltasten und wechselt mit Strg+L die Sprache', () => {
    render(<RuleBrowser />)
    search('feuerball')
    const input = screen.getByLabelText('Regel suchen')
    expect(card()).toHaveAttribute('data-rule-id', 'srd521:spell/fireball')
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(card()?.getAttribute('data-rule-id')).not.toBe('srd521:spell/fireball')
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    fireEvent.keyDown(input, { key: 'l', ctrlKey: true })
    expect(useRules.getState().lang).toBe('en')
    expect(screen.getByRole('heading', { name: 'Fireball' })).toBeInTheDocument()
  })

  it('Präfix filtert nach Kategorie und zeigt Werte, Badges und Attribute', () => {
    render(<RuleBrowser />)
    search('k: aboleth')
    expect(card()).toHaveAttribute('data-rule-id', 'srd521:monster/aboleth')
    expect(screen.getByText('RK')).toBeInTheDocument()
    expect(screen.getByText('Stä')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Zauber/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /Kreaturen/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('öffnet eine von außen übergebene Regel und folgt Verweisen', () => {
    render(<RuleBrowser initialRuleId="srd521:condition/prone" />)
    expect(card()).toHaveAttribute('data-rule-id', 'srd521:condition/prone')
    const ref = document.querySelector<HTMLButtonElement>('article .mention-rule')
    if (ref) {
      fireEvent.click(ref)
      expect(card()?.getAttribute('data-rule-id')).not.toBe('srd521:condition/prone')
    }
  })

  it('Enter heftet die gewählte Regel an und wieder ab', () => {
    useRules.setState({ pins: [] })
    render(<RuleBrowser />)
    search('liegend')
    const input = screen.getByLabelText('Regel suchen')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useRules.getState().pins).toEqual(['srd521:condition/prone'])
    expect(screen.getByRole('button', { name: /Gelöst/ })).toBeInTheDocument()
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(useRules.getState().pins).toEqual([])
  })

  it('Konzentrations-Badge bei Zaubern', () => {
    render(<RuleBrowser initialRuleId="srd521:spell/bless" />)
    expect(screen.getByText('Konzentration')).toBeInTheDocument()
  })
})
