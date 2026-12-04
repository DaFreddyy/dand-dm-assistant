import { Crosshair, Dices, Swords, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { usePatchPc } from '@/api/entities'
import { useRulebooks } from '@/rules/useRulebooks'
import { type Combat, type Combatant, type CombatantPatch, useCombatActions } from '@/api/combat'
import { Button } from '@/components/ui'
import {
  ADJUST_LABEL,
  COVER_SHORT,
  type CombatAction,
  type CoverLevel,
  type DamageAdjust,
  type RollMode,
  type SlotChoice,
  npcSlotKey,
  adjustFor,
  areaColorFor,
  attackNeeded,
  damageDice,
  distribute,
  keptD20,
  parseRange,
  parseRolled,
  partsText,
  resolveShots,
  resolveTarget,
  saveNeeded,
  slotOptions,
  spendSlot,
  splitDice,
  upcastDice,
  upcastFromRule,
  withCover,
  riderState,
  chainOf,
  chainTargets,
} from '@/lib/actions'
import { formatMeters, meters, squares } from '@/lib/battle'
import { levelDistance } from '@/lib/mapkit/levels'
import { levelLabel } from '@/lib/mapkit/floors'
import { type DamageType, type Sheet, damageLabel } from '@/lib/character'
import { conditionLabel, defaultConditions, sizeAllows, sizeLimitText, triggersConditions } from '@/lib/conditions'
import { effectsFor, newEffectId, spellRounds, untilFor, untilText } from '@/lib/durations'
import { CONCENTRATION, concentrationDc, damagePatch } from '@/lib/combatRules'
import { roll } from '@/lib/dice'
import { ABILITIES, applyHp, formatBonus } from '@/lib/dnd'
import { cn } from '@/lib/utils'
import { useActionDraft } from '@/stores/actionDraft'
import { useCombatNotices } from '@/stores/combatNotices'
import { useToasts } from '@/stores/toast'
import { RiderSave } from '@/components/combat/RiderSave'
import { ConditionChips } from './ConditionChips'
import { MultiattackResolver } from './MultiattackResolver'
import { Status } from './Status'
import { type CombatEntities, actionsFor, defenseFor } from './useCombatEntities'

const KIND_LABEL: Record<CombatAction['kind'], string> = { attack: 'Angriff', save: 'Rettungswurf', heal: 'Heilung', auto: 'trifft automatisch', utility: 'ohne Wurf', multi: 'Mehrfachangriff' }
const MODE_LABEL: Record<RollMode, string> = { normal: 'normal', advantage: 'Vorteil', disadvantage: 'Nachteil' }
const abilityShort = (k: string | null) => ABILITIES.find((a) => a.key === k)?.short ?? ''
/** „Biss + 2× Klauen“ */
function stepsText(a: CombatAction, all: CombatAction[]) {
  const names = (a.steps ?? []).map((id) => all.find((x) => x.id === id)?.name ?? '?')
  const grouped: [string, number][] = []
  for (const n of names) {
    const last = grouped[grouped.length - 1]
    if (last && last[0] === n) last[1]++
    else grouped.push([n, 1])
  }
  return grouped.map(([n, c]) => (c > 1 ? `${c}× ${n}` : n)).join(' + ')
}

type ShotInput = { d20: [string, string]; dmg: string; crit: string }
const emptyShot = (): ShotInput => ({ d20: ['', ''], dmg: '', crit: '' })
const plural = (noun: string, n: number) => (n === 1 ? noun : noun === 'Strahl' ? 'Strahlen' : noun === 'Geschoss' ? 'Geschosse' : `${noun}e`)

type TargetInput = { d20: [string, string]; adjust: Partial<Record<DamageType, DamageAdjust>>; cover?: CoverLevel; rider?: string; riderDmg?: string[] }

/** Deckung zwischen zwei Teilnehmern (Kampfkarte mit gebauter Karte), sonst null */
export type CoverFn = (attacker: Combatant, target: Combatant) => CoverLevel | null
const emptyTarget = (): TargetInput => ({ d20: ['', ''], adjust: {} })
const rollDie = (expr: string) => String(roll(expr).total)
/** Nur die Würfelaugen eines Ausdrucks würfeln („1W8+3“ → Augen des W8) */
const rollDiceOnly = (expr: string) => {
  const { dice } = splitDice(expr)
  return dice ? rollDie(dice) : '0'
}

/**
 * Aktion mit Zielauswahl: Aktion wählen, Ziele markieren (hier, in der Tracker-Liste oder auf der
 * Karte), Würfelwerte eintragen – die App zeigt Bonus und nötiges Ergebnis und rechnet den Schaden.
 */
export function ActionPanel({ combat, ents, coverFor }: { combat: Combat; ents: CombatEntities; coverFor?: CoverFn }) {
  const draft = useActionDraft((s) => s.draft)
  const close = useActionDraft((s) => s.close)
  const setAction = useActionDraft((s) => s.setAction)
  const toggleTarget = useActionDraft((s) => s.toggleTarget)
  const actor = combat.combatants.find((c) => c.id === draft?.actorId)
  const actions = useMemo(() => (actor ? actionsFor(actor, ents) : []), [actor, ents])
  const action = actions.find((a) => a.id === draft?.actionId) ?? null

  if (!draft || draft.combatId !== combat.id || !actor) return null
  return (
    <section aria-label="Aktion" className="space-y-3 rounded-md border-2 border-accent/60 bg-panel-2/40 p-3" data-testid="action-panel">
      <header className="flex items-center gap-2">
        <Swords className="size-4 text-accent" />
        <h3 className="text-sm font-semibold">Aktion: {actor.name}</h3>
        <button onClick={close} aria-label="Aktion schließen" className="ml-auto text-muted hover:text-fg" title="Schließen (Alt+A)">
          <X className="size-4" />
        </button>
      </header>
      <ResourceStrip actor={actor} ents={ents} actions={actions} combat={combat} />
      {actions.length === 0 ? (
        <p className="text-xs text-muted">
          {actor.pc_id ? 'Kein Charakterbogen mit Waffen oder Zaubern.' : actor.npc_id ? 'Der Stat-Block hat keine Angriffe oder Fähigkeiten mit SG/Schaden.' : 'Freier Teilnehmer ohne Werte.'} TP lassen
          sich weiter direkt in der Liste ändern.
        </p>
      ) : (
        <div className="flex flex-wrap gap-1.5" role="listbox" aria-label="Aktion wählen">
          {actions.map((a) => (
            <button
              key={a.id}
              role="option"
              aria-selected={a.id === action?.id}
              data-rule={a.ruleId ?? undefined}
              data-rule-full={a.ruleId ? '' : undefined}
              data-rule-hint={a.ruleId ? 'Klicken wählt die Aktion' : undefined}
              title={!a.ruleId ? (a.description ?? undefined) : undefined}
              onClick={() =>
                setAction(
                  a.id,
                  a.area
                    ? {
                        shape: a.area.shape,
                        size_m: a.area.size_m,
                        label: a.name,
                        color: areaColorFor(a.parts[0]?.type),
                        range_m: parseRange(a.range)?.normal ?? null,
                        self: /^\s*(selbst|self)/i.test(a.range ?? ''),
                      }
                    : null,
                )
              }
              className={cn(
                'rounded-md border px-2 py-1 text-left text-xs',
                a.id === action?.id ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2',
              )}
            >
              <span className="font-semibold">{a.name}</span>
              <span className="ml-1 opacity-80">
                {a.kind === 'attack' && a.toHit != null && formatBonus(a.toHit)}
                {a.kind === 'save' && `SG ${a.saveDc ?? '–'} ${abilityShort(a.saveAbility)}`}
                {a.kind === 'heal' && 'Heilung'}
                {a.kind === 'multi' && stepsText(a, actions)}
                {a.parts.length > 0 && ` · ${partsText(a.parts)}`}
                {a.level ? ` · Grad ${a.castLevel ?? a.level}` : ''}
                {a.concentration ? ' · K' : ''}
              </span>
              {a.uses && <UsesBadge uses={a.uses} used={actor.resources_used?.[a.name] ?? 0} />}
            </button>
          ))}
        </div>
      )}
      {action?.kind === 'multi' && (
        <MultiattackResolver
          key={action.id}
          combat={combat}
          ents={ents}
          action={action}
          actions={actions}
          targets={draft.targetIds.map((id) => combat.combatants.find((c) => c.id === id)).filter((c): c is Combatant => !!c)}
          onToggleTarget={toggleTarget}
          actor={actor}
          coverFor={coverFor}
          onDone={close}
        />
      )}
      {action && action.kind !== 'multi' && (
        <ActionResolver
          key={action.id}
          combat={combat}
          ents={ents}
          action={action}
          targets={draft.targetIds.map((id) => combat.combatants.find((c) => c.id === id)).filter((c): c is Combatant => !!c)}
          onToggleTarget={toggleTarget}
          actor={actor}
          coverFor={coverFor}
          onDone={close}
        />
      )}
    </section>
  )
}

function ActionResolver({
  combat,
  ents,
  action: baseAction,
  targets,
  onToggleTarget,
  actor,
  coverFor,
  onDone,
}: {
  combat: Combat
  ents: CombatEntities
  action: CombatAction
  targets: Combatant[]
  onToggleTarget: (id: number) => void
  actor: Combatant
  coverFor?: CoverFn
  onDone: () => void
}) {
  const actorId = actor.id
  const api = useCombatActions(combat.campaign_id, combat.id)
  const patchPc = usePatchPc()
  const books = useRulebooks()
  // Zauberplatz (SC) und Hochstufen: Würfel je Grad aus der Zauberkarte
  const pc = actor.pc_id ? ents.pcs.get(actor.pc_id) : undefined
  const sheet = (pc?.sheet ?? null) as Sheet | null
  const spellLevel = baseAction.source === 'spell' ? (baseAction.level ?? 0) : 0
  // NPC mit Zauberplätzen: Plätze aus dem Stat-Block, Verbrauch im Teilnehmer („Platz N“)
  const npcPool = !pc && baseAction.slotPool?.length ? baseAction.slotPool : null
  const slotSheet: Pick<Sheet, 'slots' | 'pact'> | null =
    sheet ??
    (npcPool
      ? {
          slots: Array.from({ length: Math.max(...npcPool.map((p) => p.level)) }, (_, i) => {
            const pool = npcPool.find((p) => p.level === i + 1)
            return { max: pool?.max ?? 0, used: actor.resources_used?.[npcSlotKey(i + 1)] ?? 0 }
          }),
          pact: null,
        }
      : null)
  const slotOpts = slotSheet && spellLevel > 0 ? slotOptions(slotSheet, spellLevel) : []
  const [slot, setSlot] = useState<SlotChoice>(() => slotOpts.find((o) => o.free > 0)?.choice ?? slotOpts[0]?.choice ?? { kind: 'none' })
  const ruleText = baseAction.ruleId ? (books.de.rules.get(baseAction.ruleId)?.details ?? null) : null
  const spellDuration = baseAction.ruleId ? ((books.de.rules.get(baseAction.ruleId)?.daten?.wirkungsdauer as string | undefined) ?? null) : null
  const effectText = `${ruleText ?? ''} ${baseAction.description ?? ''}`
  const upcast = spellLevel > 0 ? upcastFromRule(ruleText) : null
  const extraLevels = slot.kind === 'none' ? 0 : Math.max(0, slot.level - spellLevel)
  const action: CombatAction = {
    ...baseAction,
    parts: baseAction.parts.map((p, i) => (i === 0 ? { ...p, dice: upcastDice(p.dice, upcast?.perLevel ?? null, extraLevels) } : p)),
  }
  const used = actor.resources_used?.[baseAction.name] ?? 0
  const exhausted = baseAction.uses ? (baseAction.uses.kind === 'per_day' ? used >= baseAction.uses.max : used >= 1) : false
  const range = parseRange(action.range)
  // Mehrere Geschosse/Strahlen: Anzahl (mit Hochstufen), Verteilung auf die Ziele, Würfe je Geschoss
  const multi = action.projectiles ?? null
  const shotCount = multi ? multi.count + extraLevels * multi.perLevel : 0
  const [allocOverride, setAllocOverride] = useState<Record<number, number> | null>(null)
  /** vom DM umgeschaltete Zustände je Ziel (sonst Vorauswahl nach Ergebnis) */
  const [condToggle, setCondToggle] = useState<Record<number, string[]>>({})
  const [shotInputs, setShotInputs] = useState<Record<string, ShotInput>>({})
  const addNotice = useCombatNotices((s) => s.add)
  const toast = useToasts((s) => s.show)
  const [mode, setMode] = useState<RollMode>('normal')
  const [inputs, setInputs] = useState<Record<number, TargetInput>>({})
  const [dmg, setDmg] = useState<string[]>(() => action.parts.map(() => ''))
  const [critDmg, setCritDmg] = useState<string[]>(() => action.parts.map(() => ''))
  const rolled = action.kind !== 'attack' && action.kind !== 'save'
  const twoDice = mode !== 'normal' && !rolled

  const input = (id: number) => inputs[id] ?? emptyTarget()
  const setInput = (id: number, patch: Partial<TargetInput>) => setInputs((s) => ({ ...s, [id]: { ...(s[id] ?? emptyTarget()), ...patch } }))

  const targetIds = targets.map((t) => t.id)
  const allocation: Record<number, number> =
    allocOverride && targetIds.length === Object.keys(allocOverride).length && targetIds.every((id) => id in allocOverride) ? allocOverride : distribute(shotCount, targetIds)
  const assigned = targetIds.reduce((n, id) => n + (allocation[id] ?? 0), 0)
  const setAlloc = (id: number, n: number) => setAllocOverride({ ...allocation, [id]: Math.max(0, n) })
  const shotInput = (key: string) => shotInputs[key] ?? emptyShot()
  const setShotInput = (key: string, patch: Partial<ShotInput>) => setShotInputs((s) => ({ ...s, [key]: { ...(s[key] ?? emptyShot()), ...patch } }))

  // Springender Zauber (Kettenblitz): erstes Ziel + Sprünge im Umkreis, automatisch vorgeschlagen
  const chainBase = chainOf(ruleText ?? baseAction.description)
  const chain = chainBase ? { ...chainBase, count: chainBase.count + (chainBase.perLevel ? extraLevels : 0) } : null
  const chainFirst = chain ? (targets[0] ?? null) : null
  const edgeMeters = (a: Combatant, b: Combatant) =>
    a.col === null || a.row === null || b.col === null || b.row === null
      ? Infinity
      : meters(levelDistance({ col: a.col, row: a.row }, squares(a.size), a.level ?? 0, { col: b.col, row: b.row }, squares(b.size), b.level ?? 0))
  const setDraftTargets = useActionDraft((s) => s.setTargets)
  const chainDone = useRef<string | null>(null)
  useEffect(() => {
    if (!chain || !chainFirst || targets.length !== 1) return
    const key = `${chainFirst.id}:${chain.count}`
    if (chainDone.current === key) return
    chainDone.current = key
    const jumps = chainTargets(chainFirst, combat.combatants, actor, chain, edgeMeters)
    if (jumps.length) setDraftTargets([chainFirst.id, ...jumps.map((c) => c.id)])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chainFirst?.id, chain?.count, targets.length])
  const chainJumps = chain && chainFirst ? targets.length - 1 : 0

  const rows = targets.map((t) => {
    const inp = input(t.id)
    const placed = actor.col !== null && actor.row !== null && t.col !== null && t.row !== null
    // über Stockwerke: waagerecht oder 3 m je Ebene, je nachdem was größer ist
    const distance = placed ? meters(levelDistance({ col: actor.col!, row: actor.row! }, squares(actor.size), actor.level ?? 0, { col: t.col!, row: t.row! }, squares(t.size), t.level ?? 0)) : null
    // Flächenwirkung: Deckung zählt vom Ursprung des Bereichs, nicht vom Handelnden – dann nur von Hand
    const autoCover = t.id !== actorId && coverFor && !action.area ? coverFor(actor, t) : null
    const cover: CoverLevel = inp.cover ?? autoCover ?? 'none'
    const defense = withCover(defenseFor(t, ents), cover)
    const d20 = keptD20(inp.d20.map((v) => (v ? Number(v) : null)), mode)
    const base = resolveTarget({ action, defense, d20, rolls: action.parts.map((part, i) => ({ part, rolled: parseRolled(dmg[i]) })), adjust: inp.adjust })
    // Krit: zusätzliche Würfelaugen dazu
    const outcome =
      base.status === 'crit'
        ? resolveTarget({
            action,
            defense,
            d20,
            rolls: action.parts.map((part, i) => ({ part, rolled: (parseRolled(dmg[i]) ?? 0) + (parseRolled(critDmg[i]) ?? 0) })),
            adjust: inp.adjust,
          })
        : base
    const saveBonus = action.saveAbility ? defense.saves[action.saveAbility] : null
    const shots = multi
      ? resolveShots({
          action,
          defense,
          adjust: inp.adjust,
          shots: Array.from({ length: allocation[t.id] ?? 0 }, (_, i) => {
            const si = shotInput(`${t.id}:${i}`)
            return { d20: keptD20(si.d20.map((v) => (v ? Number(v) : null)), mode), rolled: parseRolled(si.dmg), critRolled: parseRolled(si.crit) }
          }),
        })
      : null
    const actionConds = !multi ? (action.conditions ?? []) : []
    // Größenbedingung („höchstens Groß“): zu große Ziele bekommen den Zustand nicht vorgeschlagen
    const tooBig = action.sizeLimit && !sizeAllows(action.sizeLimit, t.size, actor.size) ? sizeLimitText(action.sizeLimit) : null
    const blocked = tooBig ? [...(defense.conditionImmunities ?? []), ...actionConds, ...(action.rider?.conditions ?? [])] : (defense.conditionImmunities ?? [])
    const auto = defaultConditions(actionConds, outcome.status !== 'pending' && triggersConditions(outcome.status), blocked, t.conditions ?? [])
    const toggled = condToggle[t.id] ?? []
    const conds = actionConds.filter((c) => auto.includes(c) !== toggled.includes(c))
    const rider = multi
      ? null
      : riderState(
          action.rider,
          outcome.status === 'hit' || outcome.status === 'crit',
          inp.rider ? Number(inp.rider) : null,
          tooBig ? { ...defense, conditionImmunities: blocked } : defense,
          t.conditions ?? [],
          toggled,
          (inp.riderDmg ?? []).map((v) => parseRolled(v)),
          inp.adjust,
        )
    return { t, defense, inp, d20, outcome, saveBonus, distance, cover, autoCover, shots, conds, actionConds, rider, tooBig }
  })
  const anyCrit = rows.some((r) => r.outcome.status === 'crit')
  const damageMissing = action.parts.some((_, i) => parseRolled(dmg[i]) === null)
  const ready =
    action.kind === 'utility'
      ? true
      : multi
        ? rows.length > 0 && assigned === shotCount && rows.every((r) => !r.shots!.pending)
        : rows.length > 0 && rows.every((r) => r.outcome.status !== 'pending' && r.rider?.status !== 'pending' && !r.rider?.damage.pending) && (!damageMissing || action.parts.length === 0)
  const slotFree = slot.kind === 'none' || (slotOpts.find((o) => o.choice.kind === slot.kind && o.choice.level === slot.level)?.free ?? 0) > 0

  function apply() {
    const before: { id: number; patch: CombatantPatch }[] = []
    const summary: string[] = []
    const undoExtra: (() => void)[] = []
    // Verbrauch beim Handelnden: Zauberplatz (Bogen), begrenzte Fähigkeit, Konzentration
    if (pc && sheet && slot.kind !== 'none' && slotOpts.length) {
      const prev = sheet
      patchPc.mutate({ id: pc.id, body: { sheet: spendSlot(sheet, slot) } })
      undoExtra.push(() => patchPc.mutate({ id: pc.id, body: { sheet: prev } }))
      summary.push(slot.kind === 'pact' ? `Paktplatz Grad ${slot.level}` : `Platz Grad ${slot.level}`)
    }
    const actorPatch: CombatantPatch = {}
    const actorBefore: CombatantPatch = {}
    const usedNext = { ...(actor.resources_used ?? {}) }
    if (baseAction.uses) usedNext[baseAction.name] = used + 1
    if (npcPool && slot.kind === 'slot') {
      usedNext[npcSlotKey(slot.level)] = (usedNext[npcSlotKey(slot.level)] ?? 0) + 1
      summary.push(`Platz Grad ${slot.level}`)
    }
    if (baseAction.uses || (npcPool && slot.kind === 'slot')) {
      actorBefore.resources_used = { ...(actor.resources_used ?? {}) }
      actorPatch.resources_used = usedNext
    }
    const order = combat.combatants.map((c) => c.id)
    const timing = { order, current: combat.current_id, round: combat.round }
    let switching = false
    if (action.concentration) {
      const had = (actor.conditions ?? []).includes(CONCENTRATION)
      switching = had
      // Konzentration als Effekt mit der Wirkungsdauer des Zaubers (läuft von selbst ab)
      const rounds = spellRounds(spellDuration)
      const concEffect = {
        id: newEffectId(),
        label: `Konzentration: ${action.name}`,
        condition: CONCENTRATION,
        source_id: actor.id,
        until: rounds ? untilFor({ kind: 'rounds', rounds }, { ...timing, source: actor.id, target: actor.id }) : null,
      }
      actorBefore.conditions = actor.conditions ?? []
      actorBefore.effects = actor.effects ?? []
      actorPatch.conditions = [...(actor.conditions ?? []).filter((x) => x !== CONCENTRATION), CONCENTRATION]
      actorPatch.effects = [...(actor.effects ?? []).filter((e) => e.condition !== CONCENTRATION), concEffect]
      summary.push(had ? 'Konzentration wechselt (vorheriger Zauber endet)' : 'Konzentration')
    }
    if (Object.keys(actorPatch).length) {
      const send = () => api.update.mutate({ id: actor.id, body: actorPatch })
      // Wechsel: erst Konzentration beenden (der Server beendet die Effekte des alten Zaubers), dann neu setzen
      if (switching) api.update.mutate({ id: actor.id, body: { conditions: (actor.conditions ?? []).filter((x) => x !== CONCENTRATION) } }, { onSettled: send })
      else send()
      undoExtra.push(() => api.update.mutate({ id: actor.id, body: actorBefore }))
    }
    for (const r of rows) {
      const c = r.t
      // Treffer + Schaden aus dem Folge-Rettungswurf
      const total = r.outcome.total + (r.rider?.damage.total ?? 0)
      before.push({ id: c.id, patch: { hp_current: c.hp_current, hp_temp: c.hp_temp, death_successes: c.death_successes, death_failures: c.death_failures } })
      if (action.kind === 'heal') {
        if (total > 0) {
          api.update.mutate({ id: c.id, body: { ...applyHp({ current: c.hp_current ?? c.hp_max ?? 0, max: c.hp_max ?? 0, temp: c.hp_temp ?? 0 }, total, 'heal'), death_successes: 0, death_failures: 0 } })
          summary.push(`${c.name} +${total}`)
        }
      } else if (r.shots) {
        // je Geschoss/Strahl ein eigener Treffer: eigene Konzentrationsprobe, bei 0 TP je ein Fehlschlag
        const hits = r.shots.hits
        const crits = r.shots.shots.filter((x) => x.status === 'crit' && x.total > 0).length
        if (!hits.length) {
          if (r.shots.shots.length) summary.push(`${c.name} 0`)
          continue
        }
        const { patch } = damagePatch(c, r.shots.total, false)
        if (patch.death_failures !== undefined && patch.death_failures < 3) patch.death_failures = Math.min(3, c.death_failures + hits.length + crits)
        api.update.mutate({ id: c.id, body: patch })
        if ((c.conditions ?? []).includes(CONCENTRATION)) hits.forEach((h) => addNotice({ combatantId: c.id, name: c.name, dc: concentrationDc(h) }))
        summary.push(`${c.name} −${r.shots.total}${hits.length > 1 ? ` (${hits.join('+')})` : ''}`)
      } else if (total > 0) {
        const { patch, concentrationDc } = damagePatch(c, total, r.outcome.status === 'crit')
        api.update.mutate({ id: c.id, body: patch })
        if (concentrationDc !== null) addNotice({ combatantId: c.id, name: c.name, dc: concentrationDc })
        summary.push(`${c.name} −${total}`)
      } else summary.push(`${c.name} 0`)
    }
    // Zustände setzen (vorgeschlagen aus dem Text, je Ziel bestätigt)
    for (const r of rows) {
      if (r.rider?.status === 'saved') summary.push(`${r.t.name} widersteht (${r.rider.total})`)
      const add = r.conds.filter((x) => !(r.t.conditions ?? []).includes(x))
      // Rettungswurf im Treffer misslungen: dessen Zustände mit eigener Dauer (aus dem Misserfolgstext)
      const riderAdd = (r.rider?.selected ?? []).filter((x) => !(r.t.conditions ?? []).includes(x) && !add.includes(x))
      if (!add.length && !riderAdd.length) continue
      const prevConds = r.t.conditions ?? []
      const prevEffects = r.t.effects ?? []
      const riderEffects =
        r.rider && riderAdd.length
          ? effectsFor({
              label: action.name,
              conditions: riderAdd,
              text: r.rider.rider.failText,
              save: { ability: r.rider.rider.ability, dc: r.rider.rider.dc },
              concentration: false,
              source: actor.id,
              target: r.t.id,
              ...timing,
            })
          : []
      const mainEffects = !add.length ? [] : effectsFor({
        label: action.name,
        conditions: add,
        text: effectText,
        spellDuration,
        save: { ability: action.saveAbility, dc: action.saveDc },
        concentration: action.concentration,
        source: actor.id,
        target: r.t.id,
        ...timing,
      })
      const effects = [...mainEffects, ...riderEffects]
      api.update.mutate({ id: r.t.id, body: { conditions: [...prevConds, ...add, ...riderAdd], ...(effects.length ? { effects: [...prevEffects, ...effects] } : {}) } })
      undoExtra.push(() => api.update.mutate({ id: r.t.id, body: { conditions: prevConds, effects: prevEffects } }))
      summary.push(`${r.t.name}: ${[...add, ...riderAdd].map(conditionLabel).join(', ')}${effects[0]?.until ? ` (${untilText(effects[0].until, (id) => combat.combatants.find((c) => c.id === id)?.name ?? '?')})` : ''}`)
    }
    toast(`${action.name}: ${summary.join(', ') || 'gewirkt'}`, {
      label: 'Rückgängig',
      run: () => {
        before.forEach((b) => api.update.mutate({ id: b.id, body: b.patch }))
        undoExtra.forEach((f) => f())
      },
    })
    onDone()
  }

  const others = combat.combatants.filter((c) => c.id !== actorId || action.kind === 'heal')
  const npcSaveTargets = rows.filter((r) => r.t.kind !== 'pc')

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted">
          {KIND_LABEL[action.kind]}
          {action.kind === 'attack' && action.toHit != null && ` ${formatBonus(action.toHit)}`}
          {action.kind === 'save' && ` · SG ${action.saveDc} ${abilityShort(action.saveAbility)}${action.halfOnSave ? ' · halber Schaden bei Erfolg' : ''}`}
          {action.range && ` · ${action.range}`}
          {action.area && ` · Bereich ${action.area.size_m} m`}
        </span>
        {!rolled && (
          <div className="ml-auto flex overflow-hidden rounded-md border border-border" role="radiogroup" aria-label="Wurfmodus">
            {(['normal', 'advantage', 'disadvantage'] as const).map((m) => (
              <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn('px-2 py-0.5', mode === m ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}>
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        )}
      </div>

      {spellLevel > 0 && slotSheet && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-1">
            Zauberplatz
            <select
              aria-label="Zauberplatz"
              value={slot.kind === 'none' ? 'none' : `${slot.kind}:${slot.level}`}
              onChange={(e) => {
                const [kind, lvl] = e.target.value.split(':')
                setSlot(kind === 'none' ? { kind: 'none' } : { kind: kind as 'slot' | 'pact', level: Number(lvl) })
              }}
              className={cn('rounded border bg-panel px-1 py-0.5', slotFree ? 'border-border' : 'border-danger')}
            >
              {slotOpts.map((o) => (
                <option key={`${o.choice.kind}:${o.choice.kind === 'none' ? 0 : o.choice.level}`} value={`${o.choice.kind}:${o.choice.kind === 'none' ? 0 : o.choice.level}`}>
                  {o.choice.kind === 'pact' ? 'Pakt ' : ''}Grad {o.choice.kind === 'none' ? '' : o.choice.level} ({o.free}/{o.max} frei)
                </option>
              ))}
              <option value="none">ohne Platz (Ritual, Gegenstand …)</option>
            </select>
          </label>
          {!slotFree && <span className="font-semibold text-danger">kein Platz mehr frei</span>}
          {extraLevels > 0 && upcast?.perLevel && (
            <span className="text-accent" data-testid="upcast">
              hochgestuft: +{extraLevels} × {upcast.perLevel} → {action.parts[0]?.dice}
            </span>
          )}
          {extraLevels > 0 && multi && multi.perLevel > 0 && (
            <span className="text-accent" data-testid="upcast">
              hochgestuft: {shotCount} {plural(multi.noun, shotCount)}
            </span>
          )}
          {extraLevels > 0 && upcast && !upcast.perLevel && !multi && (
            <span className="text-muted" title={upcast.note}>
              höherer Grad: {upcast.note}
            </span>
          )}
        </div>
      )}
      {baseAction.uses && exhausted && (
        <p className="text-xs font-semibold text-danger">
          {baseAction.uses.kind === 'per_day' ? `Schon ${used}× genutzt (${baseAction.uses.max}/Tag).` : 'Noch nicht wieder aufgeladen.'} Anwenden zählt trotzdem weiter.
        </p>
      )}
      {action.kind === 'utility' && (
        <p className="text-xs text-muted">Ohne Wurf und Schaden: „Anwenden“ verbraucht Platz bzw. Nutzung und setzt Konzentration. Ziele sind optional.</p>
      )}

      <div>
        <div className="mb-1 flex items-center gap-1 text-xs text-muted">
          <Crosshair className="size-3.5" /> Ziele – hier oder in der Liste mit <Crosshair className="inline size-3" /> wählen
        </div>
        {action.area && (
          <p className="mb-1 text-xs text-muted" data-testid="area-hint">
            Flächenwirkung: Auf der Kampfkarte folgt der Bereich der Maus{action.range && !/^\s*(selbst|self)/i.test(action.range) ? ` (Reichweite ${action.range})` : ''} – Klick setzt ihn, alle Figuren darin werden Ziele (hier abwählbar).
          </p>
        )}
        {chain && (
          <p className={cn('mb-1 text-xs text-muted', chainJumps > chain.count && 'font-semibold text-danger')} data-testid="chain-hint">
            {chainFirst
              ? `Springt von ${chainFirst.name} auf bis zu ${chain.count} weitere Ziele im Umkreis von ${formatMeters(chain.radius_m)} (${chainJumps} gewählt${chainJumps > chain.count ? ' – zu viele' : ''}). Vorschlag: Gegner zuerst, die nächsten; anpassbar.`
              : `Erstes Ziel wählen – die Blitze springen dann auf bis zu ${chain.count} weitere Ziele im Umkreis von ${formatMeters(chain.radius_m)}.`}
          </p>
        )}
        <div className="flex flex-wrap gap-1" role="group" aria-label="Ziele wählen">
          {others.map((c) => {
            const on = targets.some((t) => t.id === c.id)
            return (
              <button
                key={c.id}
                aria-pressed={on}
                onClick={() => onToggleTarget(c.id)}
                className={cn('rounded-full border px-2 py-0.5 text-xs', on ? 'border-danger bg-danger/15 font-semibold' : 'border-border hover:bg-panel-2')}
              >
                {c.name}
              </button>
            )
          })}
        </div>
      </div>

      {rows.length > 0 && (
        <div className="space-y-1 text-xs" role="list" aria-label="Würfe je Ziel">
          {multi ? (
            <div className={cn('flex flex-wrap items-center gap-2', assigned !== shotCount ? 'font-semibold text-danger' : 'text-muted')} data-testid="allocation">
              {shotCount} {plural(multi.noun, shotCount)} verteilen: {assigned} von {shotCount} vergeben
              {action.kind === 'attack' ? ' · je ein Angriffswurf' : ' · treffen automatisch'} · Schaden je {multi.noun} einzeln
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                onClick={() =>
                  setShotInputs((cur) => {
                    const next = { ...cur }
                    const dice = action.parts[0] ? splitDice(action.parts[0].dice).dice : ''
                    for (const id of targetIds)
                      for (let i = 0; i < (allocation[id] ?? 0); i++) {
                        const key = `${id}:${i}`
                        const si = next[key] ?? emptyShot()
                        next[key] = {
                          d20: action.kind === 'attack' && !si.d20[0] ? [rollDie('1W20'), twoDice ? rollDie('1W20') : ''] : si.d20,
                          dmg: si.dmg || (dice ? rollDie(dice) : ''),
                          crit: si.crit || (dice ? rollDie(dice) : ''),
                        }
                      }
                    return next
                  })
                }
              >
                <Dices className="size-4" /> Fehlende würfeln
              </Button>
            </div>
          ) : (
            <div className="text-muted">{rolled ? '' : action.kind === 'attack' ? 'Angriffswurf (W20) je Ziel' : 'Rettungswurf des Ziels (W20)'}</div>
          )}
            {rows.map(({ t, defense, inp, outcome, saveBonus, distance, cover, autoCover, shots, conds, actionConds, rider, tooBig }) => (
              <div role="listitem" key={t.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-border py-1.5" data-testid={`target-${t.id}`}>
                <div className="min-w-32 flex-1">
                  <div className="font-semibold">{t.name}</div>
                  {multi && (
                    <div className="mt-0.5 flex items-center gap-1" role="group" aria-label={`${plural(multi.noun, 2)} auf ${t.name}`}>
                      <button aria-label={`ein ${multi.noun} weniger auf ${t.name}`} onClick={() => setAlloc(t.id, (allocation[t.id] ?? 0) - 1)} className="rounded border border-border px-1.5 leading-5 hover:bg-panel-2">
                        −
                      </button>
                      <span className="w-5 text-center font-semibold tabular-nums" data-testid="alloc">
                        {allocation[t.id] ?? 0}
                      </span>
                      <button aria-label={`ein ${multi.noun} mehr auf ${t.name}`} onClick={() => setAlloc(t.id, (allocation[t.id] ?? 0) + 1)} className="rounded border border-border px-1.5 leading-5 hover:bg-panel-2">
                        +
                      </button>
                      <span className="text-muted">{plural(multi.noun, allocation[t.id] ?? 0)}</span>
                    </div>
                  )}
                  {chain && chainFirst && t.id !== chainFirst.id ? (
                    <div className={cn('text-muted', edgeMeters(chainFirst, t) > chain.radius_m + 0.01 && 'font-semibold text-danger')} data-testid="jump">
                      Sprung von {chainFirst.name}: {Number.isFinite(edgeMeters(chainFirst, t)) ? formatMeters(edgeMeters(chainFirst, t)) : '?'}
                      {edgeMeters(chainFirst, t) > chain.radius_m + 0.01 && Number.isFinite(edgeMeters(chainFirst, t)) && ` – weiter als ${formatMeters(chain.radius_m)}`}
                    </div>
                  ) : distance !== null && t.id !== actorId && (
                    <div
                      className={cn('text-muted', range && distance > (range.long ?? range.normal) && 'font-semibold text-danger', range?.long && distance > range.normal && distance <= range.long && 'text-amber-700 dark:text-amber-400')}
                      data-testid="distance"
                    >
                      {formatMeters(distance)}
                      {(t.level ?? 0) !== (actor.level ?? 0) && ` · ${levelLabel(t.level ?? 0)}`}
                      {range && distance > (range.long ?? range.normal) && ' – außer Reichweite'}
                      {range?.long && distance > range.normal && distance <= range.long && ' – große Entfernung (Nachteil)'}
                    </div>
                  )}
                  {(!!coverFor || cover !== 'none') && t.id !== actorId && (action.kind === 'attack' || (action.kind === 'save' && action.saveAbility === 'dex')) && (
                    <label className={cn('flex items-center gap-1', cover !== 'none' && 'font-semibold text-amber-700 dark:text-amber-400')}>
                      Deckung
                      <select
                        aria-label={`Deckung ${t.name}`}
                        value={cover}
                        onChange={(e) => setInput(t.id, { cover: e.target.value as CoverLevel })}
                        className="rounded border border-border bg-panel px-0.5"
                      >
                        {(['none', 'half', 'three_quarters', 'total'] as const).map((c) => (
                          <option key={c} value={c}>
                            {COVER_SHORT[c]}
                            {c === autoCover ? ' (Karte)' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {cover === 'total' && <div className="text-danger">{(t.level ?? 0) !== (actor.level ?? 0) && autoCover === 'total' ? 'kein Blick (anderes Stockwerk)' : 'nicht direkt angreifbar'}</div>}
                  {action.kind === 'attack' && (
                    <div className="text-muted">
                      RK {defense.ac ?? '?'}
                      {defense.ac != null && action.toHit != null && (
                        <b className="ml-1 text-fg" data-testid="needed">
                          Treffer ab {attackNeeded(action.toHit, defense.ac)}
                        </b>
                      )}
                    </div>
                  )}
                  {action.kind === 'save' && (
                    <div className="text-muted">
                      {abilityShort(action.saveAbility)}-RW {saveBonus != null ? formatBonus(saveBonus) : '?'}
                      {action.saveDc != null && (
                        <b className="ml-1 text-fg" data-testid="needed">
                          geschafft ab {saveNeeded(saveBonus ?? 0, action.saveDc)}
                        </b>
                      )}
                      {t.kind === 'pc' && <span className="ml-1">(Spieler würfelt)</span>}
                    </div>
                  )}
                </div>
                {!rolled && !multi && (
                  <div>
                    <div className="flex items-center gap-1">
                      {(twoDice ? [0, 1] : [0]).map((i) => (
                        <input
                          key={i}
                          aria-label={`W20 ${t.name}${twoDice ? ` (${i + 1})` : ''}`}
                          inputMode="numeric"
                          value={inp.d20[i]}
                          onChange={(e) => {
                            const v = e.target.value.replace(/\D/g, '').slice(0, 2)
                            const d20 = [...inp.d20] as [string, string]
                            d20[i] = v
                            setInput(t.id, { d20 })
                          }}
                          className="h-7 w-11 rounded border border-border bg-panel text-center tabular-nums"
                          placeholder="W20"
                        />
                      ))}
                      <button
                        aria-label={`W20 für ${t.name} würfeln`}
                        title="App würfelt"
                        onClick={() => setInput(t.id, { d20: [rollDie('1W20'), twoDice ? rollDie('1W20') : ''] })}
                        className="text-muted hover:text-fg"
                      >
                        <Dices className="size-4" />
                      </button>
                    </div>
                  </div>
                )}
                <div className="min-w-36 flex-1">
                  {shots && multi ? (
                    <ShotList
                      target={t}
                      action={action}
                      noun={multi.noun}
                      shots={shots}
                      twoDice={twoDice}
                      input={(i) => shotInput(`${t.id}:${i}`)}
                      onInput={(i, patch) => setShotInput(`${t.id}:${i}`, patch)}
                    />
                  ) : (
                    <>
                      <Status outcome={outcome} />
                      {outcome.note && <div className="text-muted">{outcome.note}</div>}
                    </>
                  )}
                  {outcome.status !== 'pending' && (
                    <ConditionChips
                      target={t.name}
                      conditions={actionConds}
                      selected={conds}
                      immune={defense.conditionImmunities ?? []}
                      tooBig={tooBig}
                      present={t.conditions ?? []}
                      onToggle={(id) =>
                        setCondToggle((s) => {
                          const cur = s[t.id] ?? []
                          return { ...s, [t.id]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }
                        })
                      }
                    />
                  )}
                  {rider && (
                    <RiderSave
                      target={t.name}
                      state={rider}
                      value={inp.rider ?? ''}
                      onValue={(v) => setInput(t.id, { rider: v })}
                      immune={defense.conditionImmunities ?? []}
                      tooBig={tooBig}
                      present={t.conditions ?? []}
                      byPlayer={t.kind === 'pc'}
                      dmg={inp.riderDmg}
                      onDmg={(i, v) => {
                        const next = [...(inp.riderDmg ?? [])]
                        next[i] = v
                        setInput(t.id, { riderDmg: next })
                      }}
                      onToggle={(id) =>
                        setCondToggle((s) => {
                          const cur = s[t.id] ?? []
                          return { ...s, [t.id]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }
                        })
                      }
                    />
                  )}
                  {action.kind !== 'heal' &&
                    [...new Set(action.parts.map((p) => p.type).filter((x): x is DamageType => !!x))].map((type) => {
                      const auto = adjustFor(type, defense)
                      const value = inp.adjust[type] ?? auto
                      return (
                        <label key={type} className={cn('mt-0.5 flex items-center gap-1', value !== 'normal' && 'font-semibold text-amber-700 dark:text-amber-400')}>
                          {damageLabel(type)}:
                          <select
                            aria-label={`${damageLabel(type)} bei ${t.name}`}
                            value={value}
                            onChange={(e) => setInput(t.id, { adjust: { ...inp.adjust, [type]: e.target.value as DamageAdjust } })}
                            className="rounded border border-border bg-panel px-0.5"
                          >
                            {(['normal', 'resistant', 'immune', 'vulnerable'] as const).map((a) => (
                              <option key={a} value={a}>
                                {ADJUST_LABEL[a]}
                                {a === auto && a !== 'normal' ? ' (laut Werten)' : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                      )
                    })}
                </div>
                <div className="ml-auto min-w-12 text-right text-sm font-semibold tabular-nums" data-testid="total">
                  {shots
                    ? shots.pending
                      ? '–'
                      : shots.total > 0
                        ? `−${shots.total}`
                        : '0'
                    : outcome.status === 'pending'
                      ? '–'
                      : action.kind === 'heal'
                        ? `+${outcome.total}`
                        : outcome.total > 0
                          ? `−${outcome.total}`
                          : '0'}
                  {outcome.parts.length > 1 && <div className="text-[10px] font-normal text-muted">{outcome.parts.map((p) => `${p.final} ${damageLabel(p.type)}`).join(' + ')}</div>}
                </div>
              </div>
            ))}
        </div>
      )}
      {action.kind === 'save' && npcSaveTargets.length > 0 && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            setInputs((s) => {
              const next = { ...s }
              for (const r of npcSaveTargets) next[r.t.id] = { ...(s[r.t.id] ?? emptyTarget()), d20: [rollDie('1W20'), twoDice ? rollDie('1W20') : ''] }
              return next
            })
          }
        >
          <Dices className="size-4" /> Rettungswürfe der NPCs würfeln
        </Button>
      )}

      {action.parts.length > 0 && rows.length > 0 && !multi && (
        <div className="space-y-1.5 rounded-md border border-border p-2">
          <div className="text-xs text-muted">{action.kind === 'heal' ? 'Heilung' : 'Schaden'} – einmal würfeln, gilt für alle Ziele. Augen eintragen (z. B. „4+6“), Boni rechnet die App.</div>
          {action.parts.map((p, i) => {
            const { dice, bonus } = splitDice(p.dice)
            return (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="w-40 text-xs">
                  <b>{dice || '–'}</b>
                  {bonus ? ` ${formatBonus(bonus)}` : ''} {damageLabel(p.type)}
                </span>
                <input
                  aria-label={`Würfelaugen ${dice} ${damageLabel(p.type)}`.trim()}
                  value={dmg[i]}
                  onChange={(e) => setDmg((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
                  placeholder={dice ? `Augen ${dice}` : '0'}
                  className={cn('h-7 w-24 rounded border bg-panel px-2 tabular-nums', dmg[i] && parseRolled(dmg[i]) === null ? 'border-danger' : 'border-border')}
                />
                <button aria-label={`${dice} würfeln`} title="App würfelt" onClick={() => setDmg((s) => s.map((x, j) => (j === i ? rollDiceOnly(p.dice) : x)))} className="text-muted hover:text-fg">
                  <Dices className="size-4" />
                </button>
                {anyCrit && dice && (
                  <>
                    <span className="text-xs font-semibold text-danger">Krit: zusätzlich {dice}</span>
                    <input
                      aria-label={`Krit-Würfelaugen ${dice}`}
                      value={critDmg[i]}
                      onChange={(e) => setCritDmg((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
                      placeholder={`Augen ${dice}`}
                      className="h-7 w-24 rounded border border-danger/60 bg-panel px-2 tabular-nums"
                    />
                    <button aria-label={`Krit ${dice} würfeln`} onClick={() => setCritDmg((s) => s.map((x, j) => (j === i ? rollDiceOnly(p.dice) : x)))} className="text-muted hover:text-fg">
                      <Dices className="size-4" />
                    </button>
                    <span className="text-[10px] text-muted">({damageDice(p.dice, true)} insgesamt)</span>
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <span className="text-xs text-muted">
          {action.kind === 'utility' ? 'Bereit.' : rows.length === 0 ? 'Noch kein Ziel gewählt.' : !ready ? 'Würfe eintragen, dann anwenden.' : `${rows.length} Ziel${rows.length > 1 ? 'e' : ''} bereit.`}
        </span>
        <Button size="sm" variant="primary" className="ml-auto" disabled={!ready} onClick={apply}>
          Anwenden
        </Button>
      </div>
    </div>
  )
}


function UsesBadge({ uses, used }: { uses: NonNullable<CombatAction['uses']>; used: number }) {
  const empty = uses.kind === 'per_day' ? used >= uses.max : used >= 1
  return (
    <span className={cn('ml-1 rounded px-1 text-[10px] font-semibold', empty ? 'bg-danger/20 text-danger' : 'bg-panel-2')} data-testid="uses">
      {uses.kind === 'per_day' ? `${Math.max(0, uses.max - used)}/${uses.max} Tag` : empty ? 'leer' : 'bereit'}
    </span>
  )
}

/** Ressourcen des Handelnden: Zauberplätze, Paktmagie und Ressourcen vom Bogen; Aufladen bei NPCs. */
function ResourceStrip({ actor, ents, actions, combat }: { actor: Combatant; ents: CombatEntities; actions: CombatAction[]; combat: Combat }) {
  const api = useCombatActions(combat.campaign_id, combat.id)
  const patchPc = usePatchPc()
  const toast = useToasts((s) => s.show)
  const pc = actor.pc_id ? ents.pcs.get(actor.pc_id) : undefined
  const sheet = (pc?.sheet ?? null) as Sheet | null
  const recharge = actions.filter((a) => a.uses?.kind === 'recharge' && (actor.resources_used?.[a.name] ?? 0) >= 1)
  const slots = (sheet?.slots ?? []).map((s, i) => ({ level: i + 1, max: s.max ?? 0, used: s.used ?? 0 })).filter((s) => s.max > 0)
  // NPC-Zauberplätze (ältere Stat-Blöcke): Pools aus den Zauber-Aktionen
  if (!pc) {
    const pools = new Map<number, number>()
    actions.forEach((a) => a.slotPool?.forEach((p) => pools.set(p.level, p.max)))
    for (const [level, max] of [...pools].sort((a, b) => a[0] - b[0])) slots.push({ level, max, used: actor.resources_used?.[npcSlotKey(level)] ?? 0 })
  }
  const resources = (sheet?.resources ?? []).filter((r) => (r.max ?? 0) > 0)
  if (!slots.length && !sheet?.pact?.max && !resources.length && !recharge.length) return null
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-label="Ressourcen" data-testid="resources">
      {slots.length > 0 && (
        <span title="Zauberplätze frei/gesamt – Verbrauch beim Anwenden eines Zaubers">
          Plätze{' '}
          {slots.map((s) => (
            <span key={s.level} className={cn('mr-1 tabular-nums', s.used >= s.max && 'text-muted line-through')}>
              {s.level}:{s.max - s.used}/{s.max}
            </span>
          ))}
        </span>
      )}
      {sheet?.pact && (sheet.pact.max ?? 0) > 0 && (
        <span className="tabular-nums">
          Pakt G{sheet.pact.level}: {(sheet.pact.max ?? 0) - (sheet.pact.used ?? 0)}/{sheet.pact.max}
        </span>
      )}
      {pc &&
        sheet &&
        resources.map((r) => {
          const left = (r.max ?? 0) - (r.used ?? 0)
          return (
            <button
              key={r.id}
              disabled={left <= 0}
              onClick={() => patchPc.mutate({ id: pc.id, body: { sheet: { ...sheet, resources: (sheet.resources ?? []).map((x) => (x.id === r.id ? { ...x, used: (x.used ?? 0) + 1 } : x)) } } })}
              className="rounded border border-border px-1.5 py-0.5 hover:bg-panel-2 disabled:opacity-40"
              title={`${r.name}: eine Nutzung verbrauchen`}
            >
              {r.name} {left}/{r.max} −1
            </button>
          )
        })}
      {recharge.map((a) => (
        <button
          key={a.id}
          className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 hover:bg-panel-2"
          title={`Aufladen: W6, ab ${a.uses?.kind === 'recharge' ? a.uses.min : 6} wieder bereit (zu Beginn des Zugs)`}
          onClick={() => {
            const r = roll('1W6').total
            const min = a.uses?.kind === 'recharge' ? a.uses.min : 6
            if (r >= min) api.update.mutate({ id: actor.id, body: { resources_used: { ...(actor.resources_used ?? {}), [a.name]: 0 } } })
            toast(`${a.name}: W6 = ${r} → ${r >= min ? 'wieder bereit' : 'noch nicht'}`)
          }}
        >
          <Dices className="size-3.5" /> {a.name} aufladen
        </button>
      ))}
    </div>
  )
}

/** Würfe je Geschoss/Strahl auf ein Ziel: W20 (bei Strahlen), Schaden, bei Krit Zusatzwürfel. */
function ShotList({
  target,
  action,
  noun,
  shots,
  twoDice,
  input,
  onInput,
}: {
  target: Combatant
  action: CombatAction
  noun: string
  shots: ReturnType<typeof resolveShots>
  twoDice: boolean
  input: (i: number) => ShotInput
  onInput: (i: number, patch: Partial<ShotInput>) => void
}) {
  const part = action.parts[0]
  const { dice, bonus } = part ? splitDice(part.dice) : { dice: '', bonus: 0 }
  if (!shots.shots.length) return <span className="text-muted">kein {noun}</span>
  return (
    <ol className="space-y-1" aria-label={`${noun}-Würfe auf ${target.name}`}>
      {shots.shots.map((o, i) => {
        const si = input(i)
        const label = `${noun} ${i + 1} ${target.name}`
        const hit = o.status === 'hit' || o.status === 'crit' || o.status === 'auto'
        return (
          <li key={i} className="flex flex-wrap items-center gap-1" data-testid={`shot-${target.id}-${i}`}>
            <span className="w-4 text-right text-muted" title={`${noun} ${i + 1}`}>
              {i + 1}.
            </span>
            {action.kind === 'attack' &&
              (twoDice ? [0, 1] : [0]).map((k) => (
                <input
                  key={k}
                  aria-label={`W20 ${label}${twoDice ? ` (${k + 1})` : ''}`}
                  inputMode="numeric"
                  value={si.d20[k]}
                  placeholder="W20"
                  onChange={(e) => {
                    const d20 = [...si.d20] as [string, string]
                    d20[k] = e.target.value.replace(/\D/g, '').slice(0, 2)
                    onInput(i, { d20 })
                  }}
                  className="h-7 w-11 rounded border border-border bg-panel text-center tabular-nums"
                />
              ))}
            {action.kind === 'attack' && <Status outcome={o} />}
            {(hit || action.kind !== 'attack') && dice && (
              <>
                <input
                  aria-label={`Schaden ${label}`}
                  value={si.dmg}
                  placeholder={dice}
                  onChange={(e) => onInput(i, { dmg: e.target.value })}
                  className={cn('h-7 w-11 rounded border bg-panel px-1 tabular-nums', si.dmg && parseRolled(si.dmg) === null ? 'border-danger' : 'border-border')}
                  title={`Augen ${dice}${bonus ? `, ${formatBonus(bonus)} rechnet die App` : ''}`}
                />
                {bonus ? <span className="text-muted">{formatBonus(bonus)}</span> : null}
                <button aria-label={`Schaden ${label} würfeln`} title="App würfelt" onClick={() => onInput(i, { dmg: rollDie(dice) })} className="text-muted hover:text-fg">
                  <Dices className="size-3.5" />
                </button>
              </>
            )}
            {o.status === 'crit' && dice && (
              <input
                aria-label={`Krit ${label}`}
                value={si.crit}
                placeholder={`+${dice}`}
                onChange={(e) => onInput(i, { crit: e.target.value })}
                className="h-7 w-11 rounded border border-danger/60 bg-panel px-1 tabular-nums"
                title="Krit: zusätzliche Würfel"
              />
            )}
            <span className="ml-auto font-semibold tabular-nums" data-testid="shot-total">
              {o.status === 'pending' ? '' : o.total > 0 ? `−${o.total}` : action.kind === 'attack' && !hit ? '' : '0'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
