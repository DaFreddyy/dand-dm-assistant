export interface Tab {
  path: string
  title: string
}

export const MAX_TABS = 12

/** Öffnet einen Tab oder aktualisiert dessen Titel. Älteste Tabs fallen bei Überlauf heraus. */
export function openTab(tabs: Tab[], tab: Tab): Tab[] {
  const idx = tabs.findIndex((t) => t.path === tab.path)
  if (idx >= 0) {
    if (tabs[idx].title === tab.title) return tabs
    return tabs.map((t, i) => (i === idx ? tab : t))
  }
  const next = [...tabs, tab]
  return next.length > MAX_TABS ? next.slice(next.length - MAX_TABS) : next
}

/** Schließt einen Tab und liefert den Pfad, zu dem navigiert werden soll (Nachbar-Tab). */
export function closeTab(
  tabs: Tab[],
  path: string,
  activePath: string,
): { tabs: Tab[]; navigateTo: string | null } {
  const idx = tabs.findIndex((t) => t.path === path)
  if (idx < 0) return { tabs, navigateTo: null }
  const next = tabs.filter((t) => t.path !== path)
  if (path !== activePath) return { tabs: next, navigateTo: null }
  const neighbour = next[idx] ?? next[idx - 1]
  return { tabs: next, navigateTo: neighbour?.path ?? '/' }
}
