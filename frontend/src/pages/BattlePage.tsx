import { useQueryClient } from '@tanstack/react-query'
import { type FloorRef, type Layout, useFloorLayouts, useMapFloors, useMapLayout } from '@/api/mapkit'
import { FloorBar } from '@/components/mapkit/FloorBar'
import { type LevelExits, levelExits, levelLabel, levelName } from '@/lib/mapkit/floors'
import { useAutoVision } from '@/hooks/useAutoVision'
import { useLayoutSaver } from '@/hooks/useLayoutSaver'
import { ArrowDown, ArrowUp, Hammer, CloudFog, Dices, Eye, Map as MapIcon, Radio, Swords, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { type Combat, type Combatant, useCombat, useCombatActions } from '@/api/combat'
import { useNpc } from '@/api/entities'
import { ActionRolls } from '@/components/StatBlock'
import { damagePatch } from '@/lib/combatRules'
import { useCombatNotices } from '@/stores/combatNotices'
import { useDice } from '@/stores/dice'
import { useMap, useMapEditing, useMaps, useUpdateMap } from '@/api/world'
import { PresentButton } from '@/components/PresentButton'
import { QuickMapDialog } from '@/components/mapkit/QuickMapDialog'
import { BattleMap } from '@/components/battle/BattleMap'
import { InitiativeTracker } from '@/components/InitiativeTracker'
import type { CoverFn } from '@/components/combat/ActionPanel'
import { coverBetween, coverCreatures } from '@/lib/mapkit/rules'
import { lookAcross, playerAcrossIds } from '@/lib/mapkit/levels'
import { Portrait } from '@/components/Portrait'
import { Button, Kbd } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { type Cell, type Size, SIZES, formatMeters, gridOf, parseSpeed, squares } from '@/lib/battle'
import { areaTitle } from '@/lib/areas'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

/** Kampfkarte: Battlemap mit Figuren, daneben der Initiative-Tracker. Alt+K wechselt zum Spieltisch. */
export function BattlePage() {
  const cid = useApp((s) => s.campaignId)
  const navigate = useNavigate()
  const { data: combat, isLoading } = useCombat(cid)
  useHotkey('alt+k', () => navigate('/spieltisch'))

  if (cid === null) return <p className="p-6 text-muted">Bitte zuerst eine Kampagne wählen.</p>
  if (isLoading) return null
  if (!combat)
    return (
      <div className="mx-auto max-w-md space-y-3 p-10 text-center">
        <Swords className="mx-auto size-8 text-muted" />
        <h1 className="text-lg font-semibold">Kein laufender Kampf</h1>
        <p className="text-sm text-muted">
          Am Spieltisch eine Szene wählen und mit <Kbd>Alt K</Kbd> den Kampf beginnen – die Battlemap der Szene wird übernommen.
        </p>
        <Button onClick={() => navigate('/spieltisch')}>
          <Radio className="size-4" /> Zum Spieltisch
        </Button>
      </div>
    )
  return <Battle cid={cid} combat={combat} />
}

function Battle({ cid, combat }: { cid: number; combat: Combat }) {
  const qc = useQueryClient()
  const actions = useCombatActions(cid, combat.id)
  const { data: maps = [] } = useMaps(cid)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [quickMap, setQuickMap] = useState(false)
  const showToast = useToasts((s) => s.show)
  const selected = combat.combatants.find((c) => c.id === selectedId) ?? null
  const setTargets = useDice((s) => s.setTargets)
  // Deckung für das Aktionsfeld (nur gebaute Karten kennen Wände und Hindernisse)
  const hasLayout = !!maps.find((m) => m.id === combat.map_id)?.has_layout
  const { data: floors = [] } = useMapFloors(combat.map_id)
  const currentFloor = floors.find((f) => f.id === combat.map_id) ?? null
  const { data: battleLayout } = useMapLayout(combat.map_id, hasLayout)
  const floorLayouts = useFloorLayouts(hasLayout ? combat.map_id : null)
  usePlayerAcrossSync(combat, currentFloor?.level ?? 0, floorLayouts, (ids) => actions.patch.mutate({ player_across: ids }))
  const coverFor: CoverFn | undefined = battleLayout ? (a, t) => coverOnFloors(a, t, floorLayouts, battleLayout, currentFloor?.level ?? 0, combat.combatants) : undefined

  // „Schaden anwenden“ im Würfelfeld: Teilnehmer dieses Kampfes als Ziele
  useEffect(() => {
    setTargets(
      combat.combatants.filter((c) => c.hp_max != null).map((c) => ({ id: c.id, name: c.name })),
      (id, amount) => {
        const c = combat.combatants.find((x) => x.id === id)
        if (!c) return
        const { patch, concentrationDc } = damagePatch(c, amount)
        actions.update.mutate({ id, body: patch })
        if (concentrationDc !== null) useCombatNotices.getState().add({ combatantId: id, name: c.name, dc: concentrationDc })
      },
    )
    return () => setTargets([], null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combat, setTargets])

  const sortedMaps = [...maps].sort((a, b) => Number(b.kind === 'battlemap') - Number(a.kind === 'battlemap') || a.name.localeCompare(b.name))

  function move(id: number, cell: Cell | null, level?: number) {
    // beim Platzieren auf der gezeigten Karte steht die Figur auf deren Stockwerk
    const pos = { col: cell?.col ?? null, row: cell?.row ?? null, ...(level !== undefined ? { level } : {}) }
    // sofort anzeigen, der Server bestätigt
    qc.setQueryData<Combat | null>(['combat', cid], (old) =>
      old ? { ...old, combatants: old.combatants.map((c) => (c.id === id ? { ...c, ...pos } : c)) } : old,
    )
    actions.update.mutate(
      { id, body: pos },
      { onError: () => void qc.invalidateQueries({ queryKey: ['combat', cid] }) },
    )
  }

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2">
          <h1 className="mr-2 flex items-center gap-2 font-semibold">
            <Swords className="size-4 text-accent" /> Kampfkarte · Runde {combat.round}
          </h1>
          <select
            aria-label="Karte"
            value={combat.map_id ?? ''}
            onChange={(e) => actions.patch.mutate({ map_id: e.target.value ? Number(e.target.value) : null })}
            className="h-8 max-w-64 rounded-md border border-border bg-panel px-2 text-sm"
          >
            <option value="">Keine Karte</option>
            {sortedMaps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.kind === 'battlemap' ? '' : ' (Übersicht)'}
              </option>
            ))}
          </select>
          {combat.map_id && <FloorBar mapId={combat.map_id} onSelect={(f) => actions.patch.mutate({ map_id: f.id })} />}
          <Button size="sm" onClick={() => setQuickMap(true)} title="Karte per Zufall erzeugen und gleich verwenden">
            <Dices className="size-4" /> Schnellkarte
          </Button>
          <QuickMapDialog
            open={quickMap}
            onClose={() => setQuickMap(false)}
            confirmLabel="Für den Kampf übernehmen"
            onCreated={(m) => actions.patch.mutate({ map_id: m.id }, { onSuccess: () => showToast(`Kampf auf „${m.name}“ – Figuren mit „Alle platzieren“ aufstellen`) })}
          />
          <PresentButton
            body={{ mode: 'battle', campaign_id: cid }}
            label="Spielern zeigen"
            shownLabel="Wird gezeigt – ausblenden"
            toastText="Kampfkarte wird den Spielern gezeigt"
            title="Kampfkarte in der Spieleransicht zeigen (F9 / Spielerfenster) – ohne TP und ohne verborgene Figuren"
          />
          <Link to="/spieltisch" className="ml-auto text-sm text-muted hover:text-fg" title="Zurück zum Spieltisch (Alt+K)">
            Spieltisch <Kbd>Alt K</Kbd>
          </Link>
        </header>
        <div className="min-h-0 flex-1">
          {combat.map_id ? (
            <MapArea
              mapId={combat.map_id}
              combat={combat}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onMove={move}
              onShowLevel={(level) => {
                const f = floors.find((x) => x.level === level)
                if (f) actions.patch.mutate({ map_id: f.id })
              }}
            />
          ) : (
            <Hint>
              <MapIcon className="mx-auto size-8" />
              <p>Wähle oben eine Karte. Battlemaps lädst du unter „Karten“ hoch oder baust sie selbst und hinterlegst sie an der Szene.</p>
              <Button className="mt-3" onClick={() => setQuickMap(true)}>
                <Dices className="size-4" /> Schnellkarte erzeugen
              </Button>
            </Hint>
          )}
        </div>
      </div>
      <aside className="w-[26rem] shrink-0 space-y-3 overflow-y-auto border-l border-border p-3">
        {selected && (
          <Inspector
            c={selected}
            floors={floors}
            onClose={() => setSelectedId(null)}
            onMove={move}
            onSize={(size) => actions.update.mutate({ id: selected.id, body: { size } })}
            onPatch={(body) => actions.update.mutate({ id: selected.id, body })}
            exits={
              battleLayout && selected.col !== null && selected.row !== null && (selected.level ?? 0) === (currentFloor?.level ?? 0)
                ? levelExits(battleLayout, selected.col, selected.row, squares(selected.size))
                : null
            }
            onChangeLevel={(level) => {
              // Figur wechselt die Ebene; Karte (und Spieleransicht) folgt ihr
              // nacheinander, damit die Antwort des Kartenwechsels die neue Ebene schon enthält
              const target = floors.find((f) => f.level === level)
              actions.update.mutate(
                { id: selected.id, body: { level } },
                { onSuccess: () => target && target.id !== combat.map_id && actions.patch.mutate({ map_id: target.id }) },
              )
              showToast(`${selected.name}: ${levelName(level)}${target ? ' – Karte zeigt diese Ebene' : ''}`)
            }}
          />
        )}
        <InitiativeTracker combat={combat} selectedId={selectedId} onSelect={setSelectedId} coverFor={coverFor} />
      </aside>
    </div>
  )
}

