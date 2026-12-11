import { ArrowRight, CheckCircle2, Clock, EyeOff, Heart, Minus, MonitorUp, Moon, MoreHorizontal, Music, NotebookPen, Plus, Shield, Eye, Sunrise, Swords } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MenuButton } from '@/components/MenuButton'
import { useThreads } from '@/api/memory'
import {
  QUEST_STATUS,
  type QuestStatus,
  SCENE_TYPE,
  type Scene,
  useAddQuestUpdate,
  useCampaignScenes,
  useCloseSession,
  useQuests,
  useScene,
  useUpdateQuest,
  useScenes,
  useUpdateScene,
} from '@/api/adventures'
import { type NPC, type PC, useNpcs, usePcs, useUpdatePc } from '@/api/entities'
import { type GameSession, useCreateSession, useSessions, useUpdateSession } from '@/api/memory'
import { openPresentationWindow, useLocations, usePresent } from '@/api/world'
import { useCombat, useCombatActions } from '@/api/combat'
import { useMusicLibrary } from '@/api/music'
import { useLongRest, useShortRest } from '@/api/adventures'
import { EncounterPanel } from '@/components/EncounterPanel'
import { InitiativeTracker } from '@/components/InitiativeTracker'
import { MusicQuickBar } from '@/components/music/MusicControls'
import { Portrait } from '@/components/Portrait'
import { PresentButton } from '@/components/PresentButton'
import { RulePins } from '@/components/rules/RulePins'
import { RichTextEditor, RichTextView } from '@/components/RichText'
import { StatBlock } from '@/components/StatBlock'
import { ThreadList } from '@/components/ThreadList'
import { Timeline } from '@/components/Timeline'
import { Button, Input, Kbd, Label, Modal } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { useSceneMusic } from '@/hooks/useSceneMusic'
import { useTab } from '@/hooks/useTab'
import { type SceneMember, applyHp, formatBonus, groupMembers, hpConditionLabel, membersSummary, scaledHp } from '@/lib/dnd'
import { useRuleTitle } from '@/hooks/useConditionOptions'
import { PresenceList } from '@/components/LocationNpcs'
import { CurrentLocation } from '@/components/CurrentLocation'
import { useSessionPlace } from '@/stores/sessionPlace'
import { presenceAround, type TimeOfDay, withVisitors } from '@/lib/locationNpcs'
import { music, useMusic } from '@/lib/music'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'
import { useCapture } from '@/stores/capture'
import { useToasts } from '@/stores/toast'

/** Sitzungsmodus: alles, was am Spieltisch gebraucht wird, auf einer Seite. */
export function SessionModePage() {
  useTab('Spieltisch')
  const cid = useApp((s) => s.campaignId)!
  const { data: sessions = [], isPending } = useSessions(cid)
  const { data: pcs = [] } = usePcs(cid)
  const create = useCreateSession(cid)
  const [sessionId, setSessionId] = useState<number | null>(null)
  const session = sessions.find((s) => s.id === sessionId) ?? sessions[0]

  if (isPending) return null
  if (!session)
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div className="space-y-3">
          <p className="text-muted">Für den Spieltisch brauchst du eine Sitzung.</p>
          <Button
            variant="primary"
            onClick={() =>
              create.mutate({
                real_date: new Date().toISOString().slice(0, 10),
                pc_ids: pcs.filter((p) => p.is_active !== false).map((p) => p.id),
              })
            }
          >
            Sitzung starten
          </Button>
        </div>
      </div>
    )

  return <SessionMode key={session.id} session={session} sessions={sessions} onSelect={setSessionId} />
}

