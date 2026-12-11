import { LayoutTemplate, Scale, UserPlus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { type NPC, useNpcs } from '@/api/entities'
import {
  STAT_FIELDS,
  type StatTemplate,
  type StatTemplatePatch,
  useCreateStatTemplate,
  useNpcFromTemplate,
  useStatTemplate,
  useStatTemplates,
  useUpdateStatTemplate,
} from '@/api/statTemplates'
import { EntityHeader } from '@/components/EntityHeader'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { MonsterLibrary } from '@/components/MonsterLibrary'
import { MonsterLore } from '@/components/MonsterLore'
import { mediaUrl } from '@/api/client'
import { asDetails } from '@/lib/monster'
import { RichTextField } from '@/components/RichText'
import { StatBlock } from '@/components/StatBlock'
import { StatFields } from '@/components/StatFields'
import { isLibraryId, libraryFile } from '@/lib/library'
import { startTemplateDrag, templateSummary } from '@/lib/templates'
import { TextField } from '@/components/fields'
import { Button, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { useApp } from '@/stores/app'
import { useRules } from '@/stores/rules'
import { useToasts } from '@/stores/toast'

export function TemplateListPage() {
  useTab('Vorlagen')
  const cid = useApp((s) => s.campaignId)!
  const { data: templates = [] } = useStatTemplates(cid)
  const create = useCreateStatTemplate(cid)
  const navigate = useNavigate()
  const openRule = useRules((s) => s.openRule)
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const filtered = templates.filter(
    (t) => !needle || t.name.toLowerCase().includes(needle) || (t.creature_type ?? '').toLowerCase().includes(needle),
  )

  async function onCreate() {
    const t = await create.mutateAsync({ name: 'Neue Vorlage' })
    navigate(`/vorlagen/${t.id}`)
  }
  useHotkey('alt+n', onCreate)

  return (
    <>
      <ListLayout
        title="Vorlagen"
        count={templates.length}
        search={q}
        onSearch={setQ}
        onCreate={onCreate}
        createLabel="Vorlage"
        filters={
          <Button variant="ghost" onClick={() => openRule()} title="Kreatur im Regelwerk suchen (Alt+R) – „Als Vorlage“ an der Karte übernimmt die Werte">
            <Scale className="size-4" /> Aus dem Regelwerk
          </Button>
        }
        empty={
          <EmptyState
            icon={<LayoutTemplate />}
            text="Noch keine Vorlagen. Stat-Blöcke wie „Wache“ oder „Banditenhauptmann“ einmal anlegen und dann auf beliebig viele NPCs ziehen – oder eine Kreatur aus den Regeln „Als Vorlage“ übernehmen. Vorlagen gelten in allen Kampagnen."
            action={<Button onClick={onCreate}>Erste Vorlage anlegen</Button>}
          />
        }
      >
        <p className="text-sm text-muted">
          NPCs übernehmen die Werte einer Vorlage und bleiben einzeln anpassbar. Ziehen: in der NPC-Liste auf einen NPC, im
          Stat-Block eines NPCs oder in der Szene auf die Beteiligten.
        </p>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
          {filtered.map((t) => (
            <Link
              key={t.id}
              to={`/vorlagen/${t.id}`}
              draggable
              onDragStart={(e) => startTemplateDrag(e, t)}
              className="rounded-lg border border-border bg-panel p-4 hover:border-accent"
            >
              <div className="flex items-baseline gap-2">
                <span className="truncate font-semibold">{t.name}</span>
                {t.npc_count > 0 && (
                  <span className="ml-auto shrink-0 text-xs text-muted" title="verknüpfte NPCs">
                    <Users className="mr-0.5 inline size-3" />
                    {t.npc_count}
                  </span>
                )}
              </div>
              {t.creature_type && <div className="truncate text-xs text-muted italic">{t.creature_type}</div>}
              <div className="mt-1 text-xs text-muted tabular-nums">{templateSummary(t) || 'noch keine Werte'}</div>
            </Link>
          ))}
        </div>
      </ListLayout>
      <div className="mx-auto max-w-6xl px-8 pb-8">
        <MonsterLibrary campaignId={cid} filter={q} />
      </div>
    </>
  )
}

export function TemplateDetailPage() {
  const id = Number(useParams().id)
  const { data: template, isError } = useStatTemplate(id)
  if (isError) return <div className="p-8 text-muted">Vorlage nicht gefunden.</div>
  if (!template) return null
  return <TemplateEditor key={template.id} template={template} />
}

function TemplateEditor({ template }: { template: StatTemplate }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateStatTemplate(template.id)
  const { draft, set, state, flush } = useEntityDraft<StatTemplate>(template, (p) => update.mutateAsync(p as StatTemplatePatch))
  const { data: npcs = [] } = useNpcs(cid)
  const linked = npcs.filter((n) => n.template_id === template.id)
  const fromTemplate = useNpcFromTemplate()
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)
  const openRule = useRules((s) => s.openRule)
  useTab(draft.name)

  async function createNpc(isGeneric: boolean) {
    await flush()
    const npc = await fromTemplate.mutateAsync({ templateId: template.id, is_generic: isGeneric })
    toast(`NPC „${npc.name}“ aus der Vorlage angelegt`)
    navigate(`/npcs/${npc.id}#werte`)
  }

  // Vorschau im Stat-Block-Stil (gleiche Darstellung wie bei NPCs)
  const preview = { ...draft, title: draft.creature_type } as unknown as NPC

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      <EntityHeader
        kind="stat-templates"
        id={template.id}
        listPath="/vorlagen"
        name={draft.name}
        onName={(v) => set('name', v)}
        saveState={state}
        subtitle={
          <>
            Stat-Vorlage
            {template.npc_count > 0 && ` · von ${template.npc_count} NPC${template.npc_count === 1 ? '' : 's'} genutzt`}
          </>
        }
        actions={
          <>
            <Button size="sm" onClick={() => createNpc(true)} disabled={fromTemplate.isPending} title="Neuer Gegnertyp (z. B. für Szenen mit mehreren Gegnern)">
              <UserPlus className="size-4" /> Als Gegner anlegen
            </Button>
            <Button size="sm" variant="ghost" onClick={() => createNpc(false)} disabled={fromTemplate.isPending} title="Neuer benannter NPC mit diesen Werten">
              <UserPlus className="size-4" /> Als NPC anlegen
            </Button>
          </>
        }
      />

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <TextField
            label="Art"
            value={draft.creature_type}
            onChange={(v) => set('creature_type', v)}
            placeholder="Mittelgroßer Humanoide, neutral"
          />
          <StatFields values={draft} set={(k, v) => set(k, v as never)} />
          <RichTextField label="Notizen (Taktik, Varianten, Quelle)" value={draft.notes} onChange={(v) => set('notes', v)} />
          <MonsterLore details={asDetails(template.details)} />
          {isLibraryId(template.source_rule_id) && (
            <p className="text-xs text-muted">
              Kopiert aus der Monster-Bibliothek: <span className="font-mono">{libraryFile(template.source_rule_id)}</span>. Änderungen hier
              gelten für die Vorlage in allen Kampagnen, nicht für die Datei.
            </p>
          )}
          {template.source_rule_id && !isLibraryId(template.source_rule_id) && (
            <p className="text-xs text-muted">
              Übernommen aus dem Regelwerk:{' '}
              <button className="text-accent hover:underline" onClick={() => openRule(template.source_rule_id!)}>
                Regelkarte öffnen
              </button>
            </p>
          )}
        </div>
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <div>
            <Label>Vorschau</Label>
            {template.portrait_media_id && (
              <img src={mediaUrl(template.portrait_media_id, 'preview')} alt={draft.name} className="mb-2 max-h-72 w-full rounded-md object-contain" />
            )}
            <StatBlock npc={preview} details={asDetails(template.details)} />
          </div>
          <div>
            <Label>Verknüpfte NPCs</Label>
            {linked.length === 0 ? (
              <p className="text-xs text-muted">Noch kein NPC nutzt diese Vorlage. Ziehe sie in der NPC-Liste auf einen NPC.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {linked.map((n) => (
                  <li key={n.id}>
                    <Link to={`/npcs/${n.id}#werte`} className="hover:text-accent hover:underline">
                      {n.name}
                    </Link>
                    {deviations(n, draft) > 0 && (
                      <span className="ml-1.5 text-xs text-muted">
                        ({deviations(n, draft)} eigene{deviations(n, draft) === 1 ? 'r Wert' : ' Werte'})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-[11px] text-muted">Änderungen an der Vorlage gelten für alle Felder, die ein NPC nicht selbst überschreibt.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/** Felder, die ein NPC selbst setzt, obwohl die Vorlage einen Wert hätte */
function deviations(n: NPC, t: StatTemplate): number {
  const inherited = new Set(n.inherited ?? [])
  const keys = [...STAT_FIELDS, 'actions'] as const
  return keys.filter((k) => {
    const v = t[k]
    const has = Array.isArray(v) ? v.length > 0 : v != null && v !== ''
    return has && !inherited.has(k)
  }).length
}
