/**
 * Gespeichertes Textformat: Klartext mit Verweisen [[typ:id|Anzeige]], Absätze durch Zeilenumbruch.
 * Der Editor (TipTap) arbeitet mit einem Dokumentbaum – hier die Umwandlung in beide Richtungen.
 */

export const LINK_RE = /\[\[([a-z_]+):([^\]|]+)(?:\|([^\]]*))?\]\]/g

export type EntityType =
  | 'pc'
  | 'npc'
  | 'faction'
  | 'session'
  | 'interaction'
  | 'thread'
  | 'location'
  | 'map'
  | 'adventure'
  | 'scene'
  | 'quest'
  | 'house_rule'
  | 'handout'
  | 'timeline_event'
  | 'stat_template'
  | 'random_table'

export interface Segment {
  text?: string
  link?: { type: string; id: string; label: string }
}

/** Zerlegt eine Zeile in Text- und Verweis-Stücke. */
export function parseLine(line: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of line.matchAll(LINK_RE)) {
    if (m.index > last) out.push({ text: line.slice(last, m.index) })
    out.push({ link: { type: m[1], id: m[2], label: m[3] ?? m[2] } })
    last = m.index + m[0].length
  }
  if (last < line.length) out.push({ text: line.slice(last) })
  return out
}

interface JSONNode {
  type: string
  text?: string
  attrs?: Record<string, unknown>
  content?: JSONNode[]
}

export function toDoc(value: string | null | undefined): JSONNode {
  const lines = (value ?? '').split('\n')
  return {
    type: 'doc',
    content: lines.map((line) => {
      const content = parseLine(line).map<JSONNode>((s) =>
        s.link
          ? { type: 'mention', attrs: { id: `${s.link.type}:${s.link.id}`, label: s.link.label } }
          : { type: 'text', text: s.text },
      )
      return content.length ? { type: 'paragraph', content } : { type: 'paragraph' }
    }),
  }
}

/** Anzeigenamen dürfen weder | noch ] enthalten, sonst bricht das Format. */
const cleanLabel = (label: string) => label.replace(/[|\]\n]/g, ' ').trim()

export function fromDoc(doc: JSONNode): string {
  const lines = (doc.content ?? []).map((p) =>
    (p.content ?? [])
      .map((n) => {
        if (n.type === 'mention') return `[[${n.attrs?.id}|${cleanLabel(String(n.attrs?.label ?? ''))}]]`
        if (n.type === 'hardBreak') return '\n'
        return n.text ?? ''
      })
      .join(''),
  )
  return lines.join('\n').replace(/\s+$/, '')
}

/** „npc:12“ → {npc, 12}; Regel-IDs enthalten selbst Doppelpunkte („regel:srd521:condition/prone“). */
export function splitMentionId(value: string): { type: string; id: string } {
  const i = value.indexOf(':')
  return i < 0 ? { type: value, id: '' } : { type: value.slice(0, i), id: value.slice(i + 1) }
}

/** Verweise durch Anzeigenamen ersetzen und Hervorhebungen entfernen (für Vorschauen, Tab-Titel, Spieleransicht). */
export function plainText(value: string | null | undefined): string {
  return stripMarks((value ?? '').replace(LINK_RE, (_m, _t, id, label) => label ?? id))
}

// ------------------------------------------------------------------ einfache Hervorhebungen

/** **fett** und _kursiv_ (nur an Wortgrenzen, damit snake_case-Wörter bleiben) */
const MARK_RE = /\*\*([^*\n]+?)\*\*|(?<![\p{L}\d_])_([^_\n]+?)_(?![\p{L}\d_])/gu

export type MarkSegment = { text: string; bold?: boolean; italic?: boolean }

/** Text in Stücke mit fett (zwei Sternchen) und kursiv (Unterstriche) zerlegen – für Notizen, Dialoge, importierte Texte. */
export function markSegments(text: string): MarkSegment[] {
  const out: MarkSegment[] = []
  let last = 0
  for (const m of text.matchAll(MARK_RE)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2], italic: true })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

export function stripMarks(text: string): string {
  return text.replace(MARK_RE, (_m, bold, italic) => bold ?? italic)
}

/** Listenzeile „- …“ oder „• …“ → Inhalt, sonst null */
export function bulletOf(line: string): string | null {
  const m = /^\s*[-•]\s+(.*)$/.exec(line)
  return m ? m[1] : null
}

/** Ziel-URL eines Verweises in der App. */
export function entityPath(type: string, id: string | number): string | null {
  switch (type) {
    case 'pc':
      return `/spieler/${id}`
    case 'npc':
      return `/npcs/${id}`
    case 'faction':
      return `/fraktionen/${id}`
    case 'session':
      return `/sitzungen/${id}`
    case 'location':
      return `/orte/${id}`
    case 'map':
      return `/karten/${id}`
    case 'adventure':
      return `/abenteuer/${id}`
    case 'scene':
      return `/szenen/${id}`
    case 'quest':
      return `/quests/${id}`
    case 'house_rule':
      return `/regeln?id=${encodeURIComponent(`custom:house/${id}`)}`
    case 'handout':
      return `/handouts/${id}`
    case 'interaction':
      return `/gedaechtnis?eintrag=${id}`
    case 'timeline_event':
      return `/zeitleiste?ereignis=${id}`
    case 'stat_template':
      return `/vorlagen/${id}`
    case 'random_table':
      return `/tabellen/${id}`
    case 'thread':
      return `/gedaechtnis#faeden`
    default:
      return null
  }
}

export const ENTITY_LABEL: Record<EntityType, string> = {
  pc: 'Spielercharakter',
  npc: 'NPC',
  faction: 'Fraktion',
  session: 'Sitzung',
  interaction: 'Begegnung',
  thread: 'Offener Faden',
  location: 'Ort',
  map: 'Karte',
  adventure: 'Abenteuer',
  scene: 'Szene',
  quest: 'Quest',
  house_rule: 'Hausregel',
  handout: 'Handout',
  timeline_event: 'Ereignis',
  stat_template: 'Vorlage',
  random_table: 'Zufallstabelle',
}
