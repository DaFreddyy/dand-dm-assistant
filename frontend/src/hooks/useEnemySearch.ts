import { useQueryClient } from '@tanstack/react-query'
import type { NPC } from '@/api/entities'
import { useNpcs } from '@/api/entities'
import { type LibraryMonster, useCopyFromLibrary, useMonsterLibrary } from '@/api/library'
import { type StatTemplate, useCreateStatTemplate, useNpcFromTemplate, useStatTemplates } from '@/api/statTemplates'
import { creatureToTemplate } from '@/rules/creatureToNpc'
import { useRulebooks } from '@/rules/useRulebooks'
import { useRules } from '@/stores/rules'

/** Ein Treffer im gemeinsamen Gegner-Suchfeld – aus Kampagne, Vorlagen, Bibliothek oder Regelwerk */
export type EnemyHit =
  | { source: 'npc'; key: string; name: string; sub: string; npc: NPC }
  | { source: 'template'; key: string; name: string; sub: string; template: StatTemplate }
  | { source: 'library'; key: string; name: string; sub: string; monster: LibraryMonster }
  | { source: 'srd'; key: string; name: string; sub: string; ruleId: string }

export const SOURCE_LABEL: Record<EnemyHit['source'], string> = {
  npc: 'Kampagne',
  template: 'Vorlage',
  library: 'Bibliothek',
  srd: 'Regelwerk',
}

const hg = (c: string | null | undefined) => (c ? `HG ${c}` : '')
const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ')

/**
 * Sucht Gegner in allen Quellen gleichzeitig. Was schon in der Kampagne ist, erscheint nur einmal:
 * eine Vorlage mit Gegnertyp als NPC, ein kopiertes Bibliotheks-/SRD-Monster als Vorlage.
 */
export function useEnemySearch(cid: number | null, query: string, { limit = 12, excludeNpcIds = new Set<number>() } = {}) {
  const { data: npcs = [] } = useNpcs(cid)
  const { data: templates = [] } = useStatTemplates(cid)
  const { data: library } = useMonsterLibrary()
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)

  const q = query.trim().toLowerCase()
  if (q.length < 1) return []
  const has = (...texts: (string | null | undefined)[]) => texts.some((t) => t?.toLowerCase().includes(q))

  const genericFor = new Set(npcs.filter((n) => n.is_generic && n.template_id).map((n) => n.template_id))
  const copied = new Set(templates.map((t) => t.source_rule_id).filter(Boolean))

  const fromNpcs: EnemyHit[] = npcs
    .filter((n) => !excludeNpcIds.has(n.id) && has(n.name, n.title))
    .map((n) => ({ source: 'npc', key: `npc:${n.id}`, name: n.name, sub: join(n.is_generic ? 'Gegnertyp' : 'NPC', hg(n.challenge)), npc: n }))
  const fromTemplates: EnemyHit[] = templates
    .filter((t) => !genericFor.has(t.id) && has(t.name, t.creature_type))
    .map((t) => ({ source: 'template', key: `tpl:${t.id}`, name: t.name, sub: join(t.creature_type, hg(t.challenge)), template: t }))
  const fromLibrary: EnemyHit[] = (library?.monsters ?? [])
    .filter((m) => !copied.has(m.id) && has(m.name, m.family, m.creature_type))
    .map((m) => ({ source: 'library', key: `lib:${m.id}`, name: m.name, sub: join(m.creature_type, hg(m.challenge)), monster: m }))
  const fromSrd: EnemyHit[] =
    q.length >= 2
      ? books[lang].search
          .search(query, { filter: 'kreatur', limit: 6 })
          .filter((h) => !copied.has(h.id))
          .map((h) => ({ source: 'srd', key: `srd:${h.id}`, name: h.titel, sub: 'SRD-Kreatur', ruleId: h.id }))
      : []

  // Treffer, deren Name mit der Eingabe beginnt, zuerst – innerhalb der Quellen-Reihenfolge
  const starts = (h: EnemyHit) => (h.name.toLowerCase().startsWith(q) ? 0 : 1)
  return [...fromNpcs, ...fromTemplates, ...fromLibrary, ...fromSrd]
    .map((h, i) => ({ h, i }))
    .sort((a, b) => starts(a.h) - starts(b.h) || a.i - b.i)
    .slice(0, limit)
    .map(({ h }) => h)
}

