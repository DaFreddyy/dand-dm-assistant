import { Dices } from 'lucide-react'
import { useState } from 'react'
import { type Combat, type Combatant, type CombatantPatch, useCombatActions } from '@/api/combat'
import { Button } from '@/components/ui'
import {
  COVER_BONUS,
  type CombatAction,
  type CoverLevel,
  type RiderState,
  type RollMode,
  attackNeeded,
  keptD20,
  parseRolled,
  resolveTarget,
  saveNeeded,
  splitDice,
  riderState,
  withCover,
} from '@/lib/actions'
import { damageLabel } from '@/lib/character'
import { CONCENTRATION, concentrationDc, damagePatch } from '@/lib/combatRules'
import { roll } from '@/lib/dice'
import { ABILITIES, formatBonus } from '@/lib/dnd'
import { conditionLabel, defaultConditions, sizeAllows, sizeLimitText, triggersConditions } from '@/lib/conditions'
import { type Effect, effectsFor } from '@/lib/durations'
import { cn } from '@/lib/utils'
import { useCombatNotices } from '@/stores/combatNotices'
import { useToasts } from '@/stores/toast'
import type { CoverFn } from './ActionPanel'
import { ConditionChips } from './ConditionChips'
import { RiderSave } from './RiderSave'
import { Status } from './Status'
import { type CombatEntities, defenseFor } from './useCombatEntities'

type Step = { actionId: string; targetId: number | null; d20: [string, string]; dmg: string[]; crit: string[]; rider?: string; riderDmg?: string[] }
const MODE_LABEL: Record<RollMode, string> = { normal: 'normal', advantage: 'Vorteil', disadvantage: 'Nachteil' }
const abilityShort = (k: string | null) => ABILITIES.find((a) => a.key === k)?.short ?? ''
const rollDie = (expr: string) => String(roll(expr).total)

/**
 * Mehrfachangriff: jede Teilaktion eine Zeile – Aktion umstellbar („… oder …“, „kann einen Angriff
 * ersetzen“), eigenes Ziel, eigener W20 und eigener Schaden. Treffer auf dasselbe Ziel werden beim
 * Anwenden zusammengezählt; Konzentrationsproben gibt es je Treffer.
 */
