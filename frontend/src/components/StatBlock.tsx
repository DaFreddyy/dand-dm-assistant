import type { NPC, NPCAction } from '@/api/entities'
import { diceInText } from '@/lib/dice'
import { useDice } from '@/stores/dice'
import { ABILITIES, ACTION_KINDS, type ActionKind, formatBonus, modifier } from '@/lib/dnd'
import { asDetails, markdownHtml, type MonsterDetails } from '@/lib/monster'
import { damageLabel } from '@/lib/character'

const scoreOf = (npc: Pick<NPC, `${(typeof ABILITIES)[number]['key']}_score`>, key: string) =>
  (npc as Record<string, number | null | undefined>)[`${key}_score`]

const DETAIL_LINES = [
  ['skills', 'Fertigkeiten'],
  ['vulnerabilities', 'Anfälligkeiten'],
  ['resistances', 'Resistenzen'],
  ['immunities', 'Immunitäten'],
  ['gear', 'Ausrüstung'],
  ['senses', 'Sinne'],
  ['languages', 'Sprachen'],
] as const

const SECTIONS: { title: string; kinds: ActionKind[] }[] = [
  { title: 'Aktionen', kinds: ['attack', 'ability'] },
  { title: 'Bonusaktionen', kinds: ['bonus'] },
  { title: 'Reaktionen', kinds: ['reaction'] },
  { title: 'Legendäre Aktionen', kinds: ['legendary'] },
]

const formatXp = (n: number) => n.toLocaleString('de-DE')

/** Kompakter Stat-Block im klassischen Stat-Block-Stil – zum schnellen Ablesen am Tisch.
 *  Mit erweitertem Stat-Block (`details`, z. B. aus der Monster-Bibliothek) zeigt er zusätzlich
 *  Rettungswürfe, Sinne, Merkmale, legendäre Aktionen usw. */
