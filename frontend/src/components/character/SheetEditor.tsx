import { Minus, Plus, Shield, Sparkles, Trash2, Wand2 } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  DAMAGE_TYPES,
  type DamageType,
  type Derived,
  type Sheet,
  type SheetItem,
  type SheetResource,
  type SheetSpell,
  type SheetWeapon,
  type SkillProf,
  armorFromRule,
  averageHp,
  derive,
  sheetId,
  slotsFor,
  spellFromRule,
  weaponFromRule,
} from '@/lib/character'
import { AREA_SHAPES } from '@/lib/areas'
import { ABILITIES, SKILLS, formatBonus } from '@/lib/dnd'
import { cn } from '@/lib/utils'
import { RuleChip } from '@/components/rules/RuleChip'
import { RulePicker } from './RulePicker'

type Props = {
  sheet: Sheet
  level: number
  className: string | null | undefined
  hpMax: number | null | undefined
  onChange: (next: Sheet) => void
  onHpMax: (v: number | null) => void
}

const inputCls = 'h-8 w-full min-w-0 rounded-md border border-border bg-panel px-2 text-sm focus:border-accent focus:outline-none'
const numCls = cn(inputCls, 'text-center tabular-nums')

function Card({ title, children, actions, className }: { title: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-3 rounded-lg border border-border bg-panel p-3', className)}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-serif text-base font-semibold">{title}</h3>
        {actions}
      </header>
      {children}
    </section>
  )
}

function Num({ value, onChange, label, min, max, className }: { value: number | null | undefined; onChange: (v: number | null) => void; label: string; min?: number; max?: number; className?: string }) {
  return (
    <input
      type="number"
      aria-label={label}
      title={label}
      value={value ?? ''}
      min={min}
      max={max}
      onChange={(e) => {
        const raw = e.target.value
        if (raw === '') return onChange(null)
        const v = Number(raw.replace(',', '.'))
        if (!Number.isNaN(v)) onChange(min !== undefined && v < min ? min : max !== undefined && v > max ? max : v)
      }}
      className={cn(numCls, className)}
    />
  )
}

/** Verbrauchte/übrige Anwendungen als anklickbare Punkte (gefüllt = verbraucht). */
function Pips({ max, used, onChange, label }: { max: number; used: number; onChange: (used: number) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={label}>
      {Array.from({ length: max }, (_, i) => (
        <button
          key={i}
          type="button"
          aria-label={`${label}: ${i < used ? 'verbraucht' : 'frei'}`}
          aria-pressed={i < used}
          onClick={() => onChange(i < used ? i : i + 1)}
          className={cn('size-4 rounded-full border-2 border-accent', i < used ? 'bg-transparent opacity-50' : 'bg-accent')}
        />
      ))}
      <span className="ml-1 text-xs text-muted tabular-nums">
        {Math.max(0, max - used)}/{max}
      </span>
    </div>
  )
}

const SKILL_CYCLE: (SkillProf | null)[] = [null, 'proficient', 'expertise', 'half']
const SKILL_MARK: Record<string, string> = { proficient: '●', expertise: '◆', half: '◐' }
const SKILL_TITLE: Record<string, string> = { proficient: 'geübt', expertise: 'Expertise', half: 'halbe Übung (Alleskönner)' }