function SessionMode({ session, sessions, onSelect }: { session: GameSession; sessions: GameSession[]; onSelect: (id: number) => void }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: pcs = [] } = usePcs(cid)
  const present = usePresent()
  const openCapture = useCapture((s) => s.openCapture)
  const toast = useToasts((s) => s.show)
  const create = useCreateSession(cid)
  const [activeSceneId, setActiveSceneId] = useState<number | null>(null)
  // wo die Gruppe gerade ist (auch ohne Szene); eine Szene setzt ihren Ort
  const locationId = useSessionPlace((s) => (cid ? (s.location[cid] ?? null) : null))
  const setPlace = useSessionPlace((s) => s.setLocation)
  const setLocationId = (id: number | null) => cid && setPlace(cid, id)
  const time = useSessionPlace((s) => (cid ? (s.time[cid] ?? 'all') : 'all'))
  const setTime = useSessionPlace((s) => s.setTime)
  const { data: activeScene } = useScene(activeSceneId)
  const sceneLocationId = activeScene?.location_id ?? null
  useEffect(() => {
    if (cid && sceneLocationId) setPlace(cid, sceneLocationId)
  }, [cid, sceneLocationId, setPlace])
  const { data: allLocations = [] } = useLocations(cid)
  const { data: allNpcs = [] } = useNpcs(cid)
  const [closeOpen, setCloseOpen] = useState(false)
  const { data: combat } = useCombat(cid)
  const combatActions = useCombatActions(cid, combat?.id ?? null)
  const navigate = useNavigate()
  const startCombat = () =>
    combatActions.start.mutate(
      { session_id: session.id, scene_id: activeSceneId },
      {
        onSuccess: (c) => {
          toast(activeSceneId ? 'Kampf mit den Gegnern der Szene begonnen' : 'Kampf begonnen')
          if (c?.map_id) navigate('/kampf') // Szene hat eine Battlemap → gleich auf die Kampfkarte
        },
      },
    )
  // Alt+K: Kampf beginnen bzw. zur Kampfkarte
  useHotkey('alt+k', () => {
    if (!combat) startCombat()
    else navigate('/kampf')
  })
  const party = pcs.filter((p) => (session.pc_ids ?? []).includes(p.id))
  const { data: openThreads = [] } = useThreads(cid, { thread_status: 'open' })

  return (
    <div className="space-y-4 p-5">
      <header className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 text-xl font-semibold">Spieltisch</h1>
        <select
          aria-label="Sitzung"
          value={session.id}
          onChange={(e) => onSelect(Number(e.target.value))}
          className="h-9 rounded-md border border-border bg-panel px-2 text-sm"
        >
          {sessions.map((s) => (
            <option key={s.id} value={s.id}>
              Sitzung {s.number}
              {s.title ? `: ${s.title}` : ''}
            </option>
          ))}
        </select>
        {/* drei Hauptaktionen, Seltenes unter „Zeigen“ und „Mehr“ (Nutzbarkeit Phase 4) */}
        <div className="ml-auto flex flex-wrap gap-2">
          {!combat ? (
            <Button variant="primary" onClick={startCombat} title="Anwesende Charaktere und Gegner der aktiven Szene in die Initiative">
              <Swords className="size-4" /> Kampf <Kbd>Alt K</Kbd>
            </Button>
          ) : (
            <Button variant="primary" onClick={() => navigate('/kampf')} title="Battlemap mit Figuren">
              <Swords className="size-4" /> Kampfkarte <Kbd>Alt K</Kbd>
            </Button>
          )}
          <Button onClick={() => openCapture({ session_id: session.id })}>
            <NotebookPen className="size-4" /> Begegnung <Kbd>Alt I</Kbd>
          </Button>
          <MenuButton label="Zeigen" icon={<MonitorUp className="size-4" />} title="Was die Spieler sehen">
            <PresentButton
              size="md"
              body={{ mode: 'quests', campaign_id: cid }}
              label="Quests zeigen"
              shownLabel="Quests ausblenden"
              toastText="Aktive Quests werden gezeigt"
            />
            <Button variant="ghost" onClick={() => present.mutate({ mode: 'blank' }, { onSuccess: () => toast('Schwarzbild') })} title="Alt+B">
              <EyeOff className="size-4" /> Schwarzbild <Kbd>Alt B</Kbd>
            </Button>
            <Button variant="ghost" onClick={openPresentationWindow}>
              <MonitorUp className="size-4" /> Spielerfenster öffnen
            </Button>
          </MenuButton>
          <MenuButton label="Mehr" icon={<MoreHorizontal className="size-4" />}>
            <RestButtons sessionId={session.id} />
            <Button
              variant="ghost"
              onClick={() =>
                create.mutate(
                  { real_date: new Date().toISOString().slice(0, 10), pc_ids: pcs.filter((p) => p.is_active !== false).map((p) => p.id) },
                  { onSuccess: (s) => onSelect(s.id) },
                )
              }
            >
              <Plus className="size-4" /> Neue Sitzung
            </Button>
            <Button variant="ghost" onClick={() => setCloseOpen(true)}>
              <CheckCircle2 className="size-4" /> Sitzung abschließen …
            </Button>
          </MenuButton>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {party.map((pc) => (
          <PartyCard key={pc.id} pc={pc} />
        ))}
        {party.length === 0 && (
          <p className="text-sm text-muted">
            Niemand als anwesend markiert –{' '}
            <Link to={`/sitzungen/${session.id}`} className="text-accent hover:underline">
              Anwesenheit einstellen
            </Link>
            .
          </p>
        )}
      </section>

      {combat && <InitiativeTracker combat={combat} />}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="space-y-4">
          <ActiveScene sceneId={activeSceneId} onSelect={setActiveSceneId} currentLocationId={locationId} time={time} />
          {cid && <CurrentLocation campaignId={cid} locations={allLocations} npcs={allNpcs} locationId={locationId} onSelect={setLocationId} time={time} onTime={(t) => cid && setTime(cid, t)} />}
        </div>
        <div className="space-y-4">
          <MusicQuickBar />
          <RulePins sceneId={activeSceneId} />
          <QuickNotes session={session} />
          {openThreads.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold">Offene Fäden ({openThreads.length})</h2>
              <ThreadList status="open" />
            </section>
          )}
        </div>
      </div>

      <details className="group">
        <summary className="cursor-pointer text-sm font-semibold text-muted group-open:mb-2 group-open:text-fg">Begegnungen dieser Sitzung</summary>
        <Timeline filters={{ session_id: session.id }} emptyText="Noch keine – Alt+I erfasst eine Begegnung." />
      </details>

      <Modal open={closeOpen} onClose={() => setCloseOpen(false)} title={`Sitzung ${session.number} abschließen`} className="max-w-2xl">
        <CloseSessionForm session={session} activeSceneId={activeSceneId} onDone={() => setCloseOpen(false)} />
      </Modal>
    </div>
  )
}

