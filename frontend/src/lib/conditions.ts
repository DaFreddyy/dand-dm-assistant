/**
 * Zustände (Regeln 2024) in Texten von Zaubern und Stat-Blöcken erkennen – als Vorschlag, den der DM
 * beim Anwenden einer Aktion je Ziel bestätigt oder abwählt.
 */

/** Zustand → SRD-Regel-ID und Wortstämme (deutsch und englisch) */
export const CONDITIONS: { id: string; label: string; words: string[] }[] = [
  { id: 'srd521:condition/blinded', label: 'Blind', words: ['blind', 'blinded'] },
  { id: 'srd521:condition/charmed', label: 'Bezaubert', words: ['bezaubert', 'charmed'] },
  { id: 'srd521:condition/deafened', label: 'Taub', words: ['taub', 'deafened'] },
  { id: 'srd521:condition/frightened', label: 'Verängstigt', words: ['verängstigt', 'frightened'] },
  { id: 'srd521:condition/grappled', label: 'Gepackt', words: ['gepackt', 'grappled'] },
  { id: 'srd521:condition/incapacitated', label: 'Kampfunfähig', words: ['kampfunfähig', 'incapacitated'] },
  { id: 'srd521:condition/invisible', label: 'Unsichtbar', words: ['unsichtbar', 'invisible'] },
  { id: 'srd521:condition/paralyzed', label: 'Gelähmt', words: ['gelähmt', 'paralyzed'] },
  { id: 'srd521:condition/petrified', label: 'Versteinert', words: ['versteinert', 'petrified'] },
  { id: 'srd521:condition/poisoned', label: 'Vergiftet', words: ['vergiftet', 'poisoned'] },
  { id: 'srd521:condition/prone', label: 'Liegend', words: ['liegend', 'prone', 'umgestoßen', 'umgeworfen', 'knocked prone'] },
  { id: 'srd521:condition/restrained', label: 'Festgesetzt', words: ['festgesetzt', 'restrained'] },
  { id: 'srd521:condition/stunned', label: 'Betäubt', words: ['betäubt', 'stunned'] },
  { id: 'srd521:condition/unconscious', label: 'Bewusstlos', words: ['bewusstlos', 'unconscious'] },
]

export const conditionLabel = (id: string) => CONDITIONS.find((c) => c.id === id)?.label ?? id

const wordRe = (w: string) => new RegExp(`(?<![a-zäöüß])${w}(?![a-zäöüß])`, 'i')

/** Sätze, die einen Zustand nicht auslösen: Verneinung, Immunität, Ende, Bedingung auf einen bestehenden Zustand */
const NOT_A_TRIGGER =
  /\b(nicht|kein|keine|immun|endet|enden|beendet|Erfolg|solange|während|bleibt|ignoriert|Vorteil|Nachteil|not|no longer|immune|ends|ended|while|success|advantage|disadvantage|unless)\b/i
/** Formulierungen, die einen Zustand verhängen */
const TRIGGER = /\b(den Zustand|hat den Zustand|erhält den Zustand|ist|sind|wird|werden|umgestoßen|umgeworfen|has the|have the|gains the|is|becomes|knocked)\b/i
/** Sätze, die einen bestehenden Zustand voraussetzen („Solange es gepackt bleibt, …“) */
const CONDITIONAL_SENTENCE = /^(Solange|Während|While|As long as)\b/i

/**
 * Zustände, die ein Text verhängt („hat den Zustand Liegend“, „ist bis zum Ende deines nächsten Zugs
 * vergiftet“, „wird gepackt (Flucht-SG 13)“, „has the Poisoned condition“). Sätze mit Verneinung,
 * Immunität, Ende eines Zustands oder Bedingung („solange es gepackt bleibt“) zählen nicht.
 */
export function conditionsInText(text: string | null | undefined): string[] {
  if (!text) return []
  const clean = text.replace(/[*_>|]/g, ' ').replace(/\s+/g, ' ')
  const found = new Set<string>()
  for (const sentence of clean.split(/(?<=[.!?])\s+/)) {
    // nur der Teil, der sich auf den Fehlschlag/Treffer bezieht: „Bei einem Erfolg …“ abschneiden
    const part = sentence.split(/\b(Bei einem Erfolg|Bei einem erfolgreichen|On a successful|On a success)\b/i)[0]
    if (!TRIGGER.test(part) || CONDITIONAL_SENTENCE.test(part.trim())) continue
    for (const c of CONDITIONS) {
      const w = c.words.find((x) => wordRe(x).test(part))
      if (!w) continue
      // Verneinung o. Ä. im selben Satzteil wie das Zustandswort
      const clause = part.split(/[,;]/).find((x) => wordRe(w).test(x)) ?? part
      if (NOT_A_TRIGGER.test(clause)) continue
      found.add(c.id)
    }
  }
  return [...found]
}

