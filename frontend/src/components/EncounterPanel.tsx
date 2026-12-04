import { usePcs } from '@/api/entities'
import type { NPC } from '@/api/entities'
import { type SceneMember, groupMembers, scaledHp } from '@/lib/dnd'
import { DIFFICULTY_LABEL, type Difficulty, evaluateEncounter } from '@/lib/encounter'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

const COLOR: Record<Difficulty, string> = {
  none: 'text-muted',
  low: 'text-success',
  moderate: 'text-amber-700 dark:text-amber-400',
  high: 'text-orange-700 dark:text-orange-400',
  over: 'text-danger',
}

/** XP der Gegner gegen das Budget der aktiven Gruppe (Regeln 2024). */
export function EncounterPanel({ enemies }: { enemies: { npc: NPC; count: number; hp_percent?: number | null; members?: SceneMember[] | null }[] }) {
  const cid = useApp((s) => s.campaignId)
  const { data: pcs = [] } = usePcs(cid)
  const party = pcs.filter((p) => p.is_active !== false)
  const levels = party.map((p) => p.level ?? 1)
  const result = evaluateEncounter(
    enemies.map((e) => ({ challenge: e.npc.challenge, count: e.count })),
    levels,
  )
  const max = Math.max(result.budget[2] * 1.2, result.xp, 1)
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`

  if (party.length === 0)
    return <p className="text-xs text-muted">Lege Spielercharaktere an, um die Schwierigkeit zu berechnen.</p>

  return (
    <div className="space-y-2 rounded-lg border border-border bg-panel p-3 text-sm">
      <div className="flex items-baseline justify-between">
        <span>
          Schwierigkeit: <strong className={cn(COLOR[result.difficulty])}>{DIFFICULTY_LABEL[result.difficulty]}</strong>
        </span>
        <span className="text-xs text-muted tabular-nums">{result.xp.toLocaleString('de-DE')} EP</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded bg-panel-2">
        <div className="absolute inset-y-0 left-0 bg-accent/70" style={{ width: pct(result.xp) }} />
        {result.budget.map((b, i) => (
          <div key={i} className="absolute inset-y-0 w-px bg-fg/60" style={{ left: pct(b) }} />
        ))}
      </div>
      <div className="flex justify-between text-[11px] text-muted tabular-nums">
        <span>niedrig ≤ {result.budget[0].toLocaleString('de-DE')}</span>
        <span>mittel ≤ {result.budget[1].toLocaleString('de-DE')}</span>
        <span>hoch ≤ {result.budget[2].toLocaleString('de-DE')}</span>
      </div>
      <p className="text-[11px] text-muted">
        Gruppe: {party.length} Charaktere (Stufe {levels.join(', ')}). Budget nach den Regeln 2024, ohne Multiplikator.
        {result.unknown > 0 && ` ${result.unknown} Gegner ohne HG nicht mitgezählt.`}
      </p>
      <EnemyHp enemies={enemies} />
    </div>
  )
}

/** Gesamt-TP der Gegner zu Kampfbeginn – zeigt, wie Zustände („Verletzt“, „Elite“) den Kampf verändern */
function EnemyHp({ enemies }: { enemies: { npc: NPC; count: number; hp_percent?: number | null; members?: SceneMember[] | null }[] }) {
  let full = 0
  let start = 0
  for (const e of enemies) {
    for (const m of groupMembers(e.count, e.hp_percent, e.members)) {
      const hp = scaledHp(e.npc.hp_max, m.hp_percent)
      if (!hp) continue
      full += e.npc.hp_max ?? 0
      start += hp.current
    }
  }
  if (!full || full === start) return null
  return (
    <p className="text-[11px] text-muted tabular-nums">
      Gegner-TP zu Kampfbeginn: <span className={start < full ? 'text-amber-500' : 'text-accent'}>{start}</span> statt {full} (Zustände in der
      Szene). Die Schwierigkeit oben bleibt die offizielle nach HG.
    </p>
  )
}