/** TP-Verwaltung pro Charakter: Schaden/Heilung mit einem Klick. */
function PartyCard({ pc }: { pc: PC }) {
  const update = useUpdatePc(pc.id)
  const [amount, setAmount] = useState('')
  const max = pc.hp_max ?? 0
  const cur = pc.hp_current ?? max
  const temp = pc.hp_temp ?? 0
  const ratio = max ? Math.max(0, Math.min(1, cur / max)) : 0

  function apply(kind: 'damage' | 'heal') {
    const n = Number.parseInt(amount, 10)
    if (!n || n < 0) return
    update.mutate(applyHp({ current: cur, max, temp }, n, kind))
    setAmount('')
  }

  return (
    <div className={cn('rounded-lg border bg-panel p-3', cur === 0 && max ? 'border-danger' : 'border-border')}>
      <div className="flex items-center gap-3">
        <Portrait mediaId={pc.portrait_media_id} name={pc.name} className="size-10 rounded-full text-sm" />
        <div className="min-w-0 flex-1">
          <Link to={`/spieler/${pc.id}`} className="block truncate font-semibold hover:text-accent">
            {pc.name}
          </Link>
          <div className="flex gap-3 text-xs text-muted tabular-nums">
            <span className="inline-flex items-center gap-1" title="Rüstungsklasse">
              <Shield className="size-3" /> {pc.ac ?? '–'}
            </span>
            <span className="inline-flex items-center gap-1" title="Passive Wahrnehmung">
              <Eye className="size-3" /> {pc.passive_perception ?? '–'}
            </span>
            <span title="Initiative">Ini {formatBonus(pc.initiative_bonus)}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-baseline justify-between tabular-nums">
        <span className="text-2xl font-semibold">
          {cur}
          <span className="text-sm font-normal text-muted"> / {max || '–'} TP</span>
        </span>
        {temp > 0 && <span className="text-xs text-sky-700 dark:text-sky-300">+{temp} temporär</span>}
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-panel-2">
        <div className={ratio > 0.5 ? 'h-full bg-success' : ratio > 0.25 ? 'h-full bg-amber-500' : 'h-full bg-danger'} style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="mt-2 flex gap-1">
        <input
          aria-label={`TP-Änderung ${pc.name}`}
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') apply(e.shiftKey ? 'heal' : 'damage')
          }}
          placeholder="TP"
          title="Enter = Schaden, Umschalt+Enter = Heilung"
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-panel px-2 text-sm tabular-nums"
        />
        <Button size="sm" variant="secondary" onClick={() => apply('damage')} title="Schaden (Enter)" aria-label={`Schaden ${pc.name}`}>
          <Minus className="size-3.5" />
        </Button>
        <Button size="sm" variant="secondary" onClick={() => apply('heal')} title="Heilen (Umschalt+Enter)" aria-label={`Heilen ${pc.name}`}>
          <Heart className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