/** Treffer, aus dem sich eine Vorlage machen lässt: vorhandene Vorlage, Bibliothek oder Regelwerk */
export type TemplateHit = Extract<EnemyHit, { source: 'template' | 'library' | 'srd' }>

/**
 * Sucht Vorlagen in allen Quellen: zentrale Vorlagen, Monster-Bibliothek und Regelwerk.
 * Schon übernommene Bibliotheks-/SRD-Monster erscheinen nur als Vorlage.
 */
export function useTemplateSearch(query: string, { limit = 12 } = {}): TemplateHit[] {
  const { data: templates = [] } = useStatTemplates()
  const { data: library } = useMonsterLibrary()
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)

  const q = query.trim().toLowerCase()
  if (q.length < 1) return []
  const has = (...texts: (string | null | undefined)[]) => texts.some((t) => t?.toLowerCase().includes(q))
  const copied = new Set(templates.map((t) => t.source_rule_id).filter(Boolean))

  const hits: TemplateHit[] = [
    ...templates
      .filter((t) => has(t.name, t.creature_type))
      .map((t): TemplateHit => ({ source: 'template', key: `tpl:${t.id}`, name: t.name, sub: join(t.creature_type, hg(t.challenge)), template: t })),
    ...(library?.monsters ?? [])
      .filter((m) => !copied.has(m.id) && has(m.name, m.family, m.creature_type))
      .map((m): TemplateHit => ({ source: 'library', key: `lib:${m.id}`, name: m.name, sub: join(m.creature_type, hg(m.challenge)), monster: m })),
    ...(q.length >= 2
      ? books[lang].search
          .search(query, { filter: 'kreatur', limit: 6 })
          .filter((h) => !copied.has(h.id))
          .map((h): TemplateHit => ({ source: 'srd', key: `srd:${h.id}`, name: h.titel, sub: 'SRD-Kreatur', ruleId: h.id }))
      : []),
  ]
  const starts = (h: TemplateHit) => (h.name.toLowerCase().startsWith(q) ? 0 : 1)
  return hits
    .map((h, i) => ({ h, i }))
    .sort((a, b) => starts(a.h) - starts(b.h) || a.i - b.i)
    .slice(0, limit)
    .map(({ h }) => h)
}

/** Macht aus einem Treffer eine (zentrale) Vorlage: Bibliothek/SRD werden dabei übernommen. */
export function useResolveTemplate(cid: number | null) {
  const { data: templates = [] } = useStatTemplates()
  const copy = useCopyFromLibrary(cid ?? 0)
  const create = useCreateStatTemplate()
  const books = useRulebooks()
  const lang = useRules((s) => s.lang)

  async function resolve(hit: TemplateHit): Promise<StatTemplate> {
    switch (hit.source) {
      case 'template':
        return hit.template
      case 'library':
        return copy.mutateAsync(hit.monster.id)
      case 'srd': {
        const existing = templates.find((t) => t.source_rule_id === hit.ruleId)
        if (existing) return existing
        const rule = books[lang].rules.get(hit.ruleId) ?? books[lang === 'de' ? 'en' : 'de'].rules.get(hit.ruleId)
        if (!rule) throw new Error('Kreatur nicht gefunden')
        return create.mutateAsync(creatureToTemplate(rule, lang))
      }
    }
  }

  return { resolve, busy: copy.isPending || create.isPending }
}

/**
 * Macht aus einem Treffer einen NPC der Kampagne und liefert ihn zurück. Fehlendes wird angelegt:
 * Bibliothek/SRD → Vorlage → Gegnertyp. Ein schon vorhandener Gegnertyp zur Vorlage wird wiederverwendet.
 */
export function useResolveEnemy(cid: number) {
  const qc = useQueryClient()
  const { data: npcs = [] } = useNpcs(cid)
  const toTemplate = useResolveTemplate(cid)
  const fromTemplate = useNpcFromTemplate()

  async function npcForTemplate(t: StatTemplate): Promise<NPC> {
    const existing = npcs.find((n) => n.is_generic && n.template_id === t.id)
    if (existing) return existing
    const npc = await fromTemplate.mutateAsync({ templateId: t.id, is_generic: true })
    await qc.invalidateQueries({ queryKey: ['npcs'] })
    return npc
  }

  async function resolve(hit: EnemyHit): Promise<NPC> {
    if (hit.source === 'npc') return hit.npc
    return npcForTemplate(await toTemplate.resolve(hit))
  }

  return { resolve, busy: toTemplate.busy || fromTemplate.isPending }
}