export function MultiattackResolver({
  combat,
  ents,
  action,
  actions,
  targets,
  onToggleTarget,
  actor,
  coverFor,
  onDone,
}: {
  combat: Combat
  ents: CombatEntities
  action: CombatAction
  actions: CombatAction[]
  targets: Combatant[]
  onToggleTarget: (id: number) => void
  actor: Combatant
  coverFor?: CoverFn
  onDone: () => void
}) {
  const api = useCombatActions(combat.campaign_id, combat.id)
  const addNotice = useCombatNotices((s) => s.add)
  const toast = useToasts((s) => s.show)
  const [mode, setMode] = useState<RollMode>('normal')
  const choices = actions.filter((a) => a.kind === 'attack' || a.kind === 'save' || a.kind === 'auto')
  const byId = (id: string) => choices.find((a) => a.id === id) ?? null
  const [steps, setSteps] = useState<Step[]>(() =>
    (action.steps ?? []).map((id) => ({ actionId: id, targetId: null, d20: ['', ''], dmg: (byId(id)?.parts ?? []).map(() => ''), crit: (byId(id)?.parts ?? []).map(() => '') })),
  )
  const [condToggle, setCondToggle] = useState<Record<number, string[]>>({})
  const setStep = (i: number, patch: Partial<Step>) => setSteps((s) => s.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const twoDice = mode !== 'normal'
  const targetIds = targets.map((t) => t.id)

  const rows = steps.map((st, i) => {
    const sub = byId(st.actionId)
    const targetId = st.targetId !== null && targetIds.includes(st.targetId) ? st.targetId : (targetIds[0] ?? null)
    const target = targets.find((t) => t.id === targetId) ?? null
    if (!sub || !target) return { i, st, sub, target, outcome: null, cover: 'none' as CoverLevel, saveBonus: null as number | null, ac: null as number | null, conds: [] as string[], immune: [] as string[], rider: null as RiderState | null }
    const cover: CoverLevel = sub.kind === 'attack' && coverFor && target.id !== actor.id ? (coverFor(actor, target) ?? 'none') : 'none'
    const defense = withCover(defenseFor(target, ents), cover)
    const d20 = keptD20(st.d20.map((v) => (v ? Number(v) : null)), mode)
    const base = resolveTarget({ action: sub, defense, d20, rolls: sub.parts.map((part, k) => ({ part, rolled: parseRolled(st.dmg[k]) })) })
    const outcome =
      base.status === 'crit'
        ? resolveTarget({ action: sub, defense, d20, rolls: sub.parts.map((part, k) => ({ part, rolled: (parseRolled(st.dmg[k]) ?? 0) + (parseRolled(st.crit[k]) ?? 0) })) })
        : base
    const saveBonus = sub.saveAbility ? defense.saves[sub.saveAbility] : null
    const immune = defense.conditionImmunities ?? []
    // Größenbedingung („höchstens Groß“): zu große Ziele bekommen die Zustände nicht vorgeschlagen
    const tooBig = sub.sizeLimit && !sizeAllows(sub.sizeLimit, target.size, actor.size) ? sizeLimitText(sub.sizeLimit) : null
    const blocked = tooBig ? [...immune, ...(sub.conditions ?? []), ...(sub.rider?.conditions ?? [])] : immune
    const auto = defaultConditions(sub.conditions ?? [], outcome.status !== 'pending' && triggersConditions(outcome.status), blocked, target.conditions ?? [])
    const toggled = condToggle[i] ?? []
    const conds = (sub.conditions ?? []).filter((c) => auto.includes(c) !== toggled.includes(c))
    const rider = riderState(
      sub.rider,
      outcome.status === 'hit' || outcome.status === 'crit',
      st.rider ? Number(st.rider) : null,
      tooBig ? { ...defense, conditionImmunities: blocked } : defense,
      target.conditions ?? [],
      toggled,
      (st.riderDmg ?? []).map((v) => parseRolled(v)),
    )
    return { i, st, sub, target, outcome, cover, saveBonus, ac: defense.ac, conds, immune, rider, tooBig }
  })
  /** braucht diese Zeile noch Schadensaugen? (Treffer, misslungen, halb bei Erfolg, automatisch) */
  const needsDamage = (r: (typeof rows)[number]) =>
    !!r.outcome &&
    ['hit', 'crit', 'auto', 'failed'].concat(r.sub?.halfOnSave ? ['saved'] : []).includes(r.outcome.status) &&
    r.sub!.parts.some((_, k) => parseRolled(r.st.dmg[k]) === null)
  const ready = rows.length > 0 && rows.every((r) => r.outcome && r.outcome.status !== 'pending' && r.rider?.status !== 'pending' && !r.rider?.damage.pending && !needsDamage(r))

  function apply() {
    const byTarget = new Map<number, { c: Combatant; hits: number[]; crits: number }>()
    for (const r of rows) {
      if (!r.target || !r.outcome) continue
      const e = byTarget.get(r.target.id) ?? { c: r.target, hits: [], crits: 0 }
      const dealt = r.outcome.total + (r.rider?.damage.total ?? 0)
      if (dealt > 0) {
        e.hits.push(dealt)
        if (r.outcome.status === 'crit') e.crits++
      }
      byTarget.set(r.target.id, e)
    }
    const before: { id: number; patch: CombatantPatch }[] = []
    const summary: string[] = []
    for (const { c, hits, crits } of byTarget.values()) {
      const total = hits.reduce((a, b) => a + b, 0)
      if (!total) {
        summary.push(`${c.name} 0`)
        continue
      }
      before.push({ id: c.id, patch: { hp_current: c.hp_current, hp_temp: c.hp_temp, death_successes: c.death_successes, death_failures: c.death_failures } })
      const { patch } = damagePatch(c, total, false)
      if (patch.death_failures !== undefined && patch.death_failures < 3) patch.death_failures = Math.min(3, c.death_failures + hits.length + crits)
      api.update.mutate({ id: c.id, body: patch })
      if ((c.conditions ?? []).includes(CONCENTRATION)) hits.forEach((h) => addNotice({ combatantId: c.id, name: c.name, dc: concentrationDc(h) }))
      summary.push(`${c.name} −${total}${hits.length > 1 ? ` (${hits.join('+')})` : ''}`)
    }
    // Zustände je Ziel (aus allen Zeilen zusammen)
    const condUndo: (() => void)[] = []
    const condsByTarget = new Map<number, { c: Combatant; add: Set<string>; effects: Effect[] }>()
    const timing = { order: combat.combatants.map((c) => c.id), current: combat.current_id, round: combat.round }
    for (const r of rows) {
      // Rettungswurf im Treffer misslungen: dessen Zustände mit Dauer aus dem Misserfolgstext
      if (r.target && r.sub && r.rider?.selected.length) {
        const e = condsByTarget.get(r.target.id) ?? { c: r.target, add: new Set<string>(), effects: [] }
        const fresh = r.rider.selected.filter((x) => !(r.target!.conditions ?? []).includes(x) && !e.add.has(x))
        fresh.forEach((x) => e.add.add(x))
        e.effects.push(
          ...effectsFor({
            label: r.sub.name,
            conditions: fresh,
            text: r.rider.rider.failText,
            save: { ability: r.rider.rider.ability, dc: r.rider.rider.dc },
            concentration: false,
            source: actor.id,
            target: r.target.id,
            ...timing,
          }),
        )
        condsByTarget.set(r.target.id, e)
      }
      if (r.target && r.sub && r.conds.length) {
        const e = condsByTarget.get(r.target.id) ?? { c: r.target, add: new Set<string>(), effects: [] }
        const fresh = r.conds.filter((x) => !(r.target!.conditions ?? []).includes(x) && !e.add.has(x))
        fresh.forEach((x) => e.add.add(x))
        e.effects.push(
          ...effectsFor({
            label: r.sub.name,
            conditions: fresh,
            text: r.sub.description ?? '',
            save: { ability: r.sub.saveAbility, dc: r.sub.saveDc },
            concentration: false,
            source: actor.id,
            target: r.target.id,
            ...timing,
          }),
        )
        condsByTarget.set(r.target.id, e)
      }
    }
    for (const { c, add, effects } of condsByTarget.values()) {
      if (!add.size) continue
      const prev = c.conditions ?? []
      const prevEffects = c.effects ?? []
      api.update.mutate({ id: c.id, body: { conditions: [...prev, ...add], ...(effects.length ? { effects: [...prevEffects, ...effects] } : {}) } })
      condUndo.push(() => api.update.mutate({ id: c.id, body: { conditions: prev, effects: prevEffects } }))
      summary.push(`${c.name}: ${[...add].map(conditionLabel).join(', ')}`)
    }
    // begrenzte Teilfähigkeiten (z. B. „Aufladung“) mitzählen
    const used = { ...(actor.resources_used ?? {}) }
    let usedChanged = false
    for (const r of rows)
      if (r.sub?.uses) {
        used[r.sub.name] = (used[r.sub.name] ?? 0) + 1
        usedChanged = true
      }
    if (usedChanged) api.update.mutate({ id: actor.id, body: { resources_used: used } })
    const usedBefore = actor.resources_used ?? {}
    toast(`${action.name}: ${summary.join(', ')}`, {
      label: 'Rückgängig',
      run: () => {
        before.forEach((b) => api.update.mutate({ id: b.id, body: b.patch }))
        if (usedChanged) api.update.mutate({ id: actor.id, body: { resources_used: usedBefore } })
        condUndo.forEach((f) => f())
      },
    })
    onDone()
  }

  const others = combat.combatants.filter((c) => c.id !== actor.id)
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted">Jede Zeile ein eigener Angriff – Aktion und Ziel je Zeile umstellbar.</span>
        <div className="ml-auto flex overflow-hidden rounded-md border border-border" role="radiogroup" aria-label="Wurfmodus">
          {(['normal', 'advantage', 'disadvantage'] as const).map((m) => (
            <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn('px-2 py-0.5', mode === m ? 'bg-accent text-accent-fg' : 'hover:bg-panel-2')}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Ziele wählen">
        {others.map((c) => {
          const on = targetIds.includes(c.id)
          return (
            <button key={c.id} aria-pressed={on} onClick={() => onToggleTarget(c.id)} className={cn('rounded-full border px-2 py-0.5', on ? 'border-danger bg-danger/15 font-semibold' : 'border-border hover:bg-panel-2')}>
              {c.name}
            </button>
          )
        })}
      </div>
      {!targets.length && <p className="text-muted">Erst ein Ziel wählen (hier, in der Liste oder auf der Karte).</p>}
      <ol className="space-y-1.5" aria-label="Angriffe">
        {rows.map((r) => {
          const { i, st, sub, target, outcome } = r
          return (
            <li key={i} className="space-y-1 border-t border-border pt-1.5" data-testid={`step-${i}`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-4 text-right text-muted">{i + 1}.</span>
                <select
                  aria-label={`Aktion ${i + 1}`}
                  value={st.actionId}
                  onChange={(e) => {
                    const next = byId(e.target.value)
                    setStep(i, { actionId: e.target.value, d20: ['', ''], dmg: (next?.parts ?? []).map(() => ''), crit: (next?.parts ?? []).map(() => '') })
                  }}
                  className="max-w-40 rounded border border-border bg-panel px-1 py-0.5 font-semibold"
                >
                  {choices.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                {targets.length > 1 && (
                  <select
                    aria-label={`Ziel ${i + 1}`}
                    value={target?.id ?? ''}
                    onChange={(e) => setStep(i, { targetId: Number(e.target.value) })}
                    className="max-w-32 rounded border border-border bg-panel px-1 py-0.5"
                  >
                    {targets.map((t) => (
                      <option key={t.id} value={t.id}>
                        → {t.name}
                      </option>
                    ))}
                  </select>
                )}
                {targets.length === 1 && <span className="text-muted">→ {target?.name}</span>}
                <span className="ml-auto font-semibold tabular-nums" data-testid="step-total">
                  {!outcome || outcome.status === 'pending' ? '' : outcome.total > 0 ? `−${outcome.total}` : '0'}
                </span>
              </div>
              {sub && target && outcome && (
                <div className="flex flex-wrap items-center gap-1.5 pl-5">
                  {sub.kind === 'attack' && r.ac !== null && sub.toHit !== null && (
                    <span className="text-muted" data-testid="needed">
                      {formatBonus(sub.toHit)} · RK {r.ac}
                      {r.cover !== 'none' && ` (Deckung +${COVER_BONUS[r.cover]})`} · <b className="text-fg">Treffer ab {attackNeeded(sub.toHit, r.ac)}</b>
                    </span>
                  )}
                  {sub.kind === 'save' && sub.saveDc !== null && (
                    <span className="text-muted" data-testid="needed">
                      SG {sub.saveDc} {abilityShort(sub.saveAbility)} · <b className="text-fg">geschafft ab {saveNeeded(r.saveBonus ?? 0, sub.saveDc)}</b>
                    </span>
                  )}
                  {(sub.kind === 'attack' || sub.kind === 'save') &&
                    (twoDice ? [0, 1] : [0]).map((k) => (
                      <input
                        key={k}
                        aria-label={`W20 ${i + 1}${twoDice ? ` (${k + 1})` : ''}`}
                        inputMode="numeric"
                        value={st.d20[k]}
                        placeholder="W20"
                        onChange={(e) => {
                          const d20 = [...st.d20] as [string, string]
                          d20[k] = e.target.value.replace(/\D/g, '').slice(0, 2)
                          setStep(i, { d20 })
                        }}
                        className="h-7 w-11 rounded border border-border bg-panel text-center tabular-nums"
                      />
                    ))}
                  <Status outcome={outcome} />
                  {outcome.status !== 'pending' && (
                    <ConditionChips
                      target={target.name}
                      conditions={sub.conditions ?? []}
                      selected={r.conds}
                      immune={r.immune}
                      tooBig={r.tooBig}
                      present={target.conditions ?? []}
                      onToggle={(id) =>
                        setCondToggle((s) => {
                          const cur = s[i] ?? []
                          return { ...s, [i]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }
                        })
                      }
                    />
                  )}
                  {r.rider && (
                    <RiderSave
                      target={target.name}
                      state={r.rider}
                      value={st.rider ?? ''}
                      onValue={(v) => setStep(i, { rider: v })}
                      immune={r.immune}
                      tooBig={r.tooBig}
                      present={target.conditions ?? []}
                      byPlayer={target.kind === 'pc'}
                      dmg={st.riderDmg}
                      onDmg={(k, v) => {
                        const next = [...(st.riderDmg ?? [])]
                        next[k] = v
                        setStep(i, { riderDmg: next })
                      }}
                      onToggle={(id) =>
                        setCondToggle((s) => {
                          const cur = s[i] ?? []
                          return { ...s, [i]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] }
                        })
                      }
                    />
                  )}
                </div>
              )}
              {sub && outcome && ['hit', 'crit', 'auto', 'failed', ...(sub.halfOnSave ? ['saved'] : [])].includes(outcome.status) && (
                <div className="flex flex-wrap items-center gap-1.5 pl-5">
                  {sub.parts.map((p, k) => {
                    const { dice, bonus } = splitDice(p.dice)
                    return (
                      <span key={k} className="inline-flex items-center gap-1">
                        <input
                          aria-label={`Schaden ${i + 1}${sub.parts.length > 1 ? ` ${damageLabel(p.type)}` : ''}`}
                          value={st.dmg[k] ?? ''}
                          placeholder={dice}
                          onChange={(e) => setStep(i, { dmg: st.dmg.map((x, j) => (j === k ? e.target.value : x)) })}
                          className={cn('h-7 w-12 rounded border bg-panel px-1 tabular-nums', st.dmg[k] && parseRolled(st.dmg[k]) === null ? 'border-danger' : 'border-border')}
                          title={`Augen ${dice}${bonus ? `, ${formatBonus(bonus)} rechnet die App` : ''}`}
                        />
                        <span className="text-muted">
                          {bonus ? formatBonus(bonus) : ''} {damageLabel(p.type)}
                        </span>
                        {outcome.status === 'crit' && (
                          <input
                            aria-label={`Krit ${i + 1}${sub.parts.length > 1 ? ` ${damageLabel(p.type)}` : ''}`}
                            value={st.crit[k] ?? ''}
                            placeholder={`+${dice}`}
                            onChange={(e) => setStep(i, { crit: st.crit.map((x, j) => (j === k ? e.target.value : x)) })}
                            className="h-7 w-12 rounded border border-danger/60 bg-panel px-1 tabular-nums"
                          />
                        )}
                      </span>
                    )
                  })}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={!targets.length}
          onClick={() =>
            setSteps((cur) =>
              cur.map((st) => {
                const sub = byId(st.actionId)
                if (!sub) return st
                return {
                  ...st,
                  d20: (sub.kind === 'attack' || sub.kind === 'save') && !st.d20[0] ? [rollDie('1W20'), twoDice ? rollDie('1W20') : ''] : st.d20,
                  dmg: sub.parts.map((p, k) => st.dmg[k] || rollDie(splitDice(p.dice).dice || '0')),
                  crit: sub.parts.map((p, k) => st.crit[k] || rollDie(splitDice(p.dice).dice || '0')),
                }
              }),
            )
          }
        >
          <Dices className="size-4" /> Fehlende würfeln
        </Button>
        <span className="text-muted">{!targets.length ? '' : ready ? 'Bereit.' : 'Würfe eintragen, dann anwenden.'}</span>
        <Button size="sm" variant="primary" className="ml-auto" disabled={!ready} onClick={apply}>
          Anwenden
        </Button>
      </div>
    </div>
  )
}
