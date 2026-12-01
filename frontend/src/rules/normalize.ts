import type { Lang } from './types'

const STOP_WORDS: Record<Lang, Set<string>> = {
  de: new Set(
    'der die das den dem des ein eine einen einem einer und oder zu im in mit von für bei auf ist sind wird werden du dich dir deine deinen sie es als an aus nicht kann'.split(
      ' ',
    ),
  ),
  en: new Set('the a an and or to of in on at for with by is are be you your it its as from that this can not'.split(' ')),
}

const stripDiacritics = (word: string) =>
  word
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ß/g, 'ss')

/**
 * Normalisiert ein Wort für Index UND Suche (immer symmetrisch):
 * DE: Umlaute und ae/oe/ue gleich behandelt · EN: einfacher Plural-Stemmer.
 * `null` = nicht indexieren (Stoppwort).
 */
export function normalizeTerm(word: string, lang: Lang, dropStopWords = true): string | null {
  let w = stripDiacritics(word.toLowerCase())
  if (lang === 'de') w = w.replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
  else if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1)
  if (dropStopWords && STOP_WORDS[lang].has(w)) return null
  return w || null
}

export function tokenize(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

/** Suffixe der Titelwörter ab 4 Zeichen – „angriff“ findet so auch „Gelegenheitsangriff“. */
export function titleSuffixes(title: string): string[] {
  const parts: string[] = []
  for (const word of tokenize(title)) {
    const w = word.toLowerCase()
    for (let i = 1; i <= w.length - 4; i++) parts.push(w.slice(i))
  }
  return parts
}

/** URL-/ID-tauglicher Slug (ä → ae). */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
