/** Startseite als Cockpit (Nutzbarkeit Phase 2): was als Nächstes ansteht – reine Hilfsfunktionen. */

type Adv = { id: number; title: string; status?: string | null; updated_at: string }
type Sc = { id: number; title: string; adventure_id: number; status?: string | null; sort_order?: number | null }

/** Laufendes Abenteuer (zuletzt bearbeitet), sonst das zuletzt bearbeitete geplante */
export function activeAdventure<T extends Adv>(adventures: T[]): T | null {
  const by = (status: string) =>
    adventures.filter((a) => (a.status ?? 'planned') === status).sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
  return by('running') ?? by('planned') ?? null
}

/** Die nächsten geplanten Szenen eines Abenteuers in ihrer Reihenfolge */
export function upcomingScenes<T extends Sc>(scenes: T[], adventureId: number, limit = 3): T[] {
  return scenes
    .filter((s) => s.adventure_id === adventureId && (s.status ?? 'planned') === 'planned')
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id)
    .slice(0, limit)
}

export type RecentItem = { key: string; title: string; kind: string; path: string; updated_at: string }

/** Zuletzt bearbeitete Einträge über alle Arten, neueste zuerst */
export function recentItems(groups: { kind: string; path: (id: number) => string; items: { id: number; name?: string; title?: string; updated_at: string }[] }[], limit = 6): RecentItem[] {
  return groups
    .flatMap((g) =>
      g.items.map((i) => ({ key: `${g.kind}:${i.id}`, title: i.name ?? i.title ?? '?', kind: g.kind, path: g.path(i.id), updated_at: i.updated_at })),
    )
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, limit)
}