function MapArea({
  mapId,
  combat,
  selectedId,
  onSelect,
  onMove,
  onShowLevel,
}: {
  mapId: number
  combat: Combat
  selectedId: number | null
  onSelect: (id: number | null) => void
  onMove: (id: number, cell: Cell | null, level?: number) => void
  onShowLevel: (level: number) => void
}) {
  const { data: map, isError } = useMap(mapId)
  const { data: layout } = useMapLayout(mapId, !!map?.has_layout)
  const saveLayout = useLayoutSaver(mapId)
  const actions = useCombatActions(combat.campaign_id, combat.id)
  const editing = useMapEditing(mapId)
  const toast = useToasts((s) => s.show)
  useAutoVision(map, layout, combat)
  const floorLayouts = useFloorLayouts(map?.has_layout ? mapId : null)
  const across = useAcross(combat, map?.level ?? 0, floorLayouts)
  if (isError) return <Hint>Die Karte ließ sich nicht laden.</Hint>
  if (!map) return null
  const grid = gridOf(map)
  if (!grid)
    return (
      <Hint>
        <p>Für „{map.name}“ ist noch kein Raster eingestellt.</p>
        <Link to={`/karten/${map.id}`} className="text-accent hover:underline">
          Raster in der Karte einstellen
        </Link>
      </Hint>
    )
  return (
    <BattleMap
      combat={combat}
      map={map}
      layout={layout}
      onLayoutChange={(next, message) => {
        saveLayout(next)
        if (message) toast(message)
      }}
      grid={grid}
      across={across}
      selectedId={selectedId}
      onSelect={onSelect}
      onMove={(id, cell) => onMove(id, cell, cell ? (map.level ?? 0) : undefined)}
      onShowLevel={onShowLevel}
      tools={
        <>
          <FogToggle mapId={map.id} enabled={map.fog_enabled ?? true} revealed={map.reveals.length > 0} built={!!map.has_layout} vision={!!map.vision_auto} />
        </>
      }
      mapMenu={
        <>
          {map.fog_enabled && map.reveals.length > 0 && <FogReset mapId={map.id} />}
          {map.has_layout && (
            <Link to={`/karten/${map.id}/bauen`} className="inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm hover:bg-panel-2" title="Karte im Kartenbau bearbeiten">
              <Hammer className="size-4" /> Im Kartenbau bearbeiten
            </Link>
          )}
        </>
      }
      onAreaCreate={(body) => actions.addArea.mutate({ ...body, level: map.level ?? 0 })}
      onAreaDelete={(area) =>
        actions.removeArea.mutate(area.id, {
          onSuccess: () => toast(`„${areaTitle(area)}“ entfernt`, { label: 'Rückgängig', run: () => actions.restoreArea.mutate(area.id) }),
        })
      }
      onReveal={(rect) => editing.addReveal.mutate(rect)}
    />
  )
}

