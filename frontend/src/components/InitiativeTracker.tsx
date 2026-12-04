import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Dices,
  Eye,
  EyeOff,
  Heart,
  Minus,
  MonitorUp,
  Plus,
  Shield,
  Square,
  Swords,
  Trash2,
  X,
  Zap,
} from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { type Combat, type Combatant, type CombatantPatch, useCombatActions } from '@/api/combat'
import { usePcs, useUpdateNpc } from '@/api/entities'
import { EnemyPicker } from '@/components/EnemyPicker'
import { ActionPanel, type CoverFn } from '@/components/combat/ActionPanel'
import { type CombatEntities, defenseFor, useCombatEntities } from '@/components/combat/useCombatEntities'
import { useActionDraft } from '@/stores/actionDraft'
import { Portrait } from '@/components/Portrait'
import { Button, Kbd } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { CONCENTRATION, DEATH_SAVE_RULE, damagePatch, deathSaveResult, deathState, isDying } from '@/lib/combatRules'
import { ABILITIES, type AbilityKey, applyHp, formatBonus } from '@/lib/dnd'
import { type Effect, untilText } from '@/lib/durations'
import { cn } from '@/lib/utils'
import { otherLang } from '@/rules/rulebook'
import { useRulebooks } from '@/rules/useRulebooks'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useCombatNotices } from '@/stores/combatNotices'
import { useDice } from '@/stores/dice'
import { useToasts } from '@/stores/toast'


/** Zustände (aus dem Regelwerk) + Konzentration, in der aktuellen Regelsprache */
function useConditionOptions() {
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)
  return useMemo(() => {
    const book = books[lang]
    const list = [...book.rules.values()]
      .filter((r) => r.kategorie === 'zustand' && !r.fallbackLang)
      .map((r) => ({ id: r.id, titel: r.titel }))
      .sort((a, b) => a.titel.localeCompare(b.titel, lang))
    const conc = book.rules.get(CONCENTRATION)
    return conc ? [{ id: conc.id, titel: conc.titel }, ...list] : list
  }, [books, lang])
}

function useRuleTitle() {
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)
  return (id: string) => books[lang].rules.get(id)?.titel ?? books[otherLang(lang)].rules.get(id)?.titel ?? id
}

/**
 * Initiative-Tracker im Sitzungsmodus. Tastatur: Alt+→ nächster Zug, Alt+← zurück;
 * im Initiativefeld springt Enter zum nächsten Teilnehmer.
 */
