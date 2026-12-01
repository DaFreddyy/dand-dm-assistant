import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RichTextView } from '@/components/RichText'
import { useRules } from '@/stores/rules'
import { RuleChip } from './RuleChip'

describe('Regelverweise', () => {
  beforeEach(() => useRules.setState({ lang: 'de', overlayOpen: false, overlayRuleId: null }))
  afterEach(cleanup)

  it('Klick öffnet die Regel in der Schnellsuche', () => {
    render(<RuleChip refId="srd521:condition/prone" label="Liegend" />)
    const chip = screen.getByRole('button', { name: '#Liegend' })
    expect(chip).toHaveAttribute('data-rule', 'srd521:condition/prone')
    fireEvent.click(chip)
    expect(useRules.getState()).toMatchObject({ overlayOpen: true, overlayRuleId: 'srd521:condition/prone' })
  })

  it('löst alte Slugs auf und zeigt unbekannte Verweise als Text', () => {
    render(
      <>
        <RuleChip refId="zustand/vergiftet" label="Vergiftet" />
        <RuleChip refId="srd521:condition/gibtsnicht" label="Weg" />
      </>,
    )
    expect(screen.getByRole('button', { name: '#Vergiftet' })).toHaveAttribute('data-rule', 'srd521:condition/poisoned')
    expect(screen.getByText('#Weg')).toHaveAttribute('title', 'Regel nicht gefunden')
  })

  it('RichTextView zeigt Regel- und Eintragsverweise', () => {
    render(
      <MemoryRouter>
        <RichTextView value="[[npc:3|Gundren]] stößt dich um: [[regel:srd521:condition/prone|Liegend]]" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: '@Gundren' })).toHaveAttribute('href', '/npcs/3')
    expect(screen.getByRole('button', { name: '#Liegend' })).toBeInTheDocument()
  })
})