/** Nebel des Krieges: an = Spieler sehen nur aufgedeckte Bereiche (Gegner darin) und alle SC. */
function FogToggle({ mapId, enabled, revealed, built, vision }: { mapId: number; enabled: boolean; revealed: boolean; built: boolean; vision: boolean }) {
  const update = useUpdateMap(mapId)
  return (
    <>
      <Button
        size="sm"
        variant={enabled ? 'primary' : 'secondary'}
        aria-pressed={enabled}
        onClick={() => update.mutate({ fog_enabled: !enabled })}
        title={`Nebel des Krieges für die Spieler: nur aufgedeckte Bereiche und Gegner darin sind zu sehen${enabled && !revealed && !vision ? ' – noch nichts aufgedeckt (N)' : ''}`}
      >
        <CloudFog className="size-4" /> Nebel{enabled && !revealed && !vision && <span className="text-xs opacity-80">· nichts aufgedeckt</span>}
      </Button>
      {enabled && built && (
        <Button
          size="sm"
          variant={vision ? 'primary' : 'secondary'}
          aria-pressed={vision}
          onClick={() => update.mutate({ vision_auto: !vision })}
          title="Sicht der SC: deckt automatisch auf, was die platzierten SC sehen (Wände, geschlossene Türen und Hindernisse verdecken). Aufgedecktes bleibt sichtbar."
        >
          <Eye className="size-4" /> Sicht der SC
        </Button>
      )}
    </>
  )
}

