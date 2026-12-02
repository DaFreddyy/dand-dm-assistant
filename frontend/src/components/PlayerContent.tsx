import type { PresentationState } from '@/api/world'
import { cn } from '@/lib/utils'

const QUEST_TYPE: Record<string, string> = { main: 'Hauptquest', side: 'Nebenquest', personal: 'Persönliche Quest' }
const QUEST_STATUS: Record<string, string> = { open: 'offen', active: 'aktiv', completed: 'erfüllt', failed: 'gescheitert' }

/** Absätze aus Klartext (der Server hat Verweise bereits aufgelöst). */
function Paragraphs({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('space-y-3', className)}>
      {text
        .split(/\n+/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>{p}</p>
        ))}
    </div>
  )
}

/**
 * Porträt, Vorlesetext, Handout oder Quests für die Spieler. Bekommt ausschließlich den gefilterten
 * Zustand von /api/player/state; Bilder kommen von /api/player/image (nur das gerade gezeigte).
 */
export function PlayerContent({ state }: { state: PresentationState }) {
  const image = `/api/player/image?v=${state.version}`

  if (state.mode === 'portrait' && state.portrait) {
    const p = state.portrait
    return (
      <figure className="flex max-h-full w-[min(56rem,92vw)] flex-col items-center gap-4 p-6 text-center">
        {p.has_image ? (
          <img src={image} alt={p.name} draggable={false} className="max-h-[70vh] max-w-full rounded-xl object-contain shadow-2xl" />
        ) : (
          <div className="grid size-48 place-items-center rounded-full bg-white/10 text-6xl font-semibold text-white/60">
            {p.name.slice(0, 1)}
          </div>
        )}
        <figcaption>
          <div className="font-serif text-4xl font-semibold">{p.name}</div>
          {p.description && <Paragraphs text={p.description} className="mt-2 text-xl text-white/80" />}
        </figcaption>
      </figure>
    )
  }

  if (state.mode === 'read_aloud' && state.read_aloud) {
    const t = state.read_aloud
    return (
      <article
        aria-label="Vorlesetext"
        className="max-h-[92vh] w-[min(52rem,92vw)] overflow-auto rounded-xl border-4 border-amber-900/70 bg-amber-50 p-8 font-serif text-2xl/relaxed text-stone-900 shadow-2xl"
      >
        {t.title && <h1 className="mb-4 text-3xl font-semibold text-amber-950">{t.title}</h1>}
        <Paragraphs text={t.text} />
      </article>
    )
  }

  if (state.mode === 'handout' && state.handout) {
    const h = state.handout
    return (
      <article aria-label="Handout" className="flex max-h-full w-[min(64rem,94vw)] flex-col items-center gap-4 p-6">
        <h1 className="font-serif text-3xl font-semibold">{h.title}</h1>
        {h.has_image && (
          <img
            src={image}
            alt={h.title}
            draggable={false}
            className={cn('max-w-full rounded-lg object-contain shadow-2xl', h.text ? 'max-h-[55vh]' : 'max-h-[80vh]')}
          />
        )}
        {h.text && (
          <div className="max-h-[35vh] w-full overflow-auto rounded-xl bg-amber-50 p-6 font-serif text-xl/relaxed text-stone-900">
            <Paragraphs text={h.text} />
          </div>
        )}
      </article>
    )
  }

  if (state.mode === 'quests' && state.quests) {
    return (
      <section aria-label="Quests" className="max-h-[92vh] w-[min(52rem,92vw)] overflow-auto p-6">
        <h1 className="mb-4 font-serif text-3xl font-semibold">Quests</h1>
        {state.quests.length === 0 && <p className="text-xl text-white/60">Gerade keine aktiven Quests.</p>}
        <ul className="space-y-3">
          {state.quests.map((q, i) => (
            <li key={i} className="rounded-xl bg-white/10 p-4">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="font-serif text-2xl font-semibold">{q.title}</span>
                <span className="text-sm text-amber-300">
                  {QUEST_TYPE[q.type] ?? q.type} · {QUEST_STATUS[q.status] ?? q.status}
                </span>
              </div>
              {q.text && <Paragraphs text={q.text} className="mt-1 text-lg text-white/80" />}
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return null
}
