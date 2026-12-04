import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Combat, Combatant } from '@/api/combat'
import { newSheet } from '@/lib/character'
import { useActionDraft } from '@/stores/actionDraft'
import { useToasts } from '@/stores/toast'
import { InitiativeTracker } from './InitiativeTracker'

const update = vi.fn()
const patchPc = vi.fn()
vi.mock('@/api/combat', () => ({
  useCombatActions: () => {
    const m = { mutate: vi.fn(), isPending: false }
    const next = { mutate: (_: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.(), isPending: false }
    return { next, prev: m, roll: m, end: m, add: m, patch: m, remove: m, restore: m, update: { mutate: update, isPending: false } }
  },
}))

const magierin = {
  id: 7,
  name: 'Thalia',
  level: 5,
  ac: 12,
  save_dex: 2,
  sheet: {
    ...newSheet({ character_class: 'Magier', level: 5 }),
    abilities: { str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 10 },
    spells: [
      { id: 'fb', name: 'Feuerball', level: 3, kind: 'save', save_ability: 'dex', damage: '8W6', damage_type: 'fire', half_on_save: true, prepared: true, range: '45 Meter', area: { shape: 'sphere', size_m: 6 }, rule_id: 'srd521:spell/fireball' },
      { id: 'sg', name: 'Segnen', level: 1, kind: 'utility', concentration: true, prepared: true },
      { id: 'mm', name: 'Magisches Geschoss', level: 1, kind: 'utility', damage: '1W4+1', damage_type: 'force', prepared: true, rule_id: 'srd521:spell/magic-missile' },
      { id: 'hp', name: 'Person festhalten', level: 2, kind: 'save', save_ability: 'wis', prepared: true, concentration: true, rule_id: 'srd521:spell/hold-person' },
      { id: 'kb', name: 'Kettenblitz', level: 6, kind: 'save', save_ability: 'dex', damage: '10W8', damage_type: 'lightning', half_on_save: true, prepared: true, range: '45 Meter', rule_id: 'srd521:spell/chain-lightning' },
      { id: 'sr', name: 'Sengender Strahl', level: 2, kind: 'attack', damage: '2W6', damage_type: 'fire', prepared: true, rule_id: 'srd521:spell/scorching-ray' },
    ],
  },
}
const goblin = {
  id: 3,
  name: 'Goblin',
  ac: 15,
  dex_score: 14,
  wis_score: 10,
  actions: [
    { kind: 'attack', name: 'Krummsäbel', to_hit: 4, damage: '5 (1W6+2) Hiebschaden' },
    { kind: 'ability', name: 'Feuerodem (Aufladung 5–6)', save_dc: 12, save_ability: 'GES', description: '14 (4W6) Feuerschaden, bei Erfolg die Hälfte.' },
    {
      kind: 'attack',
      name: 'Giftstachel',
      to_hit: 4,
      damage: '4 (1W4+2) Stichschaden. Konstitutionsrettungswurf: SG 12. Misserfolg: 7 (2W6) Giftschaden. Erfolg: Halber Schaden.',
    },
    {
      kind: 'attack',
      name: 'Giftbiss',
      to_hit: 4,
      damage: '4 (1W4+2) Stichschaden. Ist das Ziel eine Kreatur, erleidet es den folgenden Effekt: Konstitutionsrettungswurf: SG 10. Misserfolg: Das Ziel ist bis zum Ende seines nächsten Zugs gelähmt',
    },
    { kind: 'attack', name: 'Fangnetz', to_hit: 4, damage: 'Wenn das Ziel eine Kreatur von höchstens mittelgroßer Größe ist, hat es den Zustand Festgesetzt.' },
  ],
  damage_resistances: [],
  damage_immunities: [],
  damage_vulnerabilities: [],
}
const hund = {
  ...goblin,
  id: 4,
  name: 'Höllenhund',
  dex_score: 12,
  damage_resistances: ['fire'],
  actions: [
    { kind: 'ability', name: 'Mehrfachangriff', description: 'Der Hund führt einen Bissangriff und einen Krallenangriff aus.' },
    { kind: 'attack', name: 'Biss', to_hit: 5, damage: '7 (1W8+3) Stichschaden plus 7 (2W6) Feuerschaden' },
    { kind: 'attack', name: 'Krallen', to_hit: 5, damage: '6 (1W6+3) Hiebschaden' },
  ],
}
const kultfuehrer = {
  id: 5,
  name: 'Kultführer',
  ac: 13,
  wis_score: 16,
  actions: [
    {
      kind: 'attack',
      name: 'Zauberwirken',
      description: 'Zauberwirker (Zauberrettungswurf-SG 13, +5 auf Treffer mit Zauberangriffen).\nZaubertricks (beliebig oft): Heilige Flamme\n1. Grad (2 Plätze): Wunden heilen\n2. Grad (1 Platz): Person festhalten',
    },
  ],
}
vi.mock('@/api/entities', () => ({
  useNpcs: () => ({ data: [goblin, hund, kultfuehrer] }),
  usePcs: () => ({ data: [magierin] }),
  useUpdateNpc: () => ({ isPending: false, mutate: vi.fn() }),
  usePatchPc: () => ({ isPending: false, mutate: patchPc }),
}))

function c(id: number, over: Partial<Combatant>): Combatant {
  return {
    id, kind: 'npc', pc_id: null, npc_id: null, name: `Figur ${id}`, initiative: 10, initiative_bonus: 0,
    hp_current: 20, hp_max: 20, hp_temp: 0, ac: null, conditions: [], hidden: false, note: null, portrait_media_id: null,
    col: null, row: null, size: 'medium', speed: null, death_successes: 0, death_failures: 0, legendary_max: null,
    legendary_used: 0, reaction_used: false, player_name: `Figur ${id}`, name_visible_to_players: true, ...over,
  }
}

const combatants = [
  c(1, { name: 'Thalia', kind: 'pc', pc_id: 7, ac: 16, hp_current: 30, hp_max: 30 }),
  c(2, { name: 'Goblin', npc_id: 3, ac: 15 }),
  c(3, { name: 'Höllenhund', npc_id: 4, ac: 15, hp_current: 40, hp_max: 40 }),
]

function renderTracker(currentId: number | null = null, list = combatants, coverFor?: Parameters<typeof InitiativeTracker>[0]['coverFor']) {
  const combat = { id: 1, campaign_id: 1, session_id: null, scene_id: null, map_id: null, status: 'active', round: 1, current_id: currentId, shown_to_players: false, combatants: list, areas: [] } as Combat
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <InitiativeTracker combat={combat} coverFor={coverFor} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  update.mockClear()
  patchPc.mockClear()
  useActionDraft.setState({ draft: null })
  useToasts.setState({ toasts: [] })
})
afterEach(cleanup)

