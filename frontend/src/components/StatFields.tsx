import { Link2, RotateCcw } from 'lucide-react'
import { type ReactNode, useId } from 'react'
import type { NPC, NPCAction } from '@/api/entities'
import type { StatField, StatTemplate } from '@/api/statTemplates'
import { ActionsEditor } from '@/components/ActionsEditor'
import { DamageTypeChips } from '@/components/DamageTypeChips'
import { NumberField, TextField } from '@/components/fields'
import { Label } from '@/components/ui'
import { type Size, SIZES } from '@/lib/battle'
import { ABILITIES, formatBonus, modifier } from '@/lib/dnd'
import { cn } from '@/lib/utils'

export type StatValues = Pick<NPC, StatField | 'actions'>
type Key = StatField | 'actions'

/** Vererbung von einer Vorlage: welche Felder geerbt sind und wie man eine Abweichung zurücksetzt */
export interface Inheritance {
  template: Pick<StatTemplate, StatField | 'actions' | 'name'>
  inherited: Set<string>
  onReset: (key: Key) => void
}

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '–' : String(v))

/**
 * Stat-Felder (RK, TP, Bewegung, HG, Attribute, Boni, Aktionen) – gemeinsam für NPCs und Vorlagen.
 * Mit `inheritance` zeigt jedes Feld, ob der Wert aus der Vorlage kommt („Vorlage“) oder davon
 * abweicht (↺ setzt auf den Vorlagenwert zurück).
 */
export function StatFields({
  values,
  set,
  inheritance,
}: {
  values: StatValues
  set: <K extends Key>(key: K, value: StatValues[K]) => void
  inheritance?: Inheritance
}) {
  function wrap(key: Key, field: ReactNode) {
    if (!inheritance) return field
    const fromTemplate = inheritance.inherited.has(key)
    const tplValue = inheritance.template[key]
    const hasTpl = key === 'actions' ? (tplValue as NPCAction[]).length > 0 : tplValue != null
    return (
      <div className={cn('relative', fromTemplate && '[&_input]:text-muted [&_input]:italic')}>
        {field}
        <div className="absolute top-0 right-0">
          {fromTemplate ? (
            <span
              className="inline-flex items-center gap-0.5 text-[10px] text-muted"
              title={`Wert aus der Vorlage „${inheritance.template.name}“ – ändern legt eine Abweichung an`}
            >
              <Link2 className="size-3" />
              <span className="sr-only">Vorlage</span>
            </span>
          ) : (
            hasTpl && (
              <button
                type="button"
                onClick={() => inheritance.onReset(key)}
                className="inline-flex items-center gap-0.5 text-[10px] text-accent hover:underline"
                title={`Abweichung – zurücksetzen auf Vorlage (${key === 'actions' ? 'deren Aktionen' : show(tplValue)})`}
                aria-label={`${key} auf Vorlage zurücksetzen`}
              >
                <RotateCcw className="size-3" />
              </button>
            )
          )}
        </div>
      </div>
    )
  }

  const placeholder = (key: StatField) => {
    const v = inheritance?.template[key]
    return v != null ? String(v) : undefined
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {wrap('ac', <NumberField label="RK" value={values.ac} onChange={(v) => set('ac', v)} min={0} max={40} placeholder={placeholder('ac')} />)}
        {wrap('hp_max', <NumberField label="TP" value={values.hp_max} onChange={(v) => set('hp_max', v)} min={0} placeholder={placeholder('hp_max')} />)}
        {wrap(
          'speed',
          <TextField label="Bewegung" value={values.speed} onChange={(v) => set('speed', v)} placeholder={placeholder('speed') ?? '9 m, Klettern 6 m'} />,
        )}
        {wrap('challenge', <TextField label="HG" value={values.challenge} onChange={(v) => set('challenge', v)} placeholder={placeholder('challenge') ?? '1/2'} />)}
        {wrap('size', <SizeField value={values.size} onChange={(v) => set('size', v)} inheritedLabel={placeholder('size')} />)}
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {ABILITIES.map((a) => {
          const key = `${a.key}_score` as const
          return (
            <div key={a.key}>
              {wrap(
                key,
                <NumberField
                  label={a.short}
                  value={values[key]}
                  onChange={(v) => set(key, v)}
                  min={1}
                  max={30}
                  placeholder={placeholder(key)}
                  hint={values[key] != null ? formatBonus(modifier(values[key])) : undefined}
                />,
              )}
            </div>
          )
        })}
      </div>
      {wrap(
        'key_bonuses',
        <TextField
          label="Wichtige Boni"
          value={values.key_bonuses}
          onChange={(v) => set('key_bonuses', v)}
          placeholder={placeholder('key_bonuses') ?? 'Heimlichkeit +6, Täuschung +5'}
        />,
      )}
      <div className="grid gap-3 lg:grid-cols-3">
        {(
          [
            ['damage_resistances', 'Resistenzen (halber Schaden)'],
            ['damage_immunities', 'Immunitäten (kein Schaden)'],
            ['damage_vulnerabilities', 'Anfälligkeiten (doppelter Schaden)'],
          ] as const
        ).map(([key, label]) => (
          <div key={key}>
            {wrap(
              key,
              <DamageTypeChips
                label={label}
                value={inheritance?.inherited.has(key) ? null : values[key]}
                fallback={inheritance?.template[key]}
                onChange={(v) => set(key, v)}
              />,
            )}
          </div>
        ))}
      </div>
      {wrap(
        'actions',
        <div>
          <Label>Angriffe & Fähigkeiten</Label>
          <ActionsEditor actions={values.actions ?? []} onChange={(v) => set('actions', v)} />
        </div>,
      )}
    </div>
  )
}

/** Größe der Kreatur (für die Battlemap: Groß = 2×2 Felder usw.); leer = Mittelgroß bzw. Vorlage */
function SizeField({
  value,
  onChange,
  inheritedLabel,
}: {
  value: Size | null | undefined
  onChange: (value: Size | null) => void
  inheritedLabel?: string
}) {
  const id = useId()
  const fallback = SIZES.find((s) => s.value === inheritedLabel)?.label ?? 'Mittelgroß'
  return (
    <div>
      <Label htmlFor={id}>Größe</Label>
      <select
        id={id}
        value={value ?? ''}
        onChange={(e) => onChange((e.target.value || null) as Size | null)}
        className="h-9 w-full rounded-md border border-border bg-panel px-2 text-sm"
      >
        <option value="">– ({fallback})</option>
        {SIZES.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  )
}
