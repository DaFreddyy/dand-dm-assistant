import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NPC } from '@/api/entities'
import { LocationNpcsEditor, PresenceList } from './LocationNpcs'

vi.mock('@/components/EnemyPicker', () => ({
  EnemyPicker: ({ onPick }: { onPick: (npc: Partial<NPC>, count: number) => void }) => (
    <button onClick={() => onPick({ id: 2, name: 'Stadtwache', title: 'Wache' }, 2)}>NSC wählen</button>
  ),
}))
vi.mock('@/components/PresentButton', () => ({
  PresentButton: ({ label, body }: { label: string; body: { text?: string | null } }) => <button data-text={body.text ?? ''}>{label}</button>,
}))
vi.mock('@/components/RichText', () => ({
  RichTextField: ({ label, value, onChange }: { label: string; value?: string | null; onChange: (v: string) => void }) => (
    <textarea aria-label={label} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
  ),
  RichTextView: ({ value }: { value?: string | null }) => <div>{value}</div>,
}))

afterEach(cleanup)

const npcs = [
  { id: 1, name: 'Hilde', public_name: 'Die Händlerin', dialogue: 'Allgemein: „Was darf es sein?“' },
  { id: 2, name: 'Stadtwache' },
] as NPC[]
const entry = { npc_id: 1, role: 'Ladenbesitzerin', count: 1, when: 'tagsüber', player_description: 'Hinter der Theke zählt sie Münzen.', dialogue: '„Nur Bares.“' }

describe('NSC an Orten', () => {
  it('Editor: Rolle ändern, NSC hinzufügen (mit Anzahl), entfernen', () => {
    const onChange = vi.fn()
    render(
      <MemoryRouter>
        <LocationNpcsEditor campaignId={1} entries={[entry]} npcs={npcs} onChange={onChange} />
      </MemoryRouter>,
    )
    expect(screen.getByLabelText('Was die Spieler sehen')).toHaveValue('Hinter der Theke zählt sie Münzen.')
    fireEvent.change(screen.getByLabelText('Rolle Hilde'), { target: { value: 'Händlerin' } })
    expect(onChange).toHaveBeenLastCalledWith([{ ...entry, role: 'Händlerin' }])
    fireEvent.click(screen.getByText('NSC wählen'))
    expect(onChange).toHaveBeenLastCalledWith([entry, { npc_id: 2, role: 'Wache', count: 2, when: null, player_description: null, dialogue: null }])
    fireEvent.click(screen.getByRole('button', { name: 'Hilde entfernen' }))
    expect(onChange).toHaveBeenLastCalledWith([])
  })

  it('Sitzungsmodus: Spielerbeschreibung zum Zeigen, Dialoge hier und allgemein', () => {
    render(<PresenceList presence={[{ entry, location: { id: 5, name: 'Laden' } }]} npcs={npcs} showLocation />)
    expect(screen.getByText('Ladenbesitzerin · tagsüber')).toBeInTheDocument()
    expect(screen.getByText('· Laden')).toBeInTheDocument()
    expect(screen.getByText('Den Spielern zeigen')).toHaveAttribute('data-text', 'Hinter der Theke zählt sie Münzen.')
    expect(screen.getByText('„Nur Bares.“')).toBeInTheDocument()
    expect(screen.getByText('Allgemein: „Was darf es sein?“')).toBeInTheDocument()
  })

  it('Tageszeit: wer nicht da ist, steht unter „zu anderen Zeiten“', () => {
    const night = { ...entry, npc_id: 2, role: 'Nachtwache', when: 'nachts', player_description: null, dialogue: null }
    render(
      <PresenceList
        presence={[
          { entry, location: { id: 5, name: 'Laden' } },
          { entry: night, location: { id: 5, name: 'Laden' } },
        ]}
        npcs={npcs}
        time="night"
      />,
    )
    expect(screen.getByText('Hier anzutreffen · Nacht')).toBeInTheDocument()
    expect(screen.getByTestId('presence-2')).toBeInTheDocument()
    expect(screen.getByTestId('presence-elsewhere')).toHaveTextContent('+1 zu anderen Zeiten')
    expect(screen.getByTestId('presence-elsewhere')).toContainElement(screen.getByTestId('presence-1'))
  })

  it('ohne Einträge nichts', () => {
    const { container } = render(<PresenceList presence={[]} npcs={npcs} />)
    expect(container).toBeEmptyDOMElement()
  })
})
