import type { NPC } from '@/api/entities'
import { ABILITIES, ACTION_KINDS, type ActionKind, formatBonus, modifier } from '@/lib/dnd'

const scoreOf = (npc: Pick<NPC, `${(typeof ABILITIES)[number]['key']}_score`>, key: string) =>
  (npc as Record<string, number | null | undefined>)[`${key}_score`]

/** Kompakter Stat-Block im klassischen Stat-Block-Stil – zum schnellen Ablesen am Tisch. */
export function StatBlock({ npc }: { npc: NPC }) {
  const groups = (Object.keys(ACTION_KINDS) as ActionKind[])
    .map((kind) => ({ kind, actions: (npc.actions ?? []).filter((a) => a.kind === kind) }))
    .filter((g) => g.actions.length > 0)

  return (
    <article className="stat-block rounded-lg border border-accent/40 bg-panel p-4 text-sm shadow-sm">
      <h3 className="font-serif text-xl font-bold text-accent">{npc.name}</h3>
      {npc.title && <p className="text-xs italic text-muted">{npc.title}</p>}
      <hr className="my-2 border-accent/40" />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="font-semibold text-accent">RK</dt>
        <dd>{npc.ac ?? '–'}</dd>
        <dt className="font-semibold text-accent">TP</dt>
        <dd>{npc.hp_max ?? '–'}</dd>
        <dt className="font-semibold text-accent">Bewegung</dt>
        <dd>{npc.speed || '–'}</dd>
      </dl>
      <hr className="my-2 border-accent/40" />
      <div className="grid grid-cols-6 text-center">
        {ABILITIES.map((a) => {
          const score = scoreOf(npc, a.key)
          return (
            <div key={a.key}>
              <div className="text-[11px] font-bold text-accent">{a.short}</div>
              <div className="tabular-nums">{score ?? '–'}</div>
              {score != null && <div className="text-xs text-muted tabular-nums">({formatBonus(modifier(score))})</div>}
            </div>
          )
        })}
      </div>
      <hr className="my-2 border-accent/40" />
      {npc.key_bonuses && (
        <p>
          <span className="font-semibold text-accent">Boni </span>
          {npc.key_bonuses}
        </p>
      )}
      {npc.challenge && (
        <p>
          <span className="font-semibold text-accent">HG </span>
          {npc.challenge}
        </p>
      )}
      {groups.map((g) => (
        <section key={g.kind} className="mt-3">
          <h4 className="mb-1 border-b border-accent/40 font-serif text-base text-accent">
            {ACTION_KINDS[g.kind]}
            {g.actions.length > 1 && g.kind === 'attack' ? 'e' : ''}
          </h4>
          {g.actions.map((a, i) => (
            <p key={i} className="mb-1">
              <span className="font-semibold italic">{a.name}. </span>
              {a.to_hit != null && <span>{formatBonus(a.to_hit)} zum Treffen. </span>}
              {a.damage && <span>Treffer: {a.damage}. </span>}
              {a.save_dc != null && (
                <span>
                  SG {a.save_dc}
                  {a.save_ability ? ` ${a.save_ability}` : ''}-Rettungswurf.{' '}
                </span>
              )}
              {a.description}
            </p>
          ))}
        </section>
      ))}
    </article>
  )
}