describe('Aktion mit Zielauswahl im Tracker', () => {
  it('NPC-Angriff: Ziel in der Liste wählen, W20 eintragen, Treffer ab, Schaden anwenden und rückgängig', () => {
    renderTracker()
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    // Ziel über das Fadenkreuz in der Tracker-Zeile
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    const target = within(panel).getByTestId('target-1')
    expect(within(target).getByTestId('needed')).toHaveTextContent('Treffer ab 12')
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '13' } })
    expect(within(target).getByTestId('status')).toHaveTextContent('Treffer')
    expect(target).toHaveTextContent('13 + 4 = 17 gegen RK 16')
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 1W6 Hieb'), { target: { value: '5' } })
    expect(within(target).getByTestId('total')).toHaveTextContent('−7')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 1, body: { hp_current: 23, hp_temp: 0 } })
    expect(screen.queryByTestId('action-panel')).toBeNull()
    const toast = useToasts.getState().toasts[0]
    expect(toast.message).toBe('Krummsäbel: Thalia −7')
    toast.action!.run()
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { hp_current: 30, hp_temp: 0, death_successes: 0, death_failures: 0 } })
  })

  it('Zauber mit Rettungswurf auf mehrere Ziele: geschafft ab, halber Schaden, Resistenz automatisch und umstellbar', () => {
    renderTracker(1)
    fireEvent.keyDown(window, { key: 'a', code: 'KeyA', altKey: true })
    const panel = screen.getByTestId('action-panel')
    expect(panel).toHaveTextContent('Aktion: Thalia')
    fireEvent.click(within(panel).getByRole('option', { name: /Feuerball/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    // SG 8 + 3 + 4 = 15; Goblin GES +2 → geschafft ab 13, Hund GES +1 → 14
    expect(within(within(panel).getByTestId('target-2')).getByTestId('needed')).toHaveTextContent('geschafft ab 13')
    expect(within(within(panel).getByTestId('target-3')).getByTestId('needed')).toHaveTextContent('geschafft ab 14')
    fireEvent.change(within(panel).getByLabelText('W20 Goblin'), { target: { value: '15' } })
    fireEvent.change(within(panel).getByLabelText('W20 Höllenhund'), { target: { value: '4' } })
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 8W6 Feuer'), { target: { value: '27' } })
    expect(within(within(panel).getByTestId('target-2')).getByTestId('total')).toHaveTextContent('−13')
    // Hund: misslungen, aber resistent gegen Feuer
    expect(within(within(panel).getByTestId('target-3')).getByTestId('total')).toHaveTextContent('−13')
    fireEvent.change(within(panel).getByLabelText('Feuer bei Höllenhund'), { target: { value: 'normal' } })
    expect(within(within(panel).getByTestId('target-3')).getByTestId('total')).toHaveTextContent('−27')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 2, body: { hp_current: 7, hp_temp: 0 } })
    expect(update).toHaveBeenCalledWith({ id: 3, body: { hp_current: 13, hp_temp: 0 } })
  })

  it('Vorteil: zwei W20-Felder, der höhere zählt; Krit verlangt Zusatzwürfel', () => {
    renderTracker()
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    fireEvent.click(within(panel).getByRole('radio', { name: 'Vorteil' }))
    fireEvent.change(within(panel).getByLabelText('W20 Thalia (1)'), { target: { value: '3' } })
    fireEvent.change(within(panel).getByLabelText('W20 Thalia (2)'), { target: { value: '20' } })
    expect(within(panel).getByTestId('status')).toHaveTextContent('Kritisch!')
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 1W6 Hieb'), { target: { value: '4' } })
    fireEvent.change(within(panel).getByLabelText('Krit-Würfelaugen 1W6'), { target: { value: '6' } })
    expect(within(panel).getByTestId('total')).toHaveTextContent('−12')
  })

  it('Kampfkarte: Abstand, Reichweite und Deckung (+2 RK) je Ziel', () => {
    const placed = [
      { ...combatants[0], col: 0, row: 0 },
      { ...combatants[1], col: 1, row: 0 },
      { ...combatants[2], col: 30, row: 0 },
    ]
    renderTracker(1, placed, (_a, t) => (t.id === 2 ? 'half' : 'none'))
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Feuerball/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    const goblinRow = within(panel).getByTestId('target-2')
    // Flächenzauber: Deckung zählt vom Ursprung des Bereichs → nicht automatisch, aber von Hand
    expect(within(goblinRow).getByTestId('needed')).toHaveTextContent('geschafft ab 13')
    expect(within(goblinRow).getByTestId('distance')).toHaveTextContent('1,5 m')
    fireEvent.change(within(panel).getByLabelText('Deckung Goblin'), { target: { value: 'half' } })
    expect(within(goblinRow).getByTestId('needed')).toHaveTextContent('geschafft ab 11')
    // Feuerball 45 m – der Hund steht genau 45 m entfernt (noch in Reichweite)
    expect(within(within(panel).getByTestId('target-3')).getByTestId('distance')).toHaveTextContent('45 m')
    expect(within(within(panel).getByTestId('target-3')).getByTestId('distance')).not.toHaveTextContent('außer Reichweite')
  })

  it('Kampfkarte: Deckung von der Karte erhöht die RK beim Angriff', () => {
    const placed = [
      { ...combatants[0], col: 0, row: 0 },
      { ...combatants[1], col: 3, row: 0 },
    ]
    renderTracker(null, placed, () => 'half')
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    // RK 16 + 2 = 18, Bonus +4 → Treffer ab 14
    expect(within(panel).getByTestId('needed')).toHaveTextContent('Treffer ab 14')
    expect(within(panel).getByLabelText('Deckung Thalia')).toHaveValue('half')
  })

  it('Kampfkarte über Stockwerke: Abstand mit Höhe, Ebene genannt, ohne Blick keine Angriffsmöglichkeit', () => {
    const placed = [
      { ...combatants[0], col: 0, row: 0, level: 0 },
      { ...combatants[1], col: 0, row: 0, level: 1 },
    ]
    renderTracker(null, placed, () => 'total')
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Krummsäbel/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    // direkt darunter: ein Stockwerk = 3 m
    expect(within(panel).getByTestId('distance')).toHaveTextContent('3 m · EG')
    expect(within(panel).getByText('kein Blick (anderes Stockwerk)')).toBeInTheDocument()
  })

  it('Größenbedingung: Zustand nur bis „höchstens Mittelgroß“, große Ziele mit Hinweis', () => {
    const list: Combatant[] = [combatants[0], combatants[1], { ...combatants[2], size: 'large' }]
    renderTracker(null, list)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Fangnetz/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Thalia' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '18' } })
    fireEvent.change(within(panel).getByLabelText('W20 Höllenhund'), { target: { value: '18' } })
    const thalia = within(panel).getByRole('group', { name: 'Zustände für Thalia' })
    expect(within(thalia).getByRole('button', { name: /Festgesetzt/ })).toHaveAttribute('aria-pressed', 'true')
    const hund = within(panel).getByRole('group', { name: 'Zustände für Höllenhund' })
    expect(within(hund).getByRole('button', { name: /Festgesetzt/ })).toHaveAttribute('aria-pressed', 'false')
    expect(within(hund).getByTestId('too-big')).toHaveTextContent('Ziel zu groß – nur höchstens Mittelgroß')
  })

  it('Zauberplatz wählen, hochstufen und verbrauchen', () => {
    const original = magierin.sheet.slots
    magierin.sheet.slots = [...(original ?? []), { max: 1, used: 0 }] // zusätzlich ein Platz 4. Grades
    renderTracker(1)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    expect(within(panel).getByTestId('resources')).toHaveTextContent(/Plätze 1:4\/4\s*2:3\/3\s*3:2\/2\s*4:1\/1/)
    fireEvent.click(within(panel).getByRole('option', { name: /Feuerball/ }))
    expect(within(panel).getByLabelText('Zauberplatz')).toHaveValue('slot:3')
    fireEvent.change(within(panel).getByLabelText('Zauberplatz'), { target: { value: 'slot:4' } })
    expect(within(panel).getByTestId('upcast')).toHaveTextContent('+1 × 1W6 → 9W6')
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.change(within(panel).getByLabelText('W20 Goblin'), { target: { value: '2' } })
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 9W6 Feuer'), { target: { value: '30' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    const sheet = patchPc.mock.calls[0][0]
    expect(sheet.id).toBe(7)
    expect(sheet.body.sheet.slots[3]).toMatchObject({ max: 1, used: 1 })
    expect(sheet.body.sheet.slots[2]).toMatchObject({ max: 2, used: 0 })
    expect(useToasts.getState().toasts[0].message).toBe('Feuerball: Platz Grad 4, Goblin −30')
    magierin.sheet.slots = original
  })

  it('Konzentrationszauber ohne Ziel: Platz und Konzentration', () => {
    renderTracker(1)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Segnen/ }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(patchPc.mock.calls[0][0].body.sheet.slots[0]).toMatchObject({ used: 1 })
    expect(update).toHaveBeenCalledWith({
      id: 1,
      body: {
        conditions: ['srd521:rule/concentration'],
        effects: [expect.objectContaining({ label: 'Konzentration: Segnen', condition: 'srd521:rule/concentration', until: null })],
      },
    })
    const toast = useToasts.getState().toasts[0]
    expect(toast.message).toBe('Segnen: Platz Grad 1, Konzentration')
    toast.action!.run()
    expect(update).toHaveBeenLastCalledWith({ id: 1, body: { conditions: [], effects: [] } })
  })

  it('NPC: Aufladung zählt mit, danach „leer“ und Aufladen per W6', () => {
    const used = [{ ...combatants[0] }, { ...combatants[1], resources_used: { 'Feuerodem (Aufladung 5–6)': 1 } }, combatants[2]]
    renderTracker(null, used)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    expect(within(within(panel).getByRole('option', { name: /Feuerodem/ })).getByTestId('uses')).toHaveTextContent('leer')
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((arr) => {
      ;(arr as Uint32Array)[0] = 4 // W6 → 5
      return arr
    })
    fireEvent.click(within(panel).getByRole('button', { name: /Feuerodem \(Aufladung 5–6\) aufladen/ }))
    vi.restoreAllMocks()
    expect(update).toHaveBeenCalledWith({ id: 2, body: { resources_used: { 'Feuerodem (Aufladung 5–6)': 0 } } })
  })

  it('NPC: Fähigkeit mit Aufladung anwenden erhöht den Verbrauch', () => {
    renderTracker()
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Feuerodem/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '15' } })
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 4W6 Feuer'), { target: { value: '14' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 2, body: { resources_used: { 'Feuerodem (Aufladung 5–6)': 1 } } })
    expect(update).toHaveBeenCalledWith({ id: 1, body: { hp_current: 23, hp_temp: 0 } })
  })

  it('Magisches Geschoss: Wurfpfeile verteilen, Schaden je Pfeil, Resistenz je Treffer, hochstufen', () => {
    const conc = [{ ...combatants[0] }, { ...combatants[1], conditions: ['srd521:rule/concentration'] }, combatants[2]]
    renderTracker(1, conc)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Magisches Geschoss/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    // 3 Pfeile auf 2 Ziele: 2 + 1
    expect(within(panel).getByTestId('allocation')).toHaveTextContent('3 Wurfpfeile verteilen: 3 von 3 vergeben')
    expect(within(within(panel).getByTestId('target-2')).getByTestId('alloc')).toHaveTextContent('2')
    // Platz 2 → ein Pfeil mehr
    fireEvent.change(within(panel).getByLabelText('Zauberplatz'), { target: { value: 'slot:2' } })
    expect(within(panel).getByTestId('upcast')).toHaveTextContent('hochgestuft: 4 Wurfpfeile')
    expect(within(panel).getByTestId('allocation')).toHaveTextContent('4 von 4')
    // alle 4 auf den Goblin: dem Hund einen weg, dem Goblin zwei dazu
    fireEvent.click(within(panel).getByRole('button', { name: 'ein Wurfpfeil weniger auf Höllenhund' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'ein Wurfpfeil weniger auf Höllenhund' }))
    expect(within(panel).getByTestId('allocation')).toHaveTextContent('2 von 4')
    expect(within(panel).getByRole('button', { name: 'Anwenden' })).toBeDisabled()
    fireEvent.click(within(panel).getByRole('button', { name: 'ein Wurfpfeil mehr auf Goblin' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'ein Wurfpfeil mehr auf Goblin' }))
    ;['1', '2', '3', '4'].forEach((v, i) => fireEvent.change(within(panel).getByLabelText(`Schaden Wurfpfeil ${i + 1} Goblin`), { target: { value: v } }))
    // je Pfeil +1: 2+3+4+5 = 14
    expect(within(within(panel).getByTestId('target-2')).getByTestId('total')).toHaveTextContent('−14')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 2, body: { hp_current: 6, hp_temp: 0 } })
    expect(useToasts.getState().toasts[0].message).toBe('Magisches Geschoss: Platz Grad 2, Goblin −14 (2+3+4+5)')
  })

  it('Sengender Strahl: je Strahl ein Angriffswurf, Schaden nur bei Treffer, eigene Konzentrationsproben', async () => {
    const { useCombatNotices } = await import('@/stores/combatNotices')
    useCombatNotices.setState({ notices: [] })
    const conc = [{ ...combatants[0] }, { ...combatants[1], conditions: ['srd521:rule/concentration'] }, combatants[2]]
    renderTracker(1, conc)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Sengender Strahl/ }))
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Ziele wählen' })).getByRole('button', { name: 'Goblin' }))
    // Zauberangriff +7 gegen RK 15 → Treffer ab 8
    expect(within(panel).getByTestId('needed')).toHaveTextContent('Treffer ab 8')
    fireEvent.change(within(panel).getByLabelText('W20 Strahl 1 Goblin'), { target: { value: '12' } })
    fireEvent.change(within(panel).getByLabelText('W20 Strahl 2 Goblin'), { target: { value: '5' } })
    fireEvent.change(within(panel).getByLabelText('W20 Strahl 3 Goblin'), { target: { value: '20' } })
    expect(within(panel).queryByLabelText('Schaden Strahl 2 Goblin')).toBeNull() // daneben
    fireEvent.change(within(panel).getByLabelText('Schaden Strahl 1 Goblin'), { target: { value: '7' } })
    fireEvent.change(within(panel).getByLabelText('Schaden Strahl 3 Goblin'), { target: { value: '6' } })
    expect(within(panel).getByRole('button', { name: 'Anwenden' })).toBeEnabled()
    fireEvent.change(within(panel).getByLabelText('Krit Strahl 3 Goblin'), { target: { value: '5' } })
    expect(within(within(panel).getByTestId('target-2')).getByTestId('total')).toHaveTextContent('−18')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 2, body: { hp_current: 2, hp_temp: 0 } })
    // zwei Treffer → zwei Konzentrationsproben (SG 10 je Treffer)
    expect(useCombatNotices.getState().notices.map((n) => n.dc)).toEqual([10, 10])
  })

  it('Mehrfachangriff: Zeilen je Angriff, eigenes Ziel und eigener Schaden, Summe je Ziel', () => {
    renderTracker()
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Höllenhund' }))
    const panel = screen.getByTestId('action-panel')
    const option = within(panel).getByRole('option', { name: /Mehrfachangriff/ })
    expect(option).toHaveTextContent('Biss + Krallen')
    fireEvent.click(option)
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Goblin als Ziel wählen' }))
    // zweiter Angriff auf den Goblin
    fireEvent.change(within(panel).getByLabelText('Ziel 2'), { target: { value: '2' } })
    expect(within(within(panel).getByTestId('step-0')).getByTestId('needed')).toHaveTextContent('Treffer ab 11') // Thalia RK 16
    expect(within(within(panel).getByTestId('step-1')).getByTestId('needed')).toHaveTextContent('Treffer ab 10') // Goblin RK 15
    fireEvent.change(within(panel).getByLabelText('W20 1'), { target: { value: '14' } })
    fireEvent.change(within(panel).getByLabelText('W20 2'), { target: { value: '3' } })
    expect(within(within(panel).getByTestId('step-1')).getByTestId('status')).toHaveTextContent('Daneben')
    expect(within(panel).queryByLabelText('Schaden 2')).toBeNull()
    fireEvent.change(within(panel).getByLabelText('Schaden 1 Stich'), { target: { value: '5' } })
    expect(within(panel).getByRole('button', { name: 'Anwenden' })).toBeDisabled()
    fireEvent.change(within(panel).getByLabelText('Schaden 1 Feuer'), { target: { value: '6' } })
    // 5+3 Stich + 6 Feuer = 14
    expect(within(within(panel).getByTestId('step-0')).getByTestId('step-total')).toHaveTextContent('−14')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 1, body: { hp_current: 16, hp_temp: 0 } })
    expect(useToasts.getState().toasts[0].message).toBe('Mehrfachangriff: Thalia −14, Goblin 0')
  })

  it('Zustand aus dem Zauber: bei misslungenem Rettungswurf vorausgewählt, abwählbar, bei Erfolg aus', () => {
    renderTracker(1)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Person festhalten/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    fireEvent.change(within(panel).getByLabelText('W20 Goblin'), { target: { value: '3' } })
    fireEvent.change(within(panel).getByLabelText('W20 Höllenhund'), { target: { value: '19' } })
    const gob = within(panel).getByRole('group', { name: 'Zustände für Goblin' })
    expect(within(gob).getByRole('button', { name: '+Gelähmt' })).toHaveAttribute('aria-pressed', 'true')
    const hund = within(panel).getByRole('group', { name: 'Zustände für Höllenhund' })
    expect(within(hund).getByRole('button', { name: 'Gelähmt' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    // Gelähmt mit Dauer: 1 Minute (Wirkungsdauer), RW WEI am Zugende, endet mit Thalias Konzentration
    expect(update).toHaveBeenCalledWith({
      id: 2,
      body: {
        conditions: ['srd521:condition/paralyzed'],
        effects: [
          expect.objectContaining({
            label: 'Person festhalten',
            condition: 'srd521:condition/paralyzed',
            source_id: 1,
            until: { who: 1, at: 'start', round: 11 },
            save: { ability: 'wis', dc: 15 },
            concentration_of: 1,
          }),
        ],
      },
    })
    expect(update.mock.calls.some(([c]) => c.id === 3 && (c.body.conditions ?? []).includes('srd521:condition/paralyzed'))).toBe(false)
    // Thalia konzentriert sich (Effekt läuft mit der Wirkungsdauer ab)
    expect(update).toHaveBeenCalledWith({
      id: 1,
      body: { conditions: ['srd521:rule/concentration'], effects: [expect.objectContaining({ until: { who: 1, at: 'start', round: 11 } })] },
    })
    const toast = useToasts.getState().toasts[0]
    expect(toast.message).toContain('Goblin: Gelähmt (bis Beginn Zug Thalia (R11))')
    toast.action!.run()
    expect(update).toHaveBeenCalledWith({ id: 2, body: { conditions: [], effects: [] } })
  })

  it('Zustand abwählen und Immunität beachten', () => {
    const immune = { ...combatants[1] }
    ;(goblin as { key_bonuses?: string }).key_bonuses = 'Zustandsimmunitäten Gelähmt'
    renderTracker(1, [combatants[0], immune, combatants[2]])
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Person festhalten/ }))
    const targets = within(panel).getByRole('group', { name: 'Ziele wählen' })
    fireEvent.click(within(targets).getByRole('button', { name: 'Goblin' }))
    fireEvent.click(within(targets).getByRole('button', { name: 'Höllenhund' }))
    fireEvent.change(within(panel).getByLabelText('W20 Goblin'), { target: { value: '2' } })
    fireEvent.change(within(panel).getByLabelText('W20 Höllenhund'), { target: { value: '2' } })
    expect(within(within(panel).getByRole('group', { name: 'Zustände für Goblin' })).getByRole('button', { name: 'Gelähmt (immun)' })).toHaveAttribute('aria-pressed', 'false')
    const hund = within(panel).getByRole('group', { name: 'Zustände für Höllenhund' })
    fireEvent.click(within(hund).getByRole('button', { name: '+Gelähmt' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update.mock.calls.some(([c]) => (c.body.conditions ?? []).includes('srd521:condition/paralyzed'))).toBe(false)
    delete (goblin as { key_bonuses?: string }).key_bonuses
  })

  it('NPC mit Zauberplätzen: Platz wählen und im Teilnehmer verbrauchen', () => {
    const list = [...combatants, c(4, { name: 'Kultführer', npc_id: 5, resources_used: { 'Platz 1': 1 } })]
    renderTracker(null, list)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Kultführer' }))
    const panel = screen.getByTestId('action-panel')
    expect(within(panel).getByTestId('resources')).toHaveTextContent(/Plätze 1:1\/2\s*2:1\/1/)
    fireEvent.click(within(panel).getByRole('option', { name: /Wunden heilen/ }))
    expect(within(panel).getByLabelText('Zauberplatz')).toHaveValue('slot:1')
    fireEvent.click(within(within(panel).getByRole('group', { name: 'Ziele wählen' })).getByRole('button', { name: 'Goblin' }))
    fireEvent.change(within(panel).getByLabelText(/Würfelaugen 2W8/), { target: { value: '9' } })
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    expect(update).toHaveBeenCalledWith({ id: 4, body: { resources_used: { 'Platz 1': 2 } } })
    // Heilige Flamme: Zaubertrick ohne Platz, SG aus dem Stat-Block
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Kultführer' }))
    fireEvent.click(within(screen.getByTestId('action-panel')).getByRole('option', { name: /Heilige Flamme/ }))
    expect(within(screen.getByTestId('action-panel')).queryByLabelText('Zauberplatz')).toBeNull()
    expect(screen.getByTestId('action-panel')).toHaveTextContent('SG 13')
  })

  it('Effekt mit Dauer: ⏳ am Zustand, Rettungswurf am Zugende, „geschafft“ beendet ihn', async () => {
    const { useCombatNotices } = await import('@/stores/combatNotices')
    useCombatNotices.setState({ notices: [], saves: [] })
    const para = 'srd521:condition/paralyzed'
    const held = {
      ...combatants[1],
      conditions: [para],
      effects: [{ id: 'e1', label: 'Person festhalten', condition: para, source_id: 1, until: { who: 1, at: 'start' as const, round: 11 }, save: { ability: 'wis' as const, dc: 15 }, concentration_of: 1 }],
    }
    renderTracker(2, [combatants[0], held, combatants[2]])
    expect(screen.getByTestId(`effect-2-${para}`)).toHaveTextContent('R11')
    expect(screen.getByTestId(`effect-2-${para}`).getAttribute('title')).toBe('Person festhalten · bis Beginn Zug Thalia (R11) · RW WEI SG 15 am Zugende · Konzentration Thalia')
    fireEvent.click(screen.getByRole('button', { name: /Nächster Zug/ }))
    const notice = screen.getByTestId('save-notice')
    // Goblin WEI 10 → +0: geschafft ab 15
    expect(notice).toHaveTextContent('Goblin: WEI-Rettungswurf SG 15 gegen')
    expect(notice).toHaveTextContent('geschafft ab 15')
    fireEvent.click(within(notice).getByRole('button', { name: 'geschafft' }))
    expect(update).toHaveBeenCalledWith({ id: 2, body: { effects: [], conditions: [] } })
    expect(screen.queryByTestId('save-notice')).toBeNull()
  })

  it('Rettungswurf im Treffer: erst bei Treffer abgefragt, Misserfolg setzt den Zustand mit Dauer', () => {
    renderTracker(2)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Giftbiss/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    // verfehlt: kein Folge-Rettungswurf
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '2' } })
    expect(within(panel).queryByLabelText('Folge-Rettungswurf Thalia')).toBeNull()
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '15' } })
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 1W4 Stich'), { target: { value: '2' } })
    expect(within(panel).getByText(/KON SG 10/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Anwenden' })).toBeDisabled()
    // geschafft: nichts vorausgewählt
    fireEvent.change(within(panel).getByLabelText('Folge-Rettungswurf Thalia'), { target: { value: '18' } })
    expect(within(panel).getByText(/geschafft/)).toBeInTheDocument()
    expect(within(panel).queryByRole('group', { name: 'Zustände für Thalia' })).toBeNull()
    // misslungen: Gelähmt vorausgewählt, Effekt bis Ende von Thalias nächstem Zug
    fireEvent.change(within(panel).getByLabelText('Folge-Rettungswurf Thalia'), { target: { value: '3' } })
    const chips = within(panel).getByRole('group', { name: 'Zustände für Thalia' })
    expect(within(chips).getByRole('button', { name: '+Gelähmt' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    const call = update.mock.calls.find(([a]) => a.body.conditions)
    expect(call![0].body.conditions).toEqual(['srd521:condition/paralyzed'])
    expect(call![0].body.effects[0]).toMatchObject({ condition: 'srd521:condition/paralyzed', label: 'Giftbiss', until: { who: 1, at: 'end', round: 2 } })
  })

  it('Kettenblitz: erstes Ziel gewählt → Sprünge auf Gegner im Umkreis von 9 m', async () => {
    const list = [
      c(1, { name: 'Thalia', kind: 'pc', pc_id: 7, ac: 16, hp_current: 30, hp_max: 30, col: 0, row: 0 }),
      c(2, { name: 'Goblin', npc_id: 3, ac: 15, col: 10, row: 0 }),
      c(3, { name: 'Höllenhund', npc_id: 4, ac: 15, col: 13, row: 0 }),
      c(4, { name: 'Ork', col: 30, row: 0 }),
      c(5, { name: 'Brom', kind: 'pc', col: 11, row: 0 }),
    ]
    renderTracker(1, list)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Thalia' }))
    const panel = screen.getByTestId('action-panel')
    // Hover zeigt die Zauberbeschreibung (RuleHoverPreview über data-rule)
    expect(within(panel).getByRole('option', { name: /Kettenblitz/ })).toHaveAttribute('data-rule', 'srd521:spell/chain-lightning')
    expect(within(panel).getByRole('option', { name: /Kettenblitz/ })).toHaveAttribute('data-rule-full')
    fireEvent.click(within(panel).getByRole('option', { name: /Kettenblitz/ }))
    expect(within(panel).getByTestId('chain-hint')).toHaveTextContent('auf bis zu 3 weitere Ziele im Umkreis von 9 m')
    fireEvent.click(screen.getByRole('button', { name: 'Goblin als Ziel wählen' }))
    // Höllenhund (Gegner, 4,5 m) zuerst, dann Brom (eigene Seite, im Umkreis); Ork zu weit
    await waitFor(() => expect(useActionDraft.getState().draft?.targetIds).toEqual([2, 3, 5]))
    expect(within(panel).getByTestId('chain-hint')).toHaveTextContent('(2 gewählt)')
    expect(within(within(panel).getByTestId('target-3')).getByTestId('jump')).toHaveTextContent('Sprung von Goblin: 4,5 m')
    // abgewählter Sprung kommt nicht wieder
    fireEvent.click(screen.getByRole('button', { name: /^Brom als Ziel/ }))
    await new Promise((r) => setTimeout(r, 20))
    expect(useActionDraft.getState().draft?.targetIds).toEqual([2, 3])
  })

  it('Schaden aus dem Folge-Rettungswurf: halb bei Erfolg, mit dem Treffer zusammen abgezogen', () => {
    renderTracker(2)
    fireEvent.click(screen.getByRole('button', { name: 'Aktion von Goblin' }))
    const panel = screen.getByTestId('action-panel')
    fireEvent.click(within(panel).getByRole('option', { name: /Giftstachel/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thalia als Ziel wählen' }))
    fireEvent.change(within(panel).getByLabelText('W20 Thalia'), { target: { value: '15' } })
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 1W4 Stich'), { target: { value: '2' } })
    fireEvent.change(within(panel).getByLabelText('Folge-Rettungswurf Thalia'), { target: { value: '19' } })
    // geschafft: halber Schaden – Würfel trotzdem nötig
    expect(within(panel).getByRole('button', { name: 'Anwenden' })).toBeDisabled()
    fireEvent.change(within(panel).getByLabelText('Würfelaugen 2W6 Gift Folge bei Thalia'), { target: { value: '9' } })
    expect(within(panel).getByTestId('rider-total')).toHaveTextContent('−4 (halb)')
    fireEvent.click(within(panel).getByRole('button', { name: 'Anwenden' }))
    // 4 (Treffer) + 4 (halb Gift) = 8
    expect(update).toHaveBeenCalledWith({ id: 1, body: { hp_current: 22, hp_temp: 0 } })
  })
})
