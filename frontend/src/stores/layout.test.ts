import { beforeEach, describe, expect, it } from 'vitest'
import { useLayout } from './layout'

describe('Seitenleiste: Gruppen', () => {
  beforeEach(() => useLayout.setState({ collapsed: ['lookup', 'archive'] }))

  it('Vorbereitung, Nachschlagen, Archiv: öffnen schließt die anderen; „Am Tisch“ bleibt unabhängig', () => {
    useLayout.getState().toggleGroup('archive')
    expect(useLayout.getState().collapsed.sort()).toEqual(['lookup', 'prep'])
    useLayout.getState().toggleGroup('table')
    expect(useLayout.getState().collapsed).toContain('table')
    useLayout.getState().toggleGroup('table')
    expect(useLayout.getState().collapsed).not.toContain('table')
  })

  it('Seite einer Gruppe geöffnet → nur diese Gruppe offen', () => {
    useLayout.getState().focusGroup('lookup')
    expect(useLayout.getState().collapsed.sort()).toEqual(['archive', 'prep'])
    useLayout.getState().focusGroup('table') // keine Akkordeon-Gruppe: nichts ändern
    expect(useLayout.getState().collapsed.sort()).toEqual(['archive', 'prep'])
  })
})