function ActiveScene({ sceneId, onSelect, currentLocationId, time }: { sceneId: number | null; onSelect: (id: number | null) => void; currentLocationId?: number | null; time?: TimeOfDay | 'all' }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: planned = [] } = useCampaignScenes(cid, 'planned')
  const { data: scene } = useScene(sceneId)
  useSceneMusic(sceneId === null ? undefined : scene)
  const options = scene && !planned.some((s) => s.id === scene.id) ? [scene, ...planned] : planned

  return (
    <section className="space-y-3 rounded-lg border border-border bg-panel p-4" aria-label="Aktive Szene">
      <div className="flex items-center gap-2">
        <h2 className="text-[11px] font-semibold tracking-wide text-muted uppercase">Szene</h2>
        <select
          aria-label="Aktive Szene"
          value={sceneId ?? ''}
          onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
          className="h-10 min-w-0 flex-1 rounded-md border border-border bg-panel-2 px-2 font-display text-lg font-semibold"
        >
          <option value="">{planned.length ? '– Szene wählen –' : '– keine geplanten Szenen –'}</option>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title} ({SCENE_TYPE[s.type ?? 'combat']})
            </option>
          ))}
        </select>
      </div>
      {scene ? (
        <SceneDetails scene={scene} onDone={() => onSelect(null)} onNext={onSelect} currentLocationId={currentLocationId} time={time} />
      ) : (
        !planned.length && <p className="text-xs text-muted">Szenen legst du im Abenteuer an.</p>
      )}
    </section>
  )
}

/**
 * Wie es nach der Szene weitergeht: die Verzweigungen der Szene, sonst die nächste geplante Szene
 * des Abenteuers. Ein Klick markiert die aktuelle als gespielt und macht die nächste aktiv.
 */
function NextScenes({ scene, onNext }: { scene: Scene; onNext: (id: number) => void }) {
  const { data: siblings = [] } = useScenes(scene.adventure_id)
  const update = useUpdateScene(scene.id)
  const toast = useToasts((s) => s.show)
  const byId = new Map(siblings.map((s) => [s.id, s]))
  const branches = (scene.branches ?? []).flatMap((b) => {
    const to = b.to_scene_id ? byId.get(b.to_scene_id) : undefined
    return to ? [{ to, condition: b.condition?.trim() }] : []
  })
  const ordered = [...siblings].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id)
  const after = ordered.slice(ordered.findIndex((s) => s.id === scene.id) + 1).find((s) => (s.status ?? 'planned') === 'planned')
  const targets = branches.length ? branches : after ? [{ to: after, condition: undefined }] : []
  if (!targets.length) return null
  const go = (id: number, title: string) =>
    update.mutate({ status: 'played' }, { onSuccess: () => { toast(`„${scene.title}“ gespielt – weiter mit „${title}“`); onNext(id) } })
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="next-scenes">
      {targets.map(({ to, condition }) => (
        <Button key={to.id} size="sm" onClick={() => go(to.id, to.title)} title={condition ? `Wenn: ${condition}` : 'Nächste geplante Szene des Abenteuers'}>
          {condition && <span className="max-w-60 truncate text-muted">{condition}</span>}
          <ArrowRight className="size-4" /> {to.title}
        </Button>
      ))}
    </div>
  )
}

function SceneMusicButton({ mood: name }: { mood: string }) {
  const { data: lib } = useMusicLibrary()
  const toast = useToasts((s) => s.show)
  const { mood, playing } = useMusic()
  const entry = lib?.moods.find((m) => m.name === name)
  const active = mood === name && playing
  return (
    <Button
      size="sm"
      disabled={!entry?.tracks.length}
      title={entry?.tracks.length ? 'Stimmungsmusik der Szene' : `Ordner „${name}“ fehlt oder ist leer`}
      onClick={() => {
        if (active) music.pause()
        else if (entry && music.playMood(entry)) toast(`Musik: ${name}`, undefined, 2500)
      }}
    >
      <Music className="size-4" /> {active ? `${name} pausieren` : name}
    </Button>
  )
}