/** Alle aufgedeckten Bereiche wieder verdecken (zweiter Klick bestätigt) */
function FogReset({ mapId }: { mapId: number }) {
  const editing = useMapEditing(mapId)
  const [confirm, setConfirm] = useState(false)
  return (
    <Button
      variant={confirm ? 'primary' : 'ghost'}
      data-keep-open={confirm ? undefined : true}
      onClick={() => {
        if (!confirm) {
          setConfirm(true)
          return
        }
        setConfirm(false)
        editing.clearReveals.mutate()
      }}
      onBlur={() => setConfirm(false)}
      title="Alle aufgedeckten Bereiche wieder verdecken"
    >
      <CloudFog className="size-4" /> {confirm ? 'Wirklich alles verdecken?' : 'Alles verdecken'}
    </Button>
  )
}

function Hint({ children }: { children: React.ReactNode }) {
  return <div className="grid h-full place-items-center p-6 text-center text-sm text-muted"><div className="max-w-sm space-y-2">{children}</div></div>
}

/** Getragenes Licht (Regeln 2024): heller Radius in m, dämmrig noch einmal so weit */
const CARRIED_LIGHT = [
  { label: 'Kerze', m: 1.5 },
  { label: 'Fackel', m: 6 },
  { label: 'Licht (Zauber)', m: 6 },
  { label: 'Laterne', m: 9 },
]