export function InitiativeTracker({
  combat,
  selectedId,
  onSelect,
  coverFor,
}: {
  combat: Combat
  /** Kampfkarte: Deckung zwischen zwei Figuren für das Aktionsfeld */
  coverFor?: CoverFn
  /** Kampfkarte: ausgewählte Figur hervorheben, Klick auf den Namen wählt aus */
  selectedId?: number | null
  onSelect?: (id: number) => void
}) {
  const cid = useApp((s) => s.campaignId)
  const actions = useCombatActions(cid, combat.id)
  const toast = useToasts((s) => s.show)
  const iniRefs = useRef(new Map<number, HTMLInputElement>())
  const [confirmEnd, setConfirmEnd] = useState(false)
  const started = combat.current_id !== null
  const missing = combat.combatants.filter((c) => c.initiative === null && c.kind !== 'pc').length

  useEffect(() => {
    if (selectedId == null) return
    document.querySelector(`[data-combatant-id="${selectedId}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId])

  // Zugwechsel: wer gerade fertig ist, wiederholt Rettungswürfe gegen Effekte („am Ende jedes seiner Züge“)
  const addSave = useCombatNotices((s) => s.addSave)
  const nextTurn = () => {
    const ended = combat.combatants.find((c) => c.id === combat.current_id)
    const pending = (ended?.effects ?? []).filter((e) => e.save)
    actions.next.mutate(undefined, {
      onSuccess: () =>
        pending.forEach((e) =>
          addSave({ combatantId: ended!.id, name: ended!.name, effectId: e.id, label: e.label, condition: e.condition ?? null, ability: e.save!.ability, dc: e.save!.dc }),
        ),
    })
  }
  useHotkey('alt+arrowright', nextTurn)
  useHotkey('alt+arrowleft', () => actions.prev.mutate(undefined))

  // Aktion mit Zielauswahl (Alt+A: für den Teilnehmer am Zug öffnen/schließen)
  const ents = useCombatEntities(cid)
  const draft = useActionDraft((s) => s.draft)
  const openAction = useActionDraft((s) => s.open)
  const closeAction = useActionDraft((s) => s.close)
  const toggleTarget = useActionDraft((s) => s.toggleTarget)
  const activeDraft = draft?.combatId === combat.id ? draft : null
  useHotkey('alt+a', () => {
    if (activeDraft) closeAction()
    else if (combat.current_id !== null) openAction(combat.id, combat.current_id)
  })

  function focusNextIni(afterId: number) {
    const ids = combat.combatants.map((c) => c.id)
    const next = ids[ids.indexOf(afterId) + 1]
    if (next) iniRefs.current.get(next)?.focus()
  }

  const allNotices = useCombatNotices((s) => s.notices)
  const notices = allNotices.filter((n) => combat.combatants.some((c) => c.id === n.combatantId))
  const addNotice = useCombatNotices((s) => s.add)
  const dismissNotice = useCombatNotices((s) => s.dismiss)
  const openRule = useRules((s) => s.openRule)

  function damage(c: Combatant, amount: number) {
    const { patch, concentrationDc } = damagePatch(c, amount)
    actions.update.mutate({ id: c.id, body: patch })
    if (concentrationDc !== null) addNotice({ combatantId: c.id, name: c.name, dc: concentrationDc })
  }

  function remove(c: Combatant) {
    actions.remove.mutate(c.id, {
      onSuccess: () => toast(`„${c.name}“ entfernt`, { label: 'Rückgängig', run: () => actions.restore.mutate(c.id) }),
    })
  }

  return (
    <section className="space-y-3 rounded-lg border border-accent/40 bg-panel p-4" aria-label="Initiative">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Swords className="size-4 text-accent" /> Kampf · Runde {combat.round}
        </h2>
        <div className="ml-auto flex flex-wrap gap-2">
          {missing > 0 && (
            <Button size="sm" onClick={() => actions.roll.mutate(undefined)} title="Initiative für NPCs ohne Wert würfeln">
              <Dices className="size-4" /> NPCs würfeln ({missing})
            </Button>
          )}
          <Button size="sm" onClick={() => actions.prev.mutate(undefined)} disabled={!started} title="Vorheriger Zug (Alt+←)">
            <ChevronLeft className="size-4" />
          </Button>
          <Button size="sm" variant="primary" onClick={nextTurn} title="Nächster Zug (Alt+→)">
            {started ? 'Nächster Zug' : 'Kampf beginnen'} <ChevronRight className="size-4" /> <Kbd>Alt →</Kbd>
          </Button>
          <Button
            size="sm"
            variant={combat.shown_to_players ? 'primary' : 'secondary'}
            onClick={() => actions.patch.mutate({ shown_to_players: !combat.shown_to_players })}
            title="Reihenfolge in der Spieleransicht (F9) und im Präsentationsfenster zeigen – ohne TP der Gegner"
          >
            <MonitorUp className="size-4" /> {combat.shown_to_players ? 'Spieler sehen es' : 'Spielern zeigen'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className={confirmEnd ? 'text-danger' : undefined}
            onClick={() => {
              if (confirmEnd) actions.end.mutate(undefined)
              else {
                setConfirmEnd(true)
                window.setTimeout(() => setConfirmEnd(false), 3000)
              }
            }}
          >
            <Square className="size-4" /> {confirmEnd ? 'Wirklich beenden?' : 'Beenden'}
          </Button>
        </div>
      </header>

      {notices.length > 0 && (
        <ul aria-label="Konzentration" className="space-y-1">
          {notices.map((n) => {
            const c = combat.combatants.find((x) => x.id === n.combatantId)
            return (
              <li key={n.id} className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/60 bg-amber-500/10 px-2 py-1 text-xs">
                <span>
                  <strong>{n.name}</strong>:{' '}
                  <button className="underline decoration-dotted" onClick={() => openRule(CONCENTRATION)}>
                    Konzentration
                  </button>{' '}
                  – SG {n.dc} Konstitutions-Rettungswurf
                </span>
                <span className="ml-auto flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => dismissNotice(n.id)}>
                    gehalten
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (c) actions.update.mutate({ id: c.id, body: { conditions: (c.conditions ?? []).filter((x) => x !== CONCENTRATION) } })
                      dismissNotice(n.id)
                    }}
                  >
                    verloren
                  </Button>
                </span>
              </li>
            )
          })}
        </ul>
      )}

      <SaveNotices combat={combat} ents={ents} onUpdate={(id, body) => actions.update.mutate({ id, body })} />

      <ActionPanel combat={combat} ents={ents} coverFor={coverFor} />

      <ol className="space-y-1.5">
        {combat.combatants.map((c) => (
          <CombatantRow
            actionState={activeDraft ? (activeDraft.actorId === c.id ? 'actor' : activeDraft.targetIds.includes(c.id) ? 'target' : 'none') : null}
            onAction={() => (activeDraft?.actorId === c.id ? closeAction() : openAction(combat.id, c.id))}
            onToggleTarget={() => toggleTarget(c.id)}
            nameOf={(id) => combat.combatants.find((x) => x.id === id)?.name ?? '?'}
            key={c.id}
            c={c}
            current={c.id === combat.current_id}
            selected={c.id === selectedId}
            onSelect={onSelect ? () => onSelect(c.id) : undefined}
            iniRef={(el) => {
              if (el) iniRefs.current.set(c.id, el)
              else iniRefs.current.delete(c.id)
            }}
            onIniDone={() => focusNextIni(c.id)}
            onChange={(body) => actions.update.mutate({ id: c.id, body })}
            onDamage={(n) => damage(c, n)}
            onRemove={() => remove(c)}
          />
        ))}
      </ol>
      <AddCombatant combat={combat} onAdd={(body) => actions.add.mutate(body)} />
    </section>
  )
}

function CombatantRow({
  c,
  current,
  selected = false,
  onSelect,
  iniRef,
  onIniDone,
  onChange,
  onDamage,
  onRemove,
  actionState = null,
  onAction,
  onToggleTarget,
  nameOf = () => '?',
}: {
  /** Name eines Teilnehmers (für Effekt-Hinweise) */
  nameOf?: (id: number) => string
  /** Laufende Aktion: handelt dieser Teilnehmer, ist er Ziel, oder keins (null = keine Aktion offen) */
  actionState?: 'actor' | 'target' | 'none' | null
  onAction?: () => void
  onToggleTarget?: () => void
  c: Combatant
  current: boolean
  selected?: boolean
  onSelect?: () => void
  iniRef: (el: HTMLInputElement | null) => void
  onIniDone: () => void
  onChange: (body: Parameters<ReturnType<typeof useCombatActions>['update']['mutate']>[0]['body']) => void
  onDamage: (amount: number) => void
  onRemove: () => void
}) {
  const [ini, setIni] = useState(c.initiative?.toString() ?? '')
  const [lastIni, setLastIni] = useState(c.initiative)
  const [amount, setAmount] = useState('')
  const conditions = useConditionOptions()
  const title = useRuleTitle()
  const openRule = useRules((s) => s.openRule)
  if (c.initiative !== lastIni) {
    setLastIni(c.initiative)
    setIni(c.initiative?.toString() ?? '')
  }
  const max = c.hp_max ?? 0
  const cur = c.hp_current ?? max
  const temp = c.hp_temp ?? 0
  const ratio = max ? Math.max(0, Math.min(1, cur / max)) : 0
  const defeated = max > 0 && cur <= 0
  const sheet = sheetLink(c)

  function saveIni() {
    const n = ini.trim() === '' ? null : Number.parseInt(ini, 10)
    if (n !== c.initiative && (n === null || !Number.isNaN(n))) onChange({ initiative: n })
  }

  function hp(kind: 'damage' | 'heal') {
    const n = Number.parseInt(amount, 10)
    if (!n || n < 0) return
    if (kind === 'damage') onDamage(n)
    else onChange(applyHp({ current: cur, max, temp }, n, kind))
    setAmount('')
  }

  function onIniKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      saveIni()
      onIniDone()
    }
  }

  return (
    <li
      aria-current={current ? 'true' : undefined}
      aria-selected={onSelect ? selected : undefined}
      data-combatant-id={c.id}
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border px-2 py-1.5',
        current ? 'border-accent bg-accent/10 shadow-[inset_4px_0_0_var(--accent)]' : 'border-border',
        selected && 'ring-2 ring-sky-400',
        actionState === 'target' && 'ring-2 ring-danger/70',
        defeated && 'opacity-50',
      )}
    >
      {actionState !== null && (
        <button
          onClick={onToggleTarget}
          aria-pressed={actionState === 'target'}
          aria-label={actionState === 'target' ? `${c.name} als Ziel abwählen` : `${c.name} als Ziel wählen`}
          title="Ziel der Aktion"
          className={cn('rounded-full p-0.5', actionState === 'target' ? 'text-danger' : 'text-muted hover:text-fg')}
        >
          <Crosshair className="size-4" />
        </button>
      )}
      <input
        ref={iniRef}
        aria-label={`Initiative ${c.name}`}
        inputMode="numeric"
        value={ini}
        onChange={(e) => setIni(e.target.value.replace(/[^\d-]/g, ''))}
        onBlur={saveIni}
        onKeyDown={onIniKey}
        placeholder={formatBonus(c.initiative_bonus)}
        title={`Initiative (Bonus ${formatBonus(c.initiative_bonus)}) – Enter: weiter zum Nächsten`}
        className="h-8 w-12 rounded-md border border-border bg-panel text-center text-sm font-semibold tabular-nums"
      />
      <Portrait mediaId={c.portrait_media_id} name={c.name} className="size-7 rounded-full text-[10px]" />
      <div className="min-w-32 flex-1">
        <div className={cn('truncate text-sm font-medium', defeated && 'line-through')}>
          {onSelect ? (
            <button onClick={onSelect} className="hover:underline" title="Auf der Karte zeigen">
              {c.name}
            </button>
          ) : (
            c.name
          )}
          {c.kind === 'pc' && <span className="ml-1.5 text-[10px] font-semibold text-accent">SC</span>}
        </div>
        <PlayerNameHint c={c} />
        {(c.conditions ?? []).length > 0 && (
          <div className="mt-0.5 flex flex-wrap gap-1">
            {(c.conditions ?? []).map((id) => {
              const effect = (c.effects ?? []).find((e) => e.condition === id)
              return (
              <span
                key={id}
                className={cn('inline-flex items-center rounded border border-dashed border-accent/50 text-[11px]', effect && 'border-solid')}
                title={effect ? effectHint(effect, nameOf) : undefined}
                data-testid={effect ? `effect-${c.id}-${id}` : undefined}
              >
                <button data-rule={id} onClick={() => openRule(id)} className="px-1 hover:underline">
                  {title(id)}
                  {effect && <span className="ml-0.5 text-muted">⏳{effect.until ? ` R${effect.until.round}` : ''}</span>}
                </button>
                <button
                  aria-label={`${title(id)} entfernen`}
                  onClick={() =>
                    onChange({
                      conditions: (c.conditions ?? []).filter((x) => x !== id),
                      ...(effect ? { effects: (c.effects ?? []).filter((e) => e.condition !== id) } : {}),
                    })
                  }
                  className="px-0.5 text-muted hover:text-fg"
                >
                  <X className="size-3" />
                </button>
              </span>
              )
            })}
          </div>
        )}
      </div>
      <select
        aria-label={`Zustand hinzufügen ${c.name}`}
        value=""
        onChange={(e) => e.target.value && onChange({ conditions: [...(c.conditions ?? []), e.target.value] })}
        className="h-8 w-28 rounded-md border border-border bg-panel px-1 text-xs text-muted"
      >
        <option value="">+ Zustand</option>
        {conditions
          .filter((o) => !(c.conditions ?? []).includes(o.id))
          .map((o) => (
            <option key={o.id} value={o.id}>
              {o.titel}
            </option>
          ))}
      </select>
      <span
        className="inline-flex w-10 items-center gap-1 text-xs text-muted tabular-nums"
        title={c.ac === null && sheet ? `Rüstungsklasse fehlt – ${sheet.label} eintragen` : 'Rüstungsklasse'}
      >
        <Shield className="size-3" /> {c.ac ?? '–'}
      </span>
      <div className="w-28">
        {max ? (
          <>
            <div className="text-sm tabular-nums">
              <span className="font-semibold">{cur}</span>
              <span className="text-xs text-muted"> / {max}</span>
              {temp > 0 && <span className="ml-1 text-xs text-sky-700 dark:text-sky-300">+{temp}</span>}
            </div>
            <div className="h-1 overflow-hidden rounded bg-panel-2">
              <div
                className={ratio > 0.5 ? 'h-full bg-success' : ratio > 0.25 ? 'h-full bg-amber-500' : 'h-full bg-danger'}
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
          </>
        ) : sheet ? (
          <Link to={sheet.to} className="block text-xs leading-tight text-muted hover:text-fg hover:underline">
            TP {sheet.label} eintragen
          </Link>
        ) : (
          <span className="text-xs text-muted" title="Für diesen Teilnehmer sind keine Trefferpunkte erfasst">
            Keine TP erfasst
          </span>
        )}
      </div>
      <div className="flex gap-1">
        {onAction && (
          <Button
            size="icon"
            variant="ghost"
            onClick={onAction}
            aria-pressed={actionState === 'actor'}
            aria-label={`Aktion von ${c.name}`}
            title="Angriff oder Zauber mit Zielen (Alt+A für den Teilnehmer am Zug)"
          >
            <Swords className={cn('size-3.5', actionState === 'actor' && 'text-accent')} />
          </Button>
        )}
        <input
          aria-label={`TP-Änderung ${c.name}`}
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') hp(e.shiftKey ? 'heal' : 'damage')
          }}
          placeholder="TP"
          title="Enter = Schaden, Umschalt+Enter = Heilung"
          className="h-8 w-14 rounded-md border border-border bg-panel px-2 text-sm tabular-nums"
        />
        <Button size="icon" variant="ghost" onClick={() => hp('damage')} aria-label={`Schaden ${c.name}`}>
          <Minus className="size-3.5" />
        </Button>
        <Button size="icon" variant="ghost" onClick={() => hp('heal')} aria-label={`Heilen ${c.name}`}>
          <Heart className="size-3.5" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => onChange({ reaction_used: !c.reaction_used })}
          aria-pressed={c.reaction_used}
          aria-label={c.reaction_used ? `Reaktion von ${c.name} verbraucht` : `Reaktion von ${c.name} verfügbar`}
          title={c.reaction_used ? 'Reaktion verbraucht – kommt zu Beginn des eigenen Zugs zurück' : 'Reaktion verfügbar – klicken, wenn genutzt'}
        >
          <Zap className={cn('size-3.5', c.reaction_used ? 'text-muted opacity-40' : 'text-amber-600 dark:text-amber-400')} />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => onChange({ hidden: !c.hidden })}
          aria-label={c.hidden ? `${c.name} den Spielern zeigen` : `${c.name} vor den Spielern verbergen`}
          title={c.hidden ? 'Für Spieler verborgen' : 'Für Spieler sichtbar'}
        >
          {c.hidden ? <EyeOff className="size-3.5 text-danger" /> : <Eye className="size-3.5" />}
        </Button>
        <Button size="icon" variant="ghost" onClick={onRemove} aria-label={`${c.name} entfernen`}>
          <Trash2 className="size-3.5" />
        </Button>
      </div>
      {isDying(c) && <DeathSaves c={c} onChange={onChange} />}
      {c.legendary_max ? <Legendary c={c} onChange={onChange} /> : null}
    </li>
  )
}

/** Wo fehlende TP/RK nachgetragen werden: Charakterbogen (SC) bzw. Stat-Block (NPC) */
function sheetLink(c: Combatant): { to: string; label: string } | null {
  if (c.kind === 'pc' && c.pc_id) return { to: `/spieler/${c.pc_id}#werte`, label: 'im Charakterbogen' }
  if (c.kind === 'npc' && c.npc_id) return { to: `/npcs/${c.npc_id}#werte`, label: 'im Stat-Block' }
  return null
}

/**
 * Zeigt, unter welchem Namen die Spieler einen NPC sehen. Ist der Name verborgen
 * („Unbekannte Gestalt“), lässt sich der NPC hier direkt als bekannt oder Gegnertyp markieren.
 */
function PlayerNameHint({ c }: { c: Combatant }) {
  const qc = useQueryClient()
  const update = useUpdateNpc(c.npc_id ?? 0)
  if (c.kind !== 'npc' || !c.npc_id) return null
  if (c.name_visible_to_players && c.player_name === c.name) return null

  function mark(body: { known_to_players: true } | { is_generic: true }) {
    update.mutate(body, { onSuccess: () => void qc.invalidateQueries({ queryKey: ['combat'] }) })
  }

  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
      <span title="So erscheint der Teilnehmer in der Spieleransicht (F9)">Spieler sehen: „{c.player_name}“</span>
      {!c.name_visible_to_players && (
        <>
          <button
            onClick={() => mark({ known_to_players: true })}
            disabled={update.isPending}
            className="rounded border border-border px-1 hover:border-accent hover:text-fg"
            title="Die Gruppe kennt diesen NPC – Spieler sehen seinen (öffentlichen) Namen"
          >
            als bekannt markieren
          </button>
          <button
            onClick={() => mark({ is_generic: true })}
            disabled={update.isPending}
            className="rounded border border-border px-1 hover:border-accent hover:text-fg"
            title="Gegnertyp (z. B. Goblin, Wache) – Spieler sehen den Namen im Tracker"
          >
            als Gegnertyp
          </button>
        </>
      )}
    </div>
  )
}

/** Teilnehmer hinzufügen: Spielercharakter, Gegner aus allen Quellen (Kampagne, Vorlagen, Bibliothek,
 *  Regelwerk – fehlende werden als Gegnertyp angelegt) oder ein freier Name ohne Werte */
function AddCombatant({
  combat,
  onAdd,
}: {
  combat: Combat
  onAdd: (body: { kind: 'pc' | 'npc' | 'other'; pc_id?: number; npc_id?: number; name?: string; count: number }) => void
}) {
  const cid = useApp((s) => s.campaignId)
  const { data: pcs = [] } = usePcs(cid)
  const inCombat = new Set(combat.combatants.filter((c) => c.pc_id).map((c) => c.pc_id))
  if (cid === null) return null
  return (
    <div className="flex items-center gap-2">
      <Plus className="size-4 shrink-0 text-muted" />
      <div className="min-w-0 flex-1">
        <EnemyPicker
          campaignId={cid}
          placeholder="Teilnehmer hinzufügen: Charakter, NPC, Vorlage, Bibliothek, Regelwerk oder freier Name …"
          extra={(q) =>
            pcs
              .filter((p) => !inCombat.has(p.id) && p.name.toLowerCase().includes(q))
              .map((p) => ({ key: `pc:${p.id}`, name: p.name, sub: 'Spielercharakter', onPick: () => onAdd({ kind: 'pc', pc_id: p.id, count: 1 }) }))
          }
          onPick={(npc, count) => onAdd({ kind: 'npc', npc_id: npc.id, count })}
          onFreeName={(name, count) => onAdd({ kind: 'other', name, count })}
        />
      </div>
    </div>
  )
}

type RowChange = (body: Parameters<ReturnType<typeof useCombatActions>['update']['mutate']>[0]['body']) => void

function Pips({ count, filled, label, color, onSet }: { count: number; filled: number; label: string; color: string; onSet: (n: number) => void }) {
  return (
    <span className="inline-flex gap-0.5" role="group" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          aria-label={`${label} ${i + 1}`}
          aria-pressed={i < filled}
          onClick={() => onSet(i < filled && i === filled - 1 ? i : i + 1)}
          className={cn('size-3.5 rounded-full border', i < filled ? color : 'border-border bg-transparent')}
        />
      ))}
    </span>
  )
}