function SceneDetails({ scene, onDone, onNext, currentLocationId, time }: { scene: Scene; onDone: () => void; onNext: (id: number) => void; currentLocationId?: number | null; time?: TimeOfDay | 'all' }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: npcs = [] } = useNpcs(cid)
  const { data: locations = [] } = useLocations(cid)
  const sceneLocation = locations.find((l) => l.id === scene.location_id)
  const update = useUpdateScene(scene.id)
  const present = usePresent()
  const toast = useToasts((s) => s.show)
  const npcById = new Map(npcs.map((n) => [n.id, n]))
  const parts = (scene.participants ?? []).flatMap((p) => {
    const npc = npcById.get(p.npc_id)
    return npc ? [{ npc, count: p.count ?? 1, role: p.role ?? 'enemy', hp_percent: p.hp_percent ?? 100, members: p.members }] : []
  })
  const enemies = parts.filter((p) => p.role === 'enemy')

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Link to={`/szenen/${scene.id}`} className="inline-flex h-8 items-center px-2 text-sm text-accent hover:underline">
          Szene öffnen
        </Link>
        {scene.music_mood && <SceneMusicButton mood={scene.music_mood} />}
        {scene.map_id && (
          <Button size="sm" onClick={() => present.mutate({ mode: 'map', map_id: scene.map_id! }, { onSuccess: () => toast('Karte wird gezeigt') })}>
            <MonitorUp className="size-4" /> Karte zeigen
          </Button>
        )}
        {sceneLocation?.read_aloud?.trim() && (
          <PresentButton
            body={{ mode: 'read_aloud', location_id: sceneLocation.id }}
            label="Vorlesetext zeigen"
            toastText={`Vorlesetext „${sceneLocation.name}“ wird gezeigt`}
          />
        )}
        <Button
          size="sm"
          onClick={() => update.mutate({ status: 'played' }, { onSuccess: () => { toast(`„${scene.title}“ als gespielt markiert`); onDone() } })}
        >
          <CheckCircle2 className="size-4" /> Gespielt
        </Button>
      </div>
      {scene.description && <RichTextView value={scene.description} className="text-sm" />}
      {scene.tactics && (
        <div className="rounded-md border border-danger/30 bg-danger/5 p-2 text-sm">
          <div className="text-[11px] font-semibold uppercase text-danger/80">Taktik</div>
          <RichTextView value={scene.tactics} />
        </div>
      )}
      {enemies.length > 0 && <EncounterPanel enemies={enemies} />}
      <div className="grid gap-3 2xl:grid-cols-2">
        {parts.map(({ npc, count, role, hp_percent, members }) => (
          <NpcQuick key={npc.id} npc={npc} count={count} role={role} hpPercent={hp_percent} members={members} />
        ))}
      </div>
      {/* steht der Ort der Szene schon unter „Aktueller Ort“, dort nicht doppelt */}
      {scene.location_id !== currentLocationId && <PresenceList presence={withVisitors(presenceAround(locations, scene.location_id), npcs, locations.find((l) => l.id === scene.location_id))} npcs={npcs} showLocation time={time} />}
      <NextScenes scene={scene} onNext={onNext} />
    </div>
  )
}