function Inspector({
  c,
  onClose,
  onMove,
  onSize,
  onPatch,
  floors = [],
  exits = null,
  onChangeLevel,
}: {
  c: Combatant
  floors?: FloorRef[]
  /** Übergänge an der Position der Figur (nur auf der gezeigten Ebene) */
  exits?: LevelExits | null
  onChangeLevel?: (level: number) => void
  onClose: () => void
  onMove: (id: number, cell: Cell | null) => void
  onSize: (size: Size) => void
  onPatch?: (body: { light_m?: number | null; darkvision_m?: number | null; level?: number }) => void
}) {
  const max = c.hp_max
  const cur = c.hp_current ?? max
  const speed = parseSpeed(c.speed)
  return (
    <section aria-label="Ausgewählte Figur" className="space-y-2 rounded-lg border border-sky-400/50 bg-panel p-3 text-sm">
      <header className="flex items-center gap-2">
        <Portrait mediaId={c.portrait_media_id} name={c.name} className="size-9 rounded-full text-xs" />
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{c.name}</div>
          <div className="text-xs text-muted">{c.kind === 'pc' ? 'Spielercharakter' : c.kind === 'npc' ? 'NPC' : 'Sonstige'}{c.hidden ? ' · verborgen' : ''}</div>
        </div>
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Auswahl aufheben" title="Auswahl aufheben (Esc)">
          <X className="size-4" />
        </Button>
      </header>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded bg-panel-2 p-1.5">
          <dt className="text-[10px] uppercase text-muted">TP</dt>
          <dd className="font-semibold tabular-nums">{max != null ? `${cur}/${max}` : '–'}{c.hp_temp ? ` +${c.hp_temp}` : ''}</dd>
        </div>
        <div className="rounded bg-panel-2 p-1.5">
          <dt className="text-[10px] uppercase text-muted">RK</dt>
          <dd className="font-semibold tabular-nums">{c.ac ?? '–'}</dd>
        </div>
        <div className="rounded bg-panel-2 p-1.5" title={c.speed ?? undefined}>
          <dt className="text-[10px] uppercase text-muted">Bewegung</dt>
          <dd className="font-semibold tabular-nums">{speed !== null ? formatMeters(speed) : '–'}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-muted">
          Größe
          <select
            aria-label="Größe"
            value={c.size}
            onChange={(e) => onSize(e.target.value as Size)}
            className="h-7 rounded-md border border-border bg-panel px-1 text-xs text-fg"
          >
            {SIZES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label} ({s.squares}×{s.squares})
              </option>
            ))}
          </select>
        </label>
        {onChangeLevel && floors.length > 1 && <LevelControl c={c} floors={floors} exits={exits} onChange={onChangeLevel} />}
        {onPatch && (
          <label className="flex items-center gap-1.5 text-xs text-muted" title="Getragenes Licht: heller Radius, dämmrig noch einmal so weit">
            Licht
            <select
              aria-label="Getragenes Licht"
              value={c.light_m ?? ''}
              onChange={(e) => onPatch({ light_m: e.target.value ? Number(e.target.value) : null })}
              className="h-7 rounded-md border border-border bg-panel px-1 text-xs text-fg"
            >
              <option value="">keins</option>
              {CARRIED_LIGHT.map((l) => (
                <option key={l.label} value={l.m}>
                  {l.label} ({formatMeters(l.m)})
                </option>
              ))}
              {c.light_m != null && !CARRIED_LIGHT.some((l) => l.m === c.light_m) && <option value={c.light_m}>{formatMeters(c.light_m)}</option>}
            </select>
          </label>
        )}
        {onPatch && c.kind === 'pc' && (
          <label className="flex items-center gap-1.5 text-xs text-muted" title="Dunkelsicht: automatisch aus der Spezies des Charakters">
            Dunkelsicht
            <select
              aria-label="Dunkelsicht"
              value={c.darkvision_m ?? ''}
              onChange={(e) => onPatch({ darkvision_m: e.target.value === '' ? null : Number(e.target.value) })}
              className="h-7 rounded-md border border-border bg-panel px-1 text-xs text-fg"
            >
              <option value="">aus der Spezies</option>
              {[0, 9, 18, 36].map((m) => (
                <option key={m} value={m}>
                  {m ? formatMeters(m) : 'keine'}
                </option>
              ))}
            </select>
          </label>
        )}
        {c.col !== null && (
          <Button size="sm" variant="ghost" onClick={() => onMove(c.id, null)}>
            Von der Karte nehmen
          </Button>
        )}
      </div>
      {c.npc_id != null && <NpcAttacks npcId={c.npc_id} name={c.name} />}
      <p className="text-[11px] text-muted">
        Ziehen oder Pfeiltasten (Umschalt = 2 Felder) · <Kbd>Strg Z</Kbd> zurück · Schaden/Heilung im Tracker
      </p>
    </section>
  )
}

/** Angriffe des NPCs zum Anklicken (Würfelfeld, Krit bei 20 doppelt). */
function NpcAttacks({ npcId, name }: { npcId: number; name: string }) {
  const { data: npc } = useNpc(npcId)
  const attacks = (npc?.actions ?? []).filter((a) => a.to_hit != null || a.damage)
  if (!attacks.length) return null
  return (
    <ul aria-label="Angriffe" className="space-y-0.5 text-xs">
      {attacks.map((a, i) => (
        <li key={i}>
          <span className="font-semibold italic">{a.name}. </span>
          <ActionRolls who={name} action={a} />
        </li>
      ))}
    </ul>
  )
}

/**
 * Stockwerk der Figur: Wechsel nur über einen Übergang (Treppe, Leiter, Falltür, Geheimtür) auf
 * oder direkt neben der Figur. Nicht platzierte Figuren kommen beim Platzieren auf die gezeigte Ebene.
 */