export function StatBlock({ npc, details: given }: { npc: NPC; details?: MonsterDetails | null }) {
  const d = given ?? asDetails(npc.template_details)
  const groups = (Object.keys(ACTION_KINDS) as ActionKind[])
    .map((kind) => ({ kind, actions: (npc.actions ?? []).filter((a) => a.kind === kind) }))
    .filter((g) => g.actions.length > 0)
  const sections = SECTIONS.map((s) => ({
    title: s.title,
    actions: (npc.actions ?? []).filter((a) => s.kinds.includes(a.kind as ActionKind)),
  })).filter((s) => s.actions.length > 0)

  return (
    <article className="stat-block rounded-lg border border-accent/40 bg-panel p-4 text-sm shadow-sm">
      <h3 className="font-serif text-xl font-bold text-accent">{npc.name}</h3>
      {npc.title && <p className="text-xs italic text-muted">{npc.title}</p>}
      <hr className="my-2 border-accent/40" />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="font-semibold text-accent">RK</dt>
        <dd>
          {npc.ac ?? '–'}
          {d?.ac_note && <span className="text-muted"> ({d.ac_note})</span>}
        </dd>
        {d?.initiative != null && (
          <>
            <dt className="font-semibold text-accent">Initiative</dt>
            <dd className="tabular-nums">
              {formatBonus(d.initiative)} ({10 + d.initiative})
            </dd>
          </>
        )}
        <dt className="font-semibold text-accent">TP</dt>
        <dd>
          {npc.hp_max ?? '–'}
          {d?.hp_dice && <span className="text-muted"> ({d.hp_dice})</span>}
        </dd>
        <dt className="font-semibold text-accent">Bewegung</dt>
        <dd>{npc.speed || '–'}</dd>
      </dl>
      <hr className="my-2 border-accent/40" />
      <div className="grid grid-cols-6 text-center">
        {ABILITIES.map((a) => {
          const score = scoreOf(npc, a.key)
          const save = d?.saves?.[a.key as keyof NonNullable<MonsterDetails['saves']>]
          return (
            <div key={a.key}>
              <div className="text-[11px] font-bold text-accent">{a.short}</div>
              <div className="tabular-nums">{score ?? '–'}</div>
              {score != null && <div className="text-xs text-muted tabular-nums">({formatBonus(modifier(score))})</div>}
              {save != null && (
                <div className="text-[11px] font-semibold tabular-nums" title="Rettungswurf">
                  RW {formatBonus(save)}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <hr className="my-2 border-accent/40" />
      {d &&
        DETAIL_LINES.map(([key, label]) =>
          d[key] ? (
            <p key={key}>
              <span className="font-semibold text-accent">{label} </span>
              {d[key]}
            </p>
          ) : null,
        )}
      {(
        [
          ['damage_vulnerabilities', 'vulnerabilities', 'Anfälligkeiten'],
          ['damage_resistances', 'resistances', 'Resistenzen'],
          ['damage_immunities', 'immunities', 'Immunitäten'],
        ] as const
      ).map(([field, detailKey, label]) =>
        // nur, wenn der erweiterte Stat-Block die Zeile nicht schon als Text zeigt
        !d?.[detailKey] && (npc[field]?.length ?? 0) > 0 ? (
          <p key={field} data-testid={field}>
            <span className="font-semibold text-accent">{label} </span>
            {npc[field]!.map(damageLabel).join(', ')}
          </p>
        ) : null,
      )}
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
          {d?.xp != null && (
            <span className="text-muted">
              {' '}
              (EP {formatXp(d.xp)}
              {d.xp_lair != null && ` oder ${formatXp(d.xp_lair)} im Hort`}
              {d.proficiency_bonus != null && `; ÜB ${formatBonus(d.proficiency_bonus)}`})
            </span>
          )}
        </p>
      )}
      {d?.traits && d.traits.length > 0 && (
        <section className="mt-3">
          <h4 className="mb-1 border-b border-accent/40 font-serif text-base text-accent">Merkmale</h4>
          {d.traits.map((t, i) => (
            <NamedText key={i} name={t.name} text={t.description} />
          ))}
        </section>
      )}
      {d
        ? sections.map((s) => (
            <section key={s.title} className="mt-3">
              <h4 className="mb-1 border-b border-accent/40 font-serif text-base text-accent">{s.title}</h4>
              {s.actions.map((a, i) => (
                <NamedText key={i} name={a.name} text={a.description ?? ''}>
                  {(a.to_hit != null || a.damage) && (
                    <span className="ml-1 text-xs whitespace-nowrap text-muted">
                      [<ActionRolls who={npc.name} action={a} />]
                    </span>
                  )}
                </NamedText>
              ))}
            </section>
          ))
        : groups.map((g) => (
            <section key={g.kind} className="mt-3">
              <h4 className="mb-1 border-b border-accent/40 font-serif text-base text-accent">
                {ACTION_KINDS[g.kind]}
                {g.actions.length > 1 && g.kind === 'attack' ? 'e' : ''}
              </h4>
              {g.actions.map((a, i) => (
                <p key={i} className="mb-1">
                  <span className="font-semibold italic">{a.name}. </span>
                  <ActionRolls who={npc.name} action={a} />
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
      {d?.legendary && d.legendary.actions.length > 0 && (
        <section className="mt-3">
          <h4 className="mb-1 border-b border-accent/40 font-serif text-base text-accent">Legendäre Aktionen</h4>
          {d.legendary.intro && <p className="mb-1 text-xs italic">{d.legendary.intro}</p>}
          {d.legendary.actions.map((a, i) => (
            <NamedText key={i} name={a.name} text={a.description} />
          ))}
        </section>
      )}
    </article>
  )
}

/** „Name. Text“ – Text als Markdown (Zauberlisten, Aufzählungen) */
function NamedText({ name, text, children }: { name: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="mb-1.5">
      <span className="font-semibold italic">{name}. </span>
      <span className="stat-md [&_p]:inline [&_p+p]:mt-1 [&_p+p]:block [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5" dangerouslySetInnerHTML={{ __html: markdownHtml(text) }} />
      {children}
    </div>
  )
}

const rollClass = 'rounded px-0.5 font-semibold text-accent underline decoration-dotted underline-offset-2 hover:bg-accent/10'

/** Angriffsbonus und Schaden zum Anklicken: Bonus würfelt Angriff + Schaden (Krit bei 20 doppelt),
 *  Schaden würfelt nur den Schaden. Ergebnis im Würfelfeld (Alt+W). */
export function ActionRolls({ who, action: a }: { who: string; action: NPCAction }) {
  const { attack, roll, setOpen } = useDice()
  const dice = diceInText(a.damage)
  const label = `${who} · ${a.name}`
  return (
    <>
      {a.to_hit != null && (
        <span>
          <button
            type="button"
            className={rollClass}
            title={dice ? `Angriff und Schaden würfeln (1W20${formatBonus(a.to_hit)}, ${dice})` : `Angriff würfeln (1W20${formatBonus(a.to_hit)})`}
            onClick={() => {
              attack(a.to_hit!, dice, label)
              setOpen(true)
            }}
          >
            {formatBonus(a.to_hit)}
          </button>{' '}
          zum Treffen.{' '}
        </span>
      )}
      {a.damage && (
        <span>
          Treffer:{' '}
          {dice ? (
            <button
              type="button"
              className={rollClass}
              title={`Schaden würfeln (${dice})`}
              onClick={() => {
                roll(dice, `${label} – Schaden`, { mode: 'normal', damage: true })
                setOpen(true)
              }}
            >
              {a.damage}
            </button>
          ) : (
            a.damage
          )}
          .{' '}
        </span>
      )}
    </>
  )
}
