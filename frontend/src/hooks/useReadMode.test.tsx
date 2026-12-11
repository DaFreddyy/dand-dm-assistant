import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReadBlock, ReadModeButton } from '@/components/ReadView'
import { useReadMode } from './useReadMode'

vi.mock('@/components/RichText', () => ({ RichTextView: ({ value }: { value: string }) => <p>{value}</p> }))

function Page({ empty = false, onLeave }: { empty?: boolean; onLeave?: () => void }) {
  const read = useReadMode(empty, onLeave)
  return (
    <div>
      <ReadModeButton editing={read.editing} onEdit={() => read.edit()} onDone={read.done} />
      {read.editing ? (
        <div>
          <label htmlFor="f-voice">Stimme</label>
          <input id="f-voice" />
        </div>
      ) : (
        <>
          <ReadBlock label="Stimme" value="Rau und schnell" onEdit={read.edit} />
          <ReadBlock label="Leer" value="  " onEdit={read.edit} />
        </>
      )}
    </div>
  )
}

afterEach(cleanup)

describe('Lesen oder Bearbeiten', () => {
  it('öffnet zum Lesen; leere Abschnitte fehlen; E schaltet ins Formular, Esc zurück', () => {
    const onLeave = vi.fn()
    render(<Page onLeave={onLeave} />)
    expect(screen.getByText('Rau und schnell')).toBeInTheDocument()
    expect(screen.queryByTestId('read-Leer')).toBeNull()
    fireEvent.keyDown(window, { key: 'e' })
    const field = screen.getByLabelText('Stimme')
    // im Feld gehört E dem Feld, Esc verlässt erst das Feld
    field.focus()
    fireEvent.keyDown(field, { key: 'e' })
    fireEvent.keyDown(field, { key: 'Escape' })
    expect(screen.getByLabelText('Stimme')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(field)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByText('Rau und schnell')).toBeInTheDocument()
    expect(onLeave).toHaveBeenCalledTimes(1)
  })

  it('leere Einträge öffnen im Formular; Knöpfe Bearbeiten/Fertig', () => {
    render(<Page empty />)
    expect(screen.getByLabelText('Stimme')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('read-done'))
    expect(screen.getByText('Rau und schnell')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('read-edit'))
    expect(screen.getByLabelText('Stimme')).toBeInTheDocument()
  })

  it('Doppelklick auf einen Abschnitt öffnet das Formular', () => {
    render(<Page />)
    fireEvent.doubleClick(screen.getByTestId('read-Stimme'))
    expect(screen.getByLabelText('Stimme')).toBeInTheDocument()
  })
})