export function SheetEditor({ sheet, level, className, hpMax, onChange, onHpMax }: Props) {
  const d: Derived = derive(sheet, level)
  const set = <K extends keyof Sheet>(key: K, value: Sheet[K]) => onChange({ ...sheet, [key]: value })
  const abilities = sheet.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }
  const saves = new Set(sheet.save_proficiencies ?? [])

  const updateList = <T extends { id: string }>(key: 'weapons' | 'spells' | 'resources' | 'items', list: T[], id: string, patch: Partial<T>) =>
    set(key, list.map((x) => (x.id === id ? { ...x, ...patch } : x)) as never)
  const removeFrom = <T extends { id: string }>(key: 'weapons' | 'spells' | 'resources' | 'items', list: T[], id: string) =>
    set(key, list.filter((x) => x.id !== id) as never)

  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="sheet-editor">
      {/* ------------------------------------------------ Attribute */}
      <Card title="Attribute & Rettungswürfe" className="lg:col-span-2">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {ABILITIES.map((a) => (
            <div key={a.key} className="rounded-md border border-border p-2 text-center">
              <div className="text-xs font-semibold tracking-wide text-muted">{a.short}</div>
              <div className="font-serif text-2xl font-semibold tabular-nums" data-testid={`mod-${a.key}`}>
                {formatBonus(d.mods[a.key])}
              </div>
              <Num value={abilities[a.key]} min={1} max={30} label={`${a.label} (Wert)`} onChange={(v) => set('abilities', { ...abilities, [a.key]: v ?? 10 })} />
              <label className="mt-1.5 flex items-center justify-center gap-1 text-xs" title={`Rettungswurf ${a.label}: geübt?`}>
                <input
                  type="checkbox"
                  checked={saves.has(a.key)}
                  onChange={(e) => set('save_proficiencies', e.target.checked ? [...saves, a.key] : [...saves].filter((x) => x !== a.key))}
                />
                RW <b className="tabular-nums">{formatBonus(d.saves[a.key])}</b>
              </label>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span>
            Übungsbonus <b>{formatBonus(d.pb)}</b>
          </span>
          <span>
            Initiative <b data-testid="initiative">{formatBonus(d.initiative)}</b>
          </span>
          <label className="flex items-center gap-1">
            Initiative-Zusatz
            <Num value={sheet.initiative_extra ?? 0} label="Zusätzlicher Initiativebonus" onChange={(v) => set('initiative_extra', v ?? 0)} className="w-14" />
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={sheet.inspiration ?? false} onChange={(e) => set('inspiration', e.target.checked)} /> Heldenmut
          </label>
          <label className="flex items-center gap-1">
            Erschöpfung
            <Num value={sheet.exhaustion ?? 0} min={0} max={6} label="Erschöpfung (0–6)" onChange={(v) => set('exhaustion', v ?? 0)} className="w-12" />
          </label>
        </div>
      </Card>

      {/* ------------------------------------------------ Kampf */}
      <Card title="Verteidigung & Trefferpunkte">
        <div className="flex items-center gap-3">
          <div className="flex size-16 shrink-0 flex-col items-center justify-center rounded-lg border-2 border-accent">
            <Shield className="size-3.5 text-muted" />
            <span className="font-serif text-2xl font-semibold tabular-nums" data-testid="ac">
              {d.ac}
            </span>
          </div>
          <div className="text-xs text-muted">{d.acNote}</div>
        </div>
        <RulePicker
          prefix="srd521:armor/"
          placeholder="Rüstung aus dem Regelwerk …"
          onPick={(r) => {
            const armor = armorFromRule(r)
            if (armor) onChange({ ...sheet, armor, ac_formula: 'armor' })
            else set('shield', true)
          }}
        />
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <label className="col-span-2 space-y-0.5">
            <span className="text-xs text-muted">Rüstung</span>
            <input aria-label="Name der Rüstung" className={inputCls} value={sheet.armor?.name ?? ''} placeholder="keine" onChange={(e) => set('armor', { ...sheet.armor!, name: e.target.value || null })} />
          </label>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Art</span>
            <select aria-label="Rüstungsart" className={inputCls} value={sheet.armor?.kind ?? 'none'} onChange={(e) => set('armor', { ...sheet.armor!, kind: e.target.value as 'none' })}>
              <option value="none">keine</option>
              <option value="light">leicht</option>
              <option value="medium">mittelschwer</option>
              <option value="heavy">schwer</option>
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Grund-RK</span>
            <Num value={sheet.armor?.base ?? 10} min={0} max={30} label="Grund-RK der Rüstung" onChange={(v) => set('armor', { ...sheet.armor!, base: v ?? 10 })} />
          </label>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Magisch</span>
            <Num value={sheet.armor?.bonus ?? 0} min={-10} max={10} label="Magischer Rüstungsbonus" onChange={(v) => set('armor', { ...sheet.armor!, bonus: v ?? 0 })} />
          </label>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Sonst. Bonus</span>
            <Num value={sheet.ac_bonus ?? 0} min={-10} max={20} label="Sonstiger RK-Bonus" onChange={(v) => set('ac_bonus', v ?? 0)} />
          </label>
          <label className="col-span-2 space-y-0.5">
            <span className="text-xs text-muted">Berechnung</span>
            <select aria-label="RK-Berechnung" className={inputCls} value={sheet.ac_formula ?? 'armor'} onChange={(e) => set('ac_formula', e.target.value as 'armor')}>
              <option value="armor">Rüstung</option>
              <option value="barbarian">Ungerüstet (Barbar: 10 + GES + KON)</option>
              <option value="monk">Ungerüstet (Mönch: 10 + GES + WEI)</option>
              <option value="natural">Natürliche Rüstung (Grund + GES)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5 pt-4">
            <input type="checkbox" checked={sheet.shield ?? false} onChange={(e) => set('shield', e.target.checked)} /> Schild (+2)
          </label>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">RK fest</span>
            <Num value={sheet.ac_override} min={0} max={50} label="RK fest eintragen (überschreibt die Berechnung)" onChange={(v) => set('ac_override', v)} />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-sm sm:grid-cols-4">
          <label className="space-y-0.5">
            <span className="text-xs text-muted">TP-Maximum</span>
            <Num value={hpMax} min={1} max={999} label="TP-Maximum" onChange={onHpMax} />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              className="h-8 rounded-md px-2 text-xs text-accent hover:underline disabled:opacity-40"
              disabled={!sheet.hit_die}
              onClick={() => onHpMax(averageHp(sheet.hit_die, level, d.mods.con))}
              title="Durchschnitt nach Regeln 2024: Stufe 1 voller Würfel, danach Durchschnitt + KON"
            >
              Ø {averageHp(sheet.hit_die, level, d.mods.con) ?? "–"} übernehmen
            </button>
          </div>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Trefferwürfel</span>
            <select aria-label="Trefferwürfel" className={inputCls} value={sheet.hit_die ?? ''} onChange={(e) => set('hit_die', (e.target.value || null) as Sheet['hit_die'])}>
              <option value="">–</option>
              {['W6', 'W8', 'W10', 'W12'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Bewegung (m)</span>
            <Num value={sheet.speed_m} min={0} max={300} label="Bewegungsrate in Metern" onChange={(v) => set('speed_m', v)} />
          </label>
        </div>
        {sheet.hit_die && (
          <div className="text-sm">
            <span className="mr-2 text-xs text-muted">Trefferwürfel übrig</span>
            <Pips max={d.hitDiceMax} used={Math.min(sheet.hit_dice_used ?? 0, d.hitDiceMax)} onChange={(v) => set('hit_dice_used', v)} label={`Trefferwürfel ${sheet.hit_die}`} />
          </div>
        )}
      </Card>

      {/* ------------------------------------------------ Fertigkeiten */}
      <Card title="Fertigkeiten">
        <p className="text-xs text-muted">Klick auf das Zeichen: ○ ungeübt → ● geübt → ◆ Expertise → ◐ halbe Übung</p>
        <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {SKILLS.map((s) => {
            const v = d.skills[s.key]
            return (
              <li key={s.key} className="flex items-center gap-2 py-0.5 text-sm">
                <button
                  type="button"
                  className="w-5 text-accent"
                  title={v.prof ? SKILL_TITLE[v.prof] : 'ungeübt'}
                  aria-label={`${s.label}: ${v.prof ? SKILL_TITLE[v.prof] : 'ungeübt'}`}
                  onClick={() => {
                    const next = SKILL_CYCLE[(SKILL_CYCLE.indexOf(v.prof) + 1) % SKILL_CYCLE.length]
                    const skills = { ...(sheet.skills ?? {}) }
                    if (next) skills[s.key] = next
                    else delete skills[s.key]
                    set('skills', skills)
                  }}
                >
                  {v.prof ? SKILL_MARK[v.prof] : '○'}
                </button>
                <span className="w-9 text-right tabular-nums font-semibold">{formatBonus(v.bonus)}</span>
                <span className="truncate">{s.label}</span>
                <span className="ml-auto text-[10px] text-muted">{ABILITIES.find((a) => a.key === s.ability)?.short}</span>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-muted">
          Passiv: Wahrnehmung {d.passive.perception} · Motiv erkennen {d.passive.insight} · Nachforschungen {d.passive.investigation}
        </p>
      </Card>

      {/* ------------------------------------------------ Waffen */}
      <Card title="Waffen & Angriffe" className="lg:col-span-2">
        <RulePicker
          prefix="srd521:weapon/"
          placeholder="Waffe aus dem Regelwerk …"
          onPick={(r) => set('weapons', [...(sheet.weapons ?? []), weaponFromRule(r)])}
          onBlank={() => set('weapons', [...(sheet.weapons ?? []), { id: sheetId('w'), name: 'Neuer Angriff', ability: 'str', proficient: true, bonus: 0, damage: '1W6', damage_type: null, add_modifier: true, properties: [] }])}
        />
        {d.weapons.length === 0 ? (
          <p className="text-xs text-muted">Noch keine Waffen.</p>
        ) : (
          <div className="space-y-2">
            {d.weapons.map(({ weapon: w, toHit, damageText }) => (
              <WeaponRow
                key={w.id}
                w={w}
                toHit={toHit}
                damageText={damageText}
                onChange={(p) => updateList('weapons', sheet.weapons ?? [], w.id, p)}
                onRemove={() => removeFrom('weapons', sheet.weapons ?? [], w.id)}
              />
            ))}
          </div>
        )}
      </Card>

      {/* ------------------------------------------------ Zauber */}
      <Card
        title="Zauberwirken"
        className="lg:col-span-2"
        actions={
          <button type="button" className="inline-flex items-center gap-1 text-xs text-accent hover:underline" onClick={() => onChange({ ...sheet, ...slotsFor(className, level, sheet.slots) })} title="Zauberplätze laut Klassentabelle (Regeln 2024) übernehmen">
            <Wand2 className="size-3.5" /> Plätze aus Klasse ({className || 'keine'}, Stufe {level})
          </button>
        }
      >
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="space-y-0.5">
            <span className="text-xs text-muted">Attribut</span>
            <select aria-label="Zauberattribut" className={inputCls} value={sheet.spell_ability ?? ''} onChange={(e) => set('spell_ability', (e.target.value || null) as Sheet['spell_ability'])}>
              <option value="">–</option>
              {ABILITIES.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="w-20 space-y-0.5">
            <span className="text-xs text-muted">Bonus</span>
            <Num value={sheet.spell_bonus ?? 0} min={-10} max={10} label="Zusätzlicher Zauberbonus (Gegenstände)" onChange={(v) => set('spell_bonus', v ?? 0)} />
          </label>
          <span>
            Zauberangriff <b data-testid="spell-attack">{formatBonus(d.spellAttack)}</b>
          </span>
          <span>
            Zauber-SG <b data-testid="spell-dc">{d.spellDc ?? '–'}</b>
          </span>
        </div>
        <div className="space-y-1.5">
          {Array.from({ length: 9 }, (_, i) => {
            const slot = sheet.slots?.[i] ?? { max: 0, used: 0 }
            if (!slot.max && i > (sheet.slots?.length ?? 0)) return null
            const setSlot = (patch: Partial<typeof slot>) => {
              const slots = Array.from({ length: Math.max(sheet.slots?.length ?? 0, i + 1) }, (_, j) => sheet.slots?.[j] ?? { max: 0, used: 0 })
              slots[i] = { ...slot, ...patch }
              while (slots.length && !slots[slots.length - 1].max) slots.pop()
              set('slots', slots)
            }
            return (
              <div key={i} className="flex items-center gap-2 text-sm">
                <span className="w-14 text-xs text-muted">Grad {i + 1}</span>
                <Num value={slot.max} min={0} max={9} label={`Zauberplätze Grad ${i + 1} (Anzahl)`} onChange={(v) => setSlot({ max: v ?? 0, used: Math.min(slot.used ?? 0, v ?? 0) })} className="w-14" />
                {slot.max ? <Pips max={slot.max} used={slot.used ?? 0} onChange={(u) => setSlot({ used: u })} label={`Zauberplätze Grad ${i + 1}`} /> : null}
              </div>
            )
          })}
          {sheet.pact ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="w-14 text-xs text-muted">Pakt</span>
              <Num value={sheet.pact.max} min={0} max={4} label="Paktmagie-Plätze (Anzahl)" onChange={(v) => set('pact', { ...sheet.pact!, max: v ?? 0, used: Math.min(sheet.pact!.used ?? 0, v ?? 0) })} className="w-14" />
              <span className="text-xs">Grad</span>
              <Num value={sheet.pact.level} min={1} max={5} label="Grad der Paktmagie-Plätze" onChange={(v) => set('pact', { ...sheet.pact!, level: v ?? 1 })} className="w-12" />
              <Pips max={sheet.pact.max ?? 0} used={sheet.pact.used ?? 0} onChange={(u) => set('pact', { ...sheet.pact!, used: u })} label="Paktmagie" />
              <button type="button" className="text-xs text-muted hover:text-fg" onClick={() => set('pact', null)}>
                entfernen
              </button>
            </div>
          ) : (
            <button type="button" className="text-xs text-accent hover:underline" onClick={() => set('pact', { level: 1, max: 1, used: 0 })}>
              + Paktmagie (Hexenmeister)
            </button>
          )}
        </div>
      </Card>

      <Card title="Zauber" className="lg:col-span-2">
        <RulePicker
          prefix={['srd521:spell/', 'custom:spell/']}
          placeholder="Zauber aus dem Regelwerk …"
          detail={(r) => r.unterkategorie?.split(' · ')[0]}
          onPick={(r) => set('spells', [...(sheet.spells ?? []), spellFromRule(r)].sort((a, b) => (a.level ?? 0) - (b.level ?? 0) || a.name.localeCompare(b.name, 'de')))}
          onBlank={() => set('spells', [...(sheet.spells ?? []), { id: sheetId('s'), name: 'Neuer Zauber', level: 1, prepared: true, kind: 'utility' }])}
        />
        {(sheet.spells ?? []).length === 0 ? (
          <p className="text-xs text-muted">Noch keine Zauber.</p>
        ) : (
          <div className="space-y-3">
            {Array.from(new Set((sheet.spells ?? []).map((s) => s.level ?? 0)))
              .sort((a, b) => a - b)
              .map((lvl) => (
                <div key={lvl}>
                  <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{lvl === 0 ? 'Zaubertricks' : `Grad ${lvl}`}</h4>
                  <div className="space-y-1.5">
                    {d.spells
                      .filter((x) => (x.spell.level ?? 0) === lvl)
                      .map(({ spell, toHit, dc }) => (
                        <SpellRow key={spell.id} s={spell} toHit={toHit} dc={dc} onChange={(p) => updateList('spells', sheet.spells ?? [], spell.id, p)} onRemove={() => removeFrom('spells', sheet.spells ?? [], spell.id)} />
                      ))}
                  </div>
                </div>
              ))}
          </div>
        )}
      </Card>

      {/* ------------------------------------------------ Ressourcen */}
      <Card
        title="Ressourcen"
        actions={
          <button type="button" className="inline-flex items-center gap-1 text-xs text-accent hover:underline" onClick={() => set('resources', [...(sheet.resources ?? []), { id: sheetId('r'), name: 'Neue Ressource', max: 1, used: 0, recharge: 'long' }])}>
            <Plus className="size-3.5" /> Ressource
          </button>
        }
      >
        {(sheet.resources ?? []).length === 0 && <p className="text-xs text-muted">Z. B. Kampfrausch, Kanalisieren, Inspiration des Barden, Tränke …</p>}
        {(sheet.resources ?? []).map((r) => (
          <ResourceRow key={r.id} r={r} onChange={(p) => updateList('resources', sheet.resources ?? [], r.id, p)} onRemove={() => removeFrom('resources', sheet.resources ?? [], r.id)} />
        ))}
      </Card>

      {/* ------------------------------------------------ Resistenzen */}
      <Card title="Resistenzen & Immunitäten">
        {(
          [
            ['resistances', 'Resistenz (halber Schaden)'],
            ['immunities', 'Immunität (kein Schaden)'],
            ['vulnerabilities', 'Anfälligkeit (doppelter Schaden)'],
          ] as const
        ).map(([key, label]) => {
          const list = new Set((sheet[key] ?? []) as DamageType[])
          return (
            <div key={key}>
              <div className="mb-1 text-xs text-muted">{label}</div>
              <div className="flex flex-wrap gap-1">
                {DAMAGE_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={list.has(t.value)}
                    onClick={() => set(key, list.has(t.value) ? [...list].filter((x) => x !== t.value) : [...list, t.value])}
                    className={cn('rounded-full border px-2 py-0.5 text-xs', list.has(t.value) ? 'border-accent bg-accent text-accent-fg' : 'border-border hover:bg-panel-2')}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </Card>

      {/* ------------------------------------------------ Ausrüstung */}
      <Card
        title="Ausrüstung & Geld"
        actions={
          <button type="button" className="inline-flex items-center gap-1 text-xs text-accent hover:underline" onClick={() => set('items', [...(sheet.items ?? []), { id: sheetId('i'), name: 'Gegenstand', qty: 1 }])}>
            <Plus className="size-3.5" /> Gegenstand
          </button>
        }
      >
        <div className="grid grid-cols-5 gap-1.5 text-center text-xs">
          {(['pm', 'gm', 'em', 'sm', 'km'] as const).map((c) => (
            <label key={c} className="space-y-0.5">
              <span className="text-muted uppercase">{c}</span>
              <Num value={sheet.currency?.[c] ?? 0} min={0} label={`Münzen ${c.toUpperCase()}`} onChange={(v) => set('currency', { ...(sheet.currency ?? {}), [c]: v ?? 0 })} />
            </label>
          ))}
        </div>
        {(sheet.items ?? []).map((it) => (
          <ItemRow key={it.id} it={it} onChange={(p) => updateList('items', sheet.items ?? [], it.id, p)} onRemove={() => removeFrom('items', sheet.items ?? [], it.id)} />
        ))}
      </Card>

      <Card title="Merkmale, Übungen & Sprachen">
        <textarea aria-label="Merkmale und Talente" className={cn(inputCls, 'h-32 py-1.5')} placeholder="Klassen- und Speziesmerkmale, Talente …" value={sheet.features ?? ''} onChange={(e) => set('features', e.target.value || null)} />
        <textarea aria-label="Übungen" className={cn(inputCls, 'h-16 py-1.5')} placeholder="Rüstungen, Waffen, Werkzeuge" value={sheet.proficiencies_text ?? ''} onChange={(e) => set('proficiencies_text', e.target.value || null)} />
        <input aria-label="Sprachen" className={inputCls} placeholder="Sprachen" value={sheet.languages ?? ''} onChange={(e) => set('languages', e.target.value || null)} />
      </Card>
    </div>
  )
}

function DamageTypeSelect({ value, onChange, label }: { value: DamageType | null | undefined; onChange: (v: DamageType | null) => void; label: string }) {
  return (
    <select aria-label={label} className={inputCls} value={value ?? ''} onChange={(e) => onChange((e.target.value || null) as DamageType | null)}>
      <option value="">Art –</option>
      {DAMAGE_TYPES.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  )
}

function WeaponRow({ w, toHit, damageText, onChange, onRemove }: { w: SheetWeapon; toHit: number; damageText: string; onChange: (p: Partial<SheetWeapon>) => void; onRemove: () => void }) {
  return (
    <div className="rounded-md border border-border p-2" data-testid={`weapon-${w.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Name der Waffe" className={cn(inputCls, 'w-44 flex-1 font-semibold')} value={w.name} onChange={(e) => onChange({ name: e.target.value || 'Waffe' })} />
        <span className="rounded bg-panel-2 px-2 py-1 text-sm" title="Angriffsbonus">
          Angriff <b className="tabular-nums" data-testid="to-hit">{formatBonus(toHit)}</b>
        </span>
        <span className="rounded bg-panel-2 px-2 py-1 text-sm" title="Schaden" data-testid="damage">
          {damageText || '–'}
        </span>
        {w.rule_id && <RuleChip refId={w.rule_id} label="Regel" className="text-xs" />}
        <button type="button" onClick={onRemove} aria-label={`${w.name} entfernen`} className="ml-auto text-muted hover:text-fg">
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-7">
        <select aria-label="Attribut" className={inputCls} value={w.ability ?? 'str'} onChange={(e) => onChange({ ability: e.target.value as SheetWeapon['ability'] })}>
          <option value="str">STÄ</option>
          <option value="dex">GES</option>
          <option value="finesse" title="STÄ oder GES – der bessere Wert">Finesse</option>
          <option value="int">INT</option>
          <option value="wis">WEI</option>
          <option value="cha">CHA</option>
        </select>
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={w.proficient ?? true} onChange={(e) => onChange({ proficient: e.target.checked })} /> geübt
        </label>
        <Num value={w.bonus ?? 0} min={-10} max={10} label="Magischer Bonus" onChange={(v) => onChange({ bonus: v ?? 0 })} />
        <input aria-label="Schadenswürfel" placeholder="1W8" className={inputCls} value={w.damage ?? ''} onChange={(e) => onChange({ damage: e.target.value || null })} />
        <DamageTypeSelect label="Schadensart" value={w.damage_type} onChange={(v) => onChange({ damage_type: v })} />
        <input aria-label="Zusatzschaden" placeholder="+1W6 Feuer" className={inputCls} value={w.extra_damage ?? ''} onChange={(e) => onChange({ extra_damage: e.target.value || null })} />
        <input aria-label="Reichweite" placeholder="Reichweite" className={inputCls} value={w.range ?? ''} onChange={(e) => onChange({ range: e.target.value || null })} />
      </div>
      {(w.properties ?? []).length > 0 && <p className="mt-1 text-xs text-muted">{w.properties?.join(' · ')}</p>}
    </div>
  )
}

function SpellRow({ s, toHit, dc, onChange, onRemove }: { s: SheetSpell; toHit: number | null; dc: number | null; onChange: (p: Partial<SheetSpell>) => void; onRemove: () => void }) {
  return (
    <div className={cn('rounded-md border border-border p-2', s.prepared === false && 'opacity-60')} data-testid={`spell-${s.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-1 text-xs" title="vorbereitet">
          <input type="checkbox" checked={s.prepared ?? true} onChange={(e) => onChange({ prepared: e.target.checked })} />
        </label>
        <input aria-label="Name des Zaubers" className={cn(inputCls, 'w-44 flex-1 font-semibold')} value={s.name} onChange={(e) => onChange({ name: e.target.value || 'Zauber' })} />
        {s.kind === 'attack' && (
          <span className="rounded bg-panel-2 px-2 py-1">
            Angriff <b>{formatBonus(toHit)}</b>
          </span>
        )}
        {s.kind === 'save' && (
          <span className="rounded bg-panel-2 px-2 py-1">
            SG <b>{dc ?? '–'}</b> {ABILITIES.find((a) => a.key === s.save_ability)?.short ?? ''}
          </span>
        )}
        {s.damage && (
          <span className="rounded bg-panel-2 px-2 py-1">
            {s.kind === 'heal' ? 'Heilung' : ''} {s.damage} {DAMAGE_TYPES.find((t) => t.value === s.damage_type)?.label ?? ''}
            {s.half_on_save ? ' (½ bei Erfolg)' : ''}
          </span>
        )}
        {s.concentration && (
          <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-xs text-sky-700 dark:text-sky-300" title="Konzentration">
            K
          </span>
        )}
        {s.ritual && (
          <span className="rounded bg-panel-2 px-1.5 py-0.5 text-xs" title="Ritual">
            R
          </span>
        )}
        {s.rule_id && <RuleChip refId={s.rule_id} label="Regel" className="text-xs" />}
        <button type="button" onClick={onRemove} aria-label={`${s.name} entfernen`} className="ml-auto text-muted hover:text-fg">
          <Trash2 className="size-4" />
        </button>
      </div>
      <details className="mt-1 text-xs">
        <summary className="cursor-pointer text-muted">bearbeiten</summary>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <label className="space-y-0.5">
            <span className="text-muted">Grad</span>
            <Num value={s.level ?? 0} min={0} max={9} label="Grad" onChange={(v) => onChange({ level: v ?? 0 })} />
          </label>
          <label className="space-y-0.5">
            <span className="text-muted">Art</span>
            <select aria-label="Art des Zaubers" className={inputCls} value={s.kind ?? 'utility'} onChange={(e) => onChange({ kind: e.target.value as SheetSpell['kind'] })}>
              <option value="attack">Zauberangriff</option>
              <option value="save">Rettungswurf</option>
              <option value="heal">Heilung</option>
              <option value="utility">Sonstiges</option>
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-muted">Rettungswurf</span>
            <select aria-label="Rettungswurf-Attribut" className={inputCls} value={s.save_ability ?? ''} onChange={(e) => onChange({ save_ability: (e.target.value || null) as SheetSpell['save_ability'] })}>
              <option value="">–</option>
              {ABILITIES.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5">
            <span className="text-muted">Schaden/Heilung</span>
            <input aria-label="Würfel" className={inputCls} value={s.damage ?? ''} placeholder="8W6" onChange={(e) => onChange({ damage: e.target.value || null })} />
          </label>
          <label className="space-y-0.5">
            <span className="text-muted">Schadensart</span>
            <DamageTypeSelect label="Schadensart des Zaubers" value={s.damage_type} onChange={(v) => onChange({ damage_type: v })} />
          </label>
          <label className="space-y-0.5">
            <span className="text-muted">Bereich</span>
            <select
              aria-label="Form des Bereichs"
              className={inputCls}
              value={s.area?.shape ?? ''}
              onChange={(e) => onChange({ area: e.target.value ? { shape: e.target.value as 'sphere', size_m: s.area?.size_m ?? 6 } : null })}
            >
              <option value="">kein</option>
              {AREA_SHAPES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          {s.area && (
            <label className="space-y-0.5">
              <span className="text-muted">Größe (m)</span>
              <Num value={s.area.size_m} min={0} max={300} label="Größe des Bereichs in Metern" onChange={(v) => onChange({ area: { ...s.area!, size_m: v ?? 1.5 } })} />
            </label>
          )}
          <label className="space-y-0.5">
            <span className="text-muted">Reichweite</span>
            <input aria-label="Reichweite des Zaubers" className={inputCls} value={s.range ?? ''} onChange={(e) => onChange({ range: e.target.value || null })} />
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={s.half_on_save ?? false} onChange={(e) => onChange({ half_on_save: e.target.checked })} /> halb bei Erfolg
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={s.concentration ?? false} onChange={(e) => onChange({ concentration: e.target.checked })} /> Konzentration
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={s.ritual ?? false} onChange={(e) => onChange({ ritual: e.target.checked })} /> Ritual
          </label>
        </div>
      </details>
    </div>
  )
}

function ResourceRow({ r, onChange, onRemove }: { r: SheetResource; onChange: (p: Partial<SheetResource>) => void; onRemove: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" data-testid={`resource-${r.id}`}>
      <Sparkles className="size-4 text-muted" />
      <input aria-label="Name der Ressource" className={cn(inputCls, 'w-40 flex-1')} value={r.name} onChange={(e) => onChange({ name: e.target.value || 'Ressource' })} />
      <Num value={r.max ?? 1} min={0} max={99} label="Anzahl" onChange={(v) => onChange({ max: v ?? 0, used: Math.min(r.used ?? 0, v ?? 0) })} className="w-14" />
      <select aria-label="Erholung" className={cn(inputCls, 'w-32')} value={r.recharge ?? 'long'} onChange={(e) => onChange({ recharge: e.target.value as SheetResource['recharge'] })}>
        <option value="short">kurze Rast</option>
        <option value="long">lange Rast</option>
        <option value="none">keine</option>
      </select>
      <button type="button" onClick={onRemove} aria-label={`${r.name} entfernen`} className="text-muted hover:text-fg">
        <Trash2 className="size-4" />
      </button>
      <div className="w-full pl-6">{(r.max ?? 0) <= 12 ? <Pips max={r.max ?? 0} used={r.used ?? 0} onChange={(u) => onChange({ used: u })} label={r.name} /> : <Counter r={r} onChange={onChange} />}</div>
    </div>
  )
}

function Counter({ r, onChange }: { r: SheetResource; onChange: (p: Partial<SheetResource>) => void }) {
  const left = Math.max(0, (r.max ?? 0) - (r.used ?? 0))
  return (
    <div className="flex items-center gap-1 text-xs">
      <button type="button" aria-label="eine verbrauchen" onClick={() => onChange({ used: Math.min(r.max ?? 0, (r.used ?? 0) + 1) })} className="rounded border border-border p-0.5">
        <Minus className="size-3" />
      </button>
      <span className="tabular-nums">
        {left}/{r.max}
      </span>
      <button type="button" aria-label="eine zurück" onClick={() => onChange({ used: Math.max(0, (r.used ?? 0) - 1) })} className="rounded border border-border p-0.5">
        <Plus className="size-3" />
      </button>
    </div>
  )
}

function ItemRow({ it, onChange, onRemove }: { it: SheetItem; onChange: (p: Partial<SheetItem>) => void; onRemove: () => void }) {
  return (
    <div className="flex items-center gap-1.5 text-sm">
      <Num value={it.qty ?? 1} min={0} max={99999} label="Anzahl" onChange={(v) => onChange({ qty: v ?? 0 })} className="w-14" />
      <input aria-label="Gegenstand" className={cn(inputCls, 'flex-1')} value={it.name} onChange={(e) => onChange({ name: e.target.value || 'Gegenstand' })} />
      <input aria-label="Notiz zum Gegenstand" className={cn(inputCls, 'w-32')} placeholder="Notiz" value={it.notes ?? ''} onChange={(e) => onChange({ notes: e.target.value || null })} />
      <button type="button" onClick={onRemove} aria-label={`${it.name} entfernen`} className="text-muted hover:text-fg">
        <Trash2 className="size-4" />
      </button>
    </div>
  )
}