/** SC auf 0 TP: Erfolge/Fehlschläge (je 3), W20-Wurf mit Auswertung nach Regeln 2024. */
function DeathSaves({ c, onChange }: { c: Combatant; onChange: RowChange }) {
  const rollDice = useDice((s) => s.roll)
  const toast = useToasts((s) => s.show)
  const openRule = useRules((s) => s.openRule)
  const state = deathState(c)
  return (
    <div className="flex w-full flex-wrap items-center gap-3 pl-14 text-xs" aria-label={`Todesrettungswürfe ${c.name}`}>
      <button className="font-semibold underline decoration-dotted" onClick={() => openRule(DEATH_SAVE_RULE)}>
        Todesrettung
      </button>
      <span className="flex items-center gap-1 text-success">
        ✓ <Pips count={3} filled={c.death_successes} label="Erfolg" color="border-success bg-success" onSet={(n) => onChange({ death_successes: n })} />
      </span>
      <span className="flex items-center gap-1 text-danger">
        ✗ <Pips count={3} filled={c.death_failures} label="Fehlschlag" color="border-danger bg-danger" onSet={(n) => onChange({ death_failures: n })} />
      </span>
      {state === 'dying' ? (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            const r = rollDice('1W20', `${c.name} – Todesrettungswurf`, { mode: 'normal' })
            const result = deathSaveResult(c, r.total)
            onChange(result.patch)
            toast(`${c.name}: ${r.total} – ${result.text}`)
          }}
        >
          <Dices className="size-3.5" /> W20
        </Button>
      ) : (
        <span className={cn('font-semibold', state === 'dead' ? 'text-danger' : 'text-success')}>{state === 'dead' ? 'tot' : 'stabil'}</span>
      )}
    </div>
  )
}

