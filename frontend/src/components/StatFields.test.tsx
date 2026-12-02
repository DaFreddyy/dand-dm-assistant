import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StatFields, type StatValues } from './StatFields'

const template = {
  name: 'Bandit',
  ac: 12,
  hp_max: 11,
  speed: '9 m',
  str_score: 11,
  dex_score: 12,
  con_score: 12,
  int_score: 10,
  wis_score: 10,
  cha_score: 10,
  challenge: '1/8',
  key_bonuses: null,
  actions: [{ kind: 'attack' as const, name: 'Krummsäbel' }],
}

function Harness({ onReset, onSet }: { onReset: (k: string) => void; onSet: (k: string, v: unknown) => void }) {
  // NPC mit eigener TP-Zahl, alles andere geerbt
  const [values, setValues] = useState<StatValues>({ ...template, hp_max: 30 })
  return (
    <StatFields
      values={values}
      set={(k, v) => {
        onSet(k, v)
        setValues((d) => ({ ...d, [k]: v }))
      }}
      inheritance={{
        template,
        inherited: new Set(['ac', 'speed', 'str_score', 'dex_score', 'con_score', 'int_score', 'wis_score', 'cha_score', 'challenge', 'actions']),
        onReset,
      }}
    />
  )
}

describe('StatFields', () => {
  afterEach(cleanup)

  it('kennzeichnet geerbte Werte und setzt Abweichungen zurück', () => {
    const onReset = vi.fn()
    const onSet = vi.fn()
    render(<Harness onReset={onReset} onSet={onSet} />)

    expect(screen.getByLabelText('RK')).toHaveValue(12)
    expect(screen.getAllByText('Vorlage').length).toBeGreaterThanOrEqual(10)
    // TP weichen ab → Zurücksetzen möglich
    fireEvent.click(screen.getByRole('button', { name: 'hp_max auf Vorlage zurücksetzen' }))
    expect(onReset).toHaveBeenCalledWith('hp_max')
    // Boni: Vorlage hat keinen Wert → weder „Vorlage“ noch Zurücksetzen
    expect(screen.queryByRole('button', { name: 'key_bonuses auf Vorlage zurücksetzen' })).toBeNull()

    // Ändern eines geerbten Feldes legt eine Abweichung an
    fireEvent.change(screen.getByLabelText('RK'), { target: { value: '15' } })
    expect(onSet).toHaveBeenCalledWith('ac', 15)
  })
})