function NpcQuick({ npc, count, role, hpPercent, members }: { npc: NPC; count: number; role: string; hpPercent: number; members?: SceneMember[] | null }) {
  const title = useRuleTitle()
  const single = members ? membersSummary(groupMembers(count, hpPercent, members), title) : null
  const hp = scaledHp(npc.hp_max, members ? 100 : hpPercent)
  return (
    <details className="rounded-md border border-border p-2" open={role === 'enemy'}>
      <summary className="flex cursor-pointer items-center gap-2 text-sm">
        <Portrait mediaId={npc.portrait_media_id} name={npc.name} className="size-6 rounded-full text-[9px]" />
        <span className="flex-1 truncate font-medium">
          {npc.name} {count > 1 && <span className="text-muted">×{count}</span>}
        </span>
        {single ? (
          <span className="truncate text-xs text-amber-500" data-testid="members-summary">
            {single}
          </span>
        ) : (
          hpPercent !== 100 && <span className={hpPercent < 100 ? 'text-xs text-amber-500' : 'text-xs text-accent'}>{hpConditionLabel(hpPercent)}</span>
        )}
        <span className="text-xs text-muted tabular-nums">
          RK {npc.ac ?? '–'} · TP {hp && !members && hpPercent !== 100 ? `${hp.current}/${hp.max}` : (npc.hp_max ?? '–')}
        </span>
      </summary>
      <div className="mt-2 space-y-2">
        <PresentButton body={{ mode: 'portrait', npc_id: npc.id }} label="Porträt zeigen" toastText="Porträt wird gezeigt" />
        {role === 'enemy' ? (
          <StatBlock npc={npc} />
        ) : (
          <div className="space-y-1 text-sm">
            {npc.voice && <RichTextView value={npc.voice} />}
            {npc.motivation && <RichTextView value={npc.motivation} className="text-muted" />}
            {npc.dialogue && (
              <div className="rounded border border-border p-1.5" data-testid="npc-dialogue">
                <div className="text-xs font-semibold text-muted">Dialoge</div>
                <RichTextView value={npc.dialogue} />
              </div>
            )}
          </div>
        )}
      </div>
    </details>
  )
}

/** Schnellnotizen: Enter hängt die Notiz mit Uhrzeit an die Sitzungsnotizen an. */
function QuickNotes({ session }: { session: GameSession }) {
  const update = useUpdateSession(session.id)
  const [text, setText] = useState('')
  // Lokaler Stand, damit schnell hintereinander getippte Notizen sich nicht gegenseitig überschreiben
  const latest = useRef(session.notes ?? '')
  const pending = useRef(0)
  useEffect(() => {
    if (pending.current === 0) latest.current = session.notes ?? ''
  }, [session.notes])

  function add() {
    const t = text.trim()
    if (!t) return
    const time = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    const notes = [latest.current, `[${time}] ${t}`].filter(Boolean).join('\n')
    latest.current = notes
    pending.current += 1
    update.mutate({ notes }, { onSettled: () => (pending.current -= 1) })
    setText('')
  }

  return (
    <section className="rounded-lg border border-border bg-panel p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Clock className="size-4 text-muted" /> Schnellnotizen
      </h2>
      <Input
        aria-label="Schnellnotiz"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && add()}
        placeholder="Notiz tippen, Enter – mit Uhrzeit gespeichert"
      />
      <div className="mt-2 max-h-64 overflow-y-auto text-sm">
        {session.notes ? (
          <RichTextView value={session.notes.split('\n').reverse().join('\n')} className="space-y-0.5" />
        ) : (
          <p className="text-xs text-muted">Noch keine Notizen.</p>
        )}
      </div>
    </section>
  )
}

