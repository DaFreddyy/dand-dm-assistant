import { describe, expect, it } from 'vitest'
import { closeTab, MAX_TABS, openTab, type Tab } from './tabs'

const t = (path: string, title = path): Tab => ({ path, title })

describe('openTab', () => {
  it('hängt neue Tabs an und dedupliziert', () => {
    const tabs = openTab(openTab([], t('/a')), t('/a'))
    expect(tabs).toEqual([t('/a')])
  })

  it('aktualisiert den Titel', () => {
    expect(openTab([t('/npcs/1', 'NPC')], t('/npcs/1', 'Gundren'))[0].title).toBe('Gundren')
  })

  it('begrenzt die Anzahl', () => {
    let tabs: Tab[] = []
    for (let i = 0; i < MAX_TABS + 3; i++) tabs = openTab(tabs, t(`/${i}`))
    expect(tabs).toHaveLength(MAX_TABS)
    expect(tabs[0].path).toBe('/3')
  })
})

describe('closeTab', () => {
  const tabs = [t('/a'), t('/b'), t('/c')]

  it('springt beim Schließen des aktiven Tabs zum rechten Nachbarn', () => {
    expect(closeTab(tabs, '/b', '/b')).toEqual({ tabs: [t('/a'), t('/c')], navigateTo: '/c' })
  })

  it('springt beim letzten Tab nach links', () => {
    expect(closeTab(tabs, '/c', '/c').navigateTo).toBe('/b')
  })

  it('navigiert nicht, wenn ein inaktiver Tab geschlossen wird', () => {
    expect(closeTab(tabs, '/a', '/c').navigateTo).toBeNull()
  })
})
