import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { type Sheet, newSheet } from '@/lib/character'
import { SheetEditor } from './SheetEditor'

function Harness({ initial, level = 5, cls = 'Kämpfer' }: { initial: Sheet; level?: number; cls?: string }) {
  const [sheet, setSheet] = useState(initial)
  const [hp, setHp] = useState<number | null>(null)
  return (
    <>
      <SheetEditor sheet={sheet} level={level} className={cls} hpMax={hp} onChange={setSheet} onHpMax={setHp} />
      <output data-testid="hp">{hp ?? ''}</output>
    </>
  )
}

const fighter = () => ({ ...newSheet({ character_class: 'Kämpfer', level: 5 }), abilities: { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 } })

describe('SheetEditor', () => {
  afterEach(cleanup)

  it('berechnet Modifikatoren, Rettungswürfe und RK live', () => {
    render(<Harness initial={fighter()} />)
    expect(screen.getByTestId('mod-str')).toHaveTextContent('+3')
    // ungerüstet: 10 + GES 2
    expect(screen.getByTestId('ac')).toHaveTextContent('12')
    fireEvent.change(screen.getByLabelText('Geschicklichkeit (Wert)'), { target: { value: '18' } })
    expect(screen.getByTestId('mod-dex')).toHaveTextContent('+4')
    expect(screen.getByTestId('ac')).toHaveTextContent('14')
    fireEvent.click(screen.getByLabelText(/Schild/))
    expect(screen.getByTestId('ac')).toHaveTextContent('16')
  })

  it('übernimmt eine Waffe aus dem Regelwerk und zeigt Angriff und Schaden', () => {
    render(<Harness initial={fighter()} />)
    const search = screen.getByPlaceholderText('Waffe aus dem Regelwerk …')
    fireEvent.change(search, { target: { value: 'Langschwert' } })
    fireEvent.keyDown(search, { key: 'Enter' })
    const row = screen.getByDisplayValue('Langschwert').closest('[data-testid^="weapon-"]') as HTMLElement
    // STÄ +3, Übung +3 (Stufe 5)
    expect(within(row).getByTestId('to-hit')).toHaveTextContent('+6')
    expect(within(row).getByTestId('damage')).toHaveTextContent(/1W8\s*\+\s*3/)
  })

  it('übernimmt Zauberplätze aus der Klasse und hakt sie ab', () => {
    render(<Harness initial={{ ...newSheet({ character_class: 'Magier', level: 3 }), slots: [] }} level={3} cls="Magier" />)
    fireEvent.click(screen.getByText(/Plätze aus Klasse/))
    const grad2 = screen.getByRole('group', { name: 'Zauberplätze Grad 2' })
    expect(within(grad2).getByText('2/2')).toBeInTheDocument()
    fireEvent.click(within(grad2).getAllByRole('button')[0])
    expect(within(grad2).getByText('1/2')).toBeInTheDocument()
  })

  it('schaltet Fertigkeiten durch und setzt TP auf den Durchschnitt', () => {
    render(<Harness initial={fighter()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Athletik: ungeübt' }))
    expect(screen.getByRole('button', { name: 'Athletik: geübt' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Athletik: geübt' }))
    expect(screen.getByRole('button', { name: 'Athletik: Expertise' })).toBeInTheDocument()
    // Kämpfer W10, KON +2, Stufe 5: 10+2 + 4×(6+2) = 44
    fireEvent.click(screen.getByText(/Ø 44 übernehmen/))
    expect(screen.getByTestId('hp')).toHaveTextContent('44')
  })

  it('markiert Resistenzen', () => {
    render(<Harness initial={fighter()} />)
    const chip = screen.getAllByRole('button', { name: 'Feuer' })[0]
    fireEvent.click(chip)
    expect(chip).toHaveAttribute('aria-pressed', 'true')
  })
})
