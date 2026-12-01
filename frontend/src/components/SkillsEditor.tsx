import type { PCSkill } from '@/api/entities'
import { ABILITIES, SKILLS } from '@/lib/dnd'
import { cn } from '@/lib/utils'

type Prof = NonNullable<PCSkill['proficiency']>
const NEXT: Record<Prof, Prof> = { none: 'proficient', proficient: 'expertise', expertise: 'none' }
const MARK: Record<Prof, string> = { none: '○', proficient: '●', expertise: '◉' }
const TITLE: Record<Prof, string> = { none: 'nicht geübt', proficient: 'geübt', expertise: 'Expertise' }

/** Fertigkeiten: Bonus eintragen, Übung per Klick umschalten. Leere Zeilen werden nicht gespeichert. */
export function SkillsEditor({ skills, onChange }: { skills: PCSkill[]; onChange: (skills: PCSkill[]) => void }) {
  const byKey = new Map(skills.map((s) => [s.skill_key, s]))

  function set(key: string, patch: Partial<PCSkill> | null) {
    const current = byKey.get(key)
    const next = new Map(byKey)
    if (patch === null) next.delete(key)
    else next.set(key, { skill_key: key, bonus: 0, proficiency: 'none', ...current, ...patch })
    onChange([...next.values()])
  }

  return (
    <div className="grid gap-x-6 gap-y-1 2xl:grid-cols-2">
      {SKILLS.map((s) => {
        const entry = byKey.get(s.key)
        const prof: Prof = entry?.proficiency ?? 'none'
        return (
          <div key={s.key} className="flex items-center gap-2 text-sm">
            <button
              type="button"
              title={TITLE[prof]}
              onClick={() => set(s.key, { proficiency: NEXT[prof] })}
              className={cn('w-4 text-center', prof === 'none' ? 'text-muted' : 'text-accent')}
            >
              {MARK[prof]}
            </button>
            <span className={cn('flex-1', !entry && 'text-muted')}>
              {s.label}{' '}
              <span className="text-[10px] text-muted">{ABILITIES.find((a) => a.key === s.ability)?.short}</span>
            </span>
            <input
              aria-label={`${s.label} Bonus`}
              type="number"
              value={entry?.bonus ?? ''}
              onChange={(e) => {
                const v = e.target.value
                if (v === '') set(s.key, null)
                else if (!Number.isNaN(Number.parseInt(v, 10))) set(s.key, { bonus: Number.parseInt(v, 10) })
              }}
              className="h-7 w-14 rounded border border-border bg-panel px-1.5 text-right text-sm tabular-nums"
            />
          </div>
        )
      })}
    </div>
  )
}