/** Legendäre Aktionen: Einsätze abhaken; zu Beginn des eigenen Zugs wieder voll. */
function Legendary({ c, onChange }: { c: Combatant; onChange: RowChange }) {
  const max = c.legendary_max ?? 0
  return (
    <div className="flex w-full items-center gap-2 pl-14 text-xs">
      <span className="font-semibold">Legendär</span>
      <Pips count={max} filled={c.legendary_used} label="Legendäre Aktion" color="border-accent bg-accent" onSet={(n) => onChange({ legendary_used: n })} />
      <span className="text-muted">
        {max - c.legendary_used} von {max} übrig
      </span>
    </div>
  )
}

/** Hinweis zu einem Effekt: „Person festhalten · bis Beginn Zug Thalia (R11) · RW WEI SG 15 am Zugende · Konzentration Thalia“ */
function effectHint(e: Effect, nameOf: (id: number) => string): string {
  return [
    e.label,
    untilText(e.until, nameOf),
    e.save ? `RW ${ABILITIES.find((a) => a.key === e.save!.ability)?.short ?? e.save.ability} SG ${e.save.dc} am Zugende` : '',
    e.concentration_of ? `Konzentration ${nameOf(e.concentration_of)}` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Offene Rettungswürfe gegen Effekte (am Ende des Zugs des Betroffenen). */
function SaveNotices({ combat, ents, onUpdate }: { combat: Combat; ents: CombatEntities; onUpdate: (id: number, body: CombatantPatch) => void }) {
  const all = useCombatNotices((s) => s.saves)
  const dismiss = useCombatNotices((s) => s.dismissSave)
  const title = useRuleTitle()
  const saves = all.filter((n) => combat.combatants.some((c) => c.id === n.combatantId))
  if (!saves.length) return null
  return (
    <ul className="space-y-1" aria-label="Rettungswürfe am Zugende">
      {saves.map((n) => {
        const c = combat.combatants.find((x) => x.id === n.combatantId)!
        const bonus = defenseFor(c, ents).saves[n.ability as AbilityKey]
        const short = ABILITIES.find((a) => a.key === n.ability)?.short ?? n.ability
        return (
          <li key={n.id} className="flex flex-wrap items-center gap-2 rounded-md border border-sky-500/60 bg-sky-500/10 px-2 py-1 text-xs" data-testid="save-notice">
            <span>
              <strong>{n.name}</strong>: {short}-Rettungswurf SG {n.dc} gegen {n.condition ? title(n.condition) : n.label} ({n.label})
              {bonus !== null && bonus !== undefined && (
                <>
                  {' '}
                  · {formatBonus(bonus)} → <b>geschafft ab {n.dc - bonus}</b>
                </>
              )}
            </span>
            <span className="ml-auto flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  // geschafft: Effekt endet (und sein Zustand, wenn kein anderer Effekt ihn trägt)
                  const rest = (c.effects ?? []).filter((e) => e.id !== n.effectId)
                  const keepCond = rest.some((e) => e.condition === n.condition)
                  onUpdate(c.id, {
                    effects: rest,
                    ...(n.condition && !keepCond ? { conditions: (c.conditions ?? []).filter((x) => x !== n.condition) } : {}),
                  })
                  dismiss(n.id)
                }}
              >
                geschafft
              </Button>
              <Button size="sm" variant="ghost" onClick={() => dismiss(n.id)}>
                misslungen
              </Button>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