function CloseSessionForm({ session, activeSceneId, onDone }: { session: GameSession; activeSceneId: number | null; onDone: () => void }) {
  const cid = useApp((s) => s.campaignId)!
  const { data: planned = [] } = useCampaignScenes(cid, 'planned')
  const { data: quests = [] } = useQuests(cid)
  const close = useCloseSession()
  const addUpdate = useAddQuestUpdate()
  const updateQuest = useUpdateQuest()
  const toast = useToasts((s) => s.show)
  const [summary, setSummary] = useState<string | null>(session.summary ?? null)
  const [played, setPlayed] = useState<Set<number>>(new Set(activeSceneId ? [activeSceneId] : []))
  const current = quests.filter((q) => q.status === 'open' || q.status === 'active')
  const [questNotes, setQuestNotes] = useState<Record<number, string>>({})
  const [questStatus, setQuestStatus] = useState<Record<number, QuestStatus>>({})
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    try {
      for (const q of current) {
        const note = questNotes[q.id]?.trim()
        if (note) await addUpdate.mutateAsync({ questId: q.id, text: note, session_id: session.id })
        const st = questStatus[q.id]
        if (st && st !== q.status)
          await updateQuest.mutateAsync({ id: q.id, status: st, ...(st === 'completed' || st === 'failed' ? { ended_session_id: session.id } : {}) })
      }
      const result = await close.mutateAsync({ id: session.id, summary, played_scene_ids: [...played] })
      toast(`Sitzung ${session.number} abgeschlossen – Backup ${result.backup_file ?? 'angelegt'}`)
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-h-[75vh] space-y-5 overflow-y-auto p-4">
      <div>
        <Label>Zusammenfassung</Label>
        <RichTextEditor value={summary} onChange={setSummary} minRows={4} autoFocus placeholder="Was ist heute passiert?" />
        {session.notes && (
          <details className="mt-1 text-xs text-muted">
            <summary className="cursor-pointer">Schnellnotizen anzeigen</summary>
            <RichTextView value={session.notes} className="mt-1" />
          </details>
        )}
      </div>
      {planned.length > 0 && (
        <div>
          <Label>Gespielte Szenen</Label>
          <div className="space-y-1">
            {planned.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent)]"
                  checked={played.has(s.id)}
                  onChange={(e) =>
                    setPlayed((prev) => {
                      const next = new Set(prev)
                      if (e.target.checked) next.add(s.id)
                      else next.delete(s.id)
                      return next
                    })
                  }
                />
                {s.title}
              </label>
            ))}
          </div>
        </div>
      )}
      {current.length > 0 && (
        <div>
          <Label>Quests</Label>
          <div className="space-y-2">
            {current.map((q) => (
              <div key={q.id} className="flex items-center gap-2">
                <span className="w-40 shrink-0 truncate text-sm">{q.title}</span>
                <Input
                  aria-label={`Fortschritt ${q.title}`}
                  placeholder="Fortschritt (optional)"
                  value={questNotes[q.id] ?? ''}
                  onChange={(e) => setQuestNotes({ ...questNotes, [q.id]: e.target.value })}
                  className="h-8"
                />
                <select
                  aria-label={`Status ${q.title}`}
                  value={questStatus[q.id] ?? q.status ?? 'open'}
                  onChange={(e) => setQuestStatus({ ...questStatus, [q.id]: e.target.value as QuestStatus })}
                  className="h-8 w-36 rounded-md border border-border bg-panel px-2 text-xs"
                >
                  {Object.entries(QUEST_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted">Beim Abschließen wird automatisch ein Backup angelegt.</p>
        <Button variant="primary" onClick={() => void submit()} disabled={busy}>
          Abschließen
        </Button>
      </div>
    </div>
  )
}

/** Rast für die anwesenden SC. Lange Rast schreibt TP (mit Rückfrage), kurze Rast setzt Kurzrast-Ressourcen zurück. */
export function RestButtons({ sessionId }: { sessionId: number }) {
  const longRest = useLongRest(sessionId)
  const shortRest = useShortRest(sessionId)
  const toast = useToasts((s) => s.show)
  const [confirm, setConfirm] = useState(false)
  return (
    <>
      <Button
        variant="ghost"
        disabled={shortRest.isPending}
        title="Kurze Rast (1 Stunde): Paktmagie und Ressourcen „kurze Rast“ der Anwesenden zurück"
        onClick={() =>
          shortRest.mutate(undefined, {
            onSuccess: (r) =>
              toast(
                r.pcs.length
                  ? `Kurze Rast für ${r.pcs.map((p) => p.name).join(', ')}: Paktmagie und Kurzrast-Ressourcen zurück. Trefferwürfel (W + KON-Mod. je Würfel) am Bogen abhaken.`
                  : 'Kurze Rast: Keine anwesenden Charaktere in dieser Sitzung.',
                undefined,
                10_000,
              ),
          })
        }
      >
        <Sunrise className="size-4" /> Kurze Rast
      </Button>
      <Button
        data-keep-open={confirm ? undefined : true}
        variant={confirm ? 'primary' : 'ghost'}
        disabled={longRest.isPending}
        onBlur={() => setConfirm(false)}
        title="Lange Rast (8 Stunden): TP der anwesenden SC voll, temporäre TP weg"
        onClick={() => {
          if (!confirm) {
            setConfirm(true)
            return
          }
          setConfirm(false)
          longRest.mutate(undefined, {
            onSuccess: (r) => {
              const names = r.pcs.map((p) => p.name).join(', ')
              toast(
                r.pcs.length
                  ? `Lange Rast: TP voll für ${names}. Zauberplätze, Ressourcen und Trefferwürfel zurück, Erschöpfung −1.`
                  : 'Lange Rast: Keine anwesenden Charaktere in dieser Sitzung.',
                undefined,
                10_000,
              )
            },
          })
        }}
      >
        <Moon className="size-4" /> {confirm ? 'Wirklich? TP aller Anwesenden auffüllen' : 'Lange Rast'}
      </Button>
    </>
  )
}