/** Zustandsimmunitäten aus Text („Zustandsimmunitäten Bewusstlos, Vergiftet“, Bogenliste) */
export function conditionIds(text: string | string[] | null | undefined): string[] {
  const t = Array.isArray(text) ? text.join(', ') : (text ?? '')
  return CONDITIONS.filter((c) => c.words.some((w) => wordRe(w).test(t))).map((c) => c.id)
}

/** Zustandsimmunitäten aus „Wichtige Boni“ eines NPC: Abschnitt „Zustandsimmunitäten …“/„Condition Immunities …“ */
export function conditionImmunitiesFromBonuses(text: string | null | undefined): string[] {
  if (!text) return []
  const out = new Set<string>()
  for (const part of text.split(/\s*[·\n]\s*/)) {
    if (/^(zustandsimmunit|condition immunit)/i.test(part)) conditionIds(part.replace(/^\S+\s+(immunities\s+)?/i, '')).forEach((id) => out.add(id))
    // ältere SRD-Importe: „Immunitäten Gift; Vergiftet“
    else if (/^(immunit)/i.test(part) && part.includes(';')) conditionIds(part.split(';')[1]).forEach((id) => out.add(id))
  }
  return [...out]
}

/** Ob ein Ergebnis die Zustände der Aktion auslöst: Treffer, misslungener Rettungswurf, automatisch. */
export const triggersConditions = (status: string) => ['hit', 'crit', 'failed', 'auto'].includes(status)

/** Vorgeschlagene Zustände für ein Ziel: Vorauswahl = ausgelöst und nicht immun; ein Klick schaltet um. */
export function defaultConditions(conditions: string[], triggered: boolean, immune: string[], present: string[]): string[] {
  return triggered ? conditions.filter((c) => !immune.includes(c) && !present.includes(c)) : []
}

// ------------------------------------------------------------------ Größenbedingung

type SizeKey = 'tiny' | 'small' | 'medium' | 'large' | 'huge' | 'gargantuan'
const SIZE_ORDER: SizeKey[] = ['tiny', 'small', 'medium', 'large', 'huge', 'gargantuan']
const SIZE_LABEL: Record<SizeKey, string> = { tiny: 'Winzig', small: 'Klein', medium: 'Mittelgroß', large: 'Groß', huge: 'Riesig', gargantuan: 'Gigantisch' }
const SIZE_WORD: [RegExp, SizeKey][] = [
  [/^(winzig|tiny)/i, 'tiny'],
  [/^(mittelgroß|medium)/i, 'medium'],
  [/^(klein|small)/i, 'small'],
  [/^(groß|large)/i, 'large'],
  [/^(riesig|huge)/i, 'huge'],
  [/^(gigantisch|gargantuan)/i, 'gargantuan'],
]
const sizeOf = (word: string) => SIZE_WORD.find(([re]) => re.test(word))?.[1] ?? null

/** Größenbedingung eines Zustands: höchstens eine Größe oder höchstens `relative` Größen größer als der Handelnde. */
export type SizeLimit = { max: SizeKey } | { relative: number }

/**
 * Größenbedingung im Text einer Aktion („Wenn das Ziel eine Kreatur von höchstens großer Größe ist, wird es
 * gepackt“, „If the target is a Medium or smaller creature, it has the Prone condition“, „no more than one
 * size larger than you“). Nur, wenn die Aktion auch einen Zustand verhängt – sonst null.
 */
export function sizeLimitIn(text: string | null | undefined): SizeLimit | null {
  if (!text) return null
  const t = text.replace(/[*_]/g, '').replace(/\s+/g, ' ')
  if (/(no more than one size larger|höchstens eine Größe größer)/i.test(t)) return { relative: 1 }
  const m =
    /höchstens\s+(winzig|klein|mittelgroß|groß|riesig|gigantisch)\w*\s+Größe/i.exec(t) ??
    /von\s+höchstens\s+(winzig|klein|mittelgroß|groß|riesig|gigantisch)/i.exec(t) ??
    /\b(Tiny|Small|Medium|Large|Huge)\s+or\s+smaller\b/i.exec(t) ??
    /\b(winzig|klein|mittelgroß|groß|riesig)\w*\s+oder\s+kleiner/i.exec(t)
  const size = m ? sizeOf(m[1]) : null
  return size ? { max: size } : null
}

/** Darf der Zustand bei dieser Zielgröße greifen? Unbekannte Größe gilt als mittelgroß. */
export function sizeAllows(limit: SizeLimit | null | undefined, target: string | null | undefined, actor?: string | null): boolean {
  if (!limit) return true
  const rank = (s: string | null | undefined) => SIZE_ORDER.indexOf((SIZE_ORDER.includes(s as SizeKey) ? s : 'medium') as SizeKey)
  if ('max' in limit) return rank(target) <= rank(limit.max)
  return rank(target) <= rank(actor) + limit.relative
}

/** „höchstens Groß“ bzw. „höchstens eine Größe größer“ */
export function sizeLimitText(limit: SizeLimit): string {
  return 'max' in limit ? `höchstens ${SIZE_LABEL[limit.max]}` : limit.relative === 1 ? 'höchstens eine Größe größer' : `höchstens ${limit.relative} Größen größer`
}