function LevelControl({ c, floors, exits, onChange }: { c: Combatant; floors: FloorRef[]; exits: LevelExits | null; onChange: (level: number) => void }) {
  const level = c.level ?? 0
  const up = floors.find((f) => f.level === level + 1)
  const down = floors.find((f) => f.level === level - 1)
  const none = 'Kein Übergang – die Figur muss auf oder neben einer Treppe, Leiter, Falltür oder Geheimtür stehen'
  const button = (target: FloorRef | undefined, allowed: boolean, dir: 'up' | 'down') =>
    target && (
      <Button
        size="sm"
        variant="ghost"
        disabled={!allowed}
        onClick={() => onChange(target.level)}
        title={allowed ? `Über ${exits!.via.join('/')} nach ${levelName(target.level)}` : none}
        aria-label={`Nach ${levelName(target.level)}`}
      >
        {dir === 'up' ? <ArrowUp className="size-4" /> : <ArrowDown className="size-4" />} {levelLabel(target.level)}
      </Button>
    )
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted" data-testid="level-control">
      <span>
        Stockwerk <b className="text-fg">{levelLabel(level)}</b>
      </span>
      {c.col === null ? (
        <span>– kommt beim Platzieren auf die gezeigte Ebene</span>
      ) : (
        <>
          {button(up, !!exits?.up, 'up')}
          {button(down, !!exits?.down, 'down')}
          {!exits?.up && !exits?.down && <span title={none}>kein Übergang in der Nähe</span>}
          {(exits?.up || exits?.down) && <span>über {exits.via.join(', ')}</span>}
        </>
      )}
    </div>
  )
}

/**
 * Deckung zwischen zwei Figuren auf gebauten Karten – auch über Stockwerke hinweg (Sicht durch
 * Öffnungen wie eine Galerie, siehe `lib/mapkit/levels.ts`). Ohne Layout der Ebene: kein Hinweis.
 */
function coverOnFloors(a: Combatant, t: Combatant, floors: Map<number, Layout>, shown: Layout, shownLevel: number, all: Combatant[]) {
  if (a.col === null || a.row === null || t.col === null || t.row === null) return null
  const la = a.level ?? 0
  const lt = t.level ?? 0
  const layoutA = floors.get(la) ?? (la === shownLevel ? shown : undefined)
  const layoutT = floors.get(lt) ?? (lt === shownLevel ? shown : undefined)
  if (!layoutA || !layoutT) return null
  const ba = { col: a.col, row: a.row, size: squares(a.size) }
  const bt = { col: t.col, row: t.row, size: squares(t.size) }
  if (la === lt) return coverBetween(layoutA, ba, ba.size, bt, bt.size, coverCreatures(all, a, t)).cover
  return lookAcross(layoutA, la, ba, layoutT, lt, bt).cover
}

/**
 * Figuren auf dem Stockwerk darüber oder darunter, die eine Figur der gezeigten Ebene durch eine
 * Öffnung (Galerie, Luftraum) sieht – auf der Kampfkarte halbtransparent mit „↓ EG“ / „↑ OG 1“.
 */
function useAcross(combat: Combat, level: number, floors: Map<number, Layout>) {
  const here = floors.get(level)
  const key = combat.combatants.map((c) => `${c.id}:${c.col},${c.row},${c.level},${c.size}`).join(';')
  return useMemo(() => {
    if (!here) return []
    const body = (c: Combatant) => ({ col: c.col!, row: c.row!, size: squares(c.size) })
    const placedOn = (l: number) => combat.combatants.filter((c) => c.col !== null && c.row !== null && (c.level ?? 0) === l)
    const viewers = placedOn(level)
    const out: { c: Combatant; label: string }[] = []
    for (const other of [level + 1, level - 1]) {
      const there = floors.get(other)
      if (!there) continue
      for (const c of placedOn(other))
        if (viewers.some((v) => lookAcross(here, level, body(v), there, other, body(c)).cover !== 'total'))
          out.push({ c, label: `${other > level ? '↑' : '↓'} ${levelLabel(other)}` })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, level, floors])
}

/**
 * Spieleransicht über Stockwerke: Die Sicht rechnet nur das Frontend – geänderte Ergebnisse
 * kurz verzögert an den Kampf schreiben (`player_across`), die Spieleransicht zeigt sie dann.
 */
function usePlayerAcrossSync(combat: Combat, level: number, floors: Map<number, Layout>, save: (ids: number[]) => void) {
  const key = combat.combatants.map((c) => `${c.id}:${c.col},${c.row},${c.level},${c.size},${c.kind},${c.hidden}`).join(';')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ids = useMemo(() => playerAcrossIds(combat, level, floors), [key, level, floors])
  const wanted = ids.join(',')
  const stored = [...(combat.player_across ?? [])].sort((a, b) => a - b).join(',')
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    if (wanted === stored || floors.size === 0) return
    const t = setTimeout(() => saveRef.current(wanted ? wanted.split(',').map(Number) : []), 400)
    return () => clearTimeout(t)
  }, [wanted, stored, floors.size])
}
