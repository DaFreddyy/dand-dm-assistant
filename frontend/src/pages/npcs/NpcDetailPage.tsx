import { Eye, LayoutTemplate, Link2, Link2Off, Plus, RotateCcw, Save } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { type NPC, type NPCPatch, useFactions, useNpc, useUpdateNpc } from '@/api/entities'
import { RichTextField, RichTextView } from '@/components/RichText'
import { ReadBlock, ReadEmptyHint, ReadFacts, ReadModeButton } from '@/components/ReadView'
import { useReadMode } from '@/hooks/useReadMode'
import { presenceLabel } from '@/lib/locationNpcs'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { Badge, EntityHeader } from '@/components/EntityHeader'
import { PresentButton } from '@/components/PresentButton'
import { SectionTabs, TextField, Toggle } from '@/components/fields'
import { StatBlock } from '@/components/StatBlock'
import { type Inheritance, StatFields } from '@/components/StatFields'
import { TemplatePalette } from '@/components/TemplateDnD'
import { useApplyTemplate, useTemplateDrop } from '@/hooks/useTemplateDrop'
import { useDetachTemplate, useNpcToTemplate, useStatTemplate } from '@/api/statTemplates'
import { useToasts } from '@/stores/toast'
import { AttitudeHistory } from '@/components/AttitudeHistory'
import { LocationSelect } from '@/components/LocationSelect'
import { AttitudeMatrix } from '@/components/AttitudeMatrix'
import { Timeline } from '@/components/Timeline'
import { Button, Kbd, Label } from '@/components/ui'
import { useCapture } from '@/stores/capture'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useSection } from '@/hooks/useSection'
import { useTab } from '@/hooks/useTab'
import { NPC_STATUS, type NpcStatus } from '@/lib/dnd'
import { cn } from '@/lib/utils'
import { type Location, useLocations } from '@/api/world'
import { NpcPresenceEditor } from '@/components/NpcPresenceEditor'
import { useApp } from '@/stores/app'

export function NpcDetailPage() {
  const id = Number(useParams().id)
  const { data: npc, isError } = useNpc(id)
  if (isError) return <div className="p-8 text-muted">NPC nicht gefunden.</div>
  if (!npc) return null
  // Neu aufbauen, wenn sich die Vorlage ändert – dann gelten andere Werte
  return <NpcEditor key={`${npc.id}:${npc.template_id ?? ''}`} npc={npc} />
}

const SECTIONS = ['rollenspiel', 'werte', 'begegnungen', 'geheim', 'spieler'] as const
type Section = (typeof SECTIONS)[number]

const selectClass = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm'

function NpcEditor({ npc }: { npc: NPC }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateNpc(npc.id)
  const { data: factions = [] } = useFactions(cid)
  const { data: locations = [] } = useLocations(cid)
  const { draft, set, replace, state, flush } = useEntityDraft<NPC>(npc, (patch) => update.mutateAsync(patch as NPCPatch))
  const { data: template } = useStatTemplate(npc.template_id)
  const inheritance: Inheritance | undefined =
    template && npc.template_id
      ? {
          template,
          inherited: new Set(npc.inherited ?? []),
          onReset: async (key) => {
            await flush()
            replace(key, template[key] as never)
            await update.mutateAsync({ [key]: null } as NPCPatch)
          },
        }
      : undefined
  const [section, setSection] = useSection<Section>(SECTIONS, 'rollenspiel')
  const openCapture = useCapture((s) => s.openCapture)
  useTab(draft.name)

  const status = NPC_STATUS[draft.status ?? 'alive']
  const faction = factions.find((f) => f.id === draft.faction_id)
  const read = useReadMode(npcIsEmpty(npc), flush)
  // Doppelklick in der Leseansicht: passenden Reiter öffnen und das Feld fokussieren
  const editField = (field: string) => {
    setSection(FIELD_SECTION[field] ?? 'rollenspiel')
    read.edit(field)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-8">
      <EntityHeader
        kind="npcs"
        id={npc.id}
        listPath="/npcs"
        name={draft.name}
        onName={(v) => set('name', v)}
        portraitId={draft.portrait_media_id}
        onPortrait={(v) => set('portrait_media_id', v)}
        saveState={state}
        actions={
          <>
            <ReadModeButton editing={read.editing} onEdit={() => read.edit()} onDone={read.done} />
            <PresentButton
              body={{ mode: 'portrait', npc_id: npc.id }}
              label="Porträt zeigen"
              toastText="Porträt wird gezeigt – Name nur, wenn bekannt"
              title="Spieler sehen Porträt, öffentlichen Namen (sonst „Unbekannte Gestalt“) und öffentliche Beschreibung"
            />
          </>
        }
        subtitle={
          <>
            {draft.title || 'NPC'}
            {faction && (
              <>
                {' · '}
                <Link to={`/fraktionen/${faction.id}`} className="hover:text-accent hover:underline">
                  {faction.name}
                </Link>
              </>
            )}
          </>
        }
        badges={
          <>
            <Badge className={status.className}>{status.label}</Badge>
            {draft.is_generic && <Badge>Gegnertyp</Badge>}
            {npc.template_name && npc.template_id && (
              <Link to={`/vorlagen/${npc.template_id}`}>
                <Badge className="hover:border-accent">
                  <LayoutTemplate className="mr-1 size-3" /> Vorlage: {npc.template_name}
                </Badge>
              </Link>
            )}
            {draft.known_to_players && (
              <Badge className="border-accent/40 text-accent">
                <Eye className="mr-1 size-3" /> den Spielern bekannt
              </Badge>
            )}
          </>
        }
      />

      {!read.editing && (
        <NpcRead
          npc={draft}
          locations={locations}
          onEdit={editField}
          onEncounters={() => {
            setSection('begegnungen')
            read.edit()
          }}
        />
      )}
      {read.editing && (
      <>
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Titel / Beruf" value={draft.title} onChange={(v) => set('title', v)} />
        <div>
          <Label htmlFor="npc-faction">Fraktion</Label>
          <select
            id="npc-faction"
            className={selectClass}
            value={draft.faction_id ?? ''}
            onChange={(e) => set('faction_id', e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">– keine –</option>
            {factions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="npc-status">Status</Label>
          <select
            id="npc-status"
            className={selectClass}
            value={draft.status ?? 'alive'}
            onChange={(e) => set('status', e.target.value as NpcStatus)}
          >
            {Object.entries(NPC_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="npc-home">Ansässig in</Label>
          <LocationSelect id="npc-home" value={draft.home_location_id} onChange={(v) => set('home_location_id', v)} />
        </div>
        <div>
          <Label htmlFor="npc-current">Hält sich gerade auf in</Label>
          <LocationSelect id="npc-current" value={draft.current_location_id} onChange={(v) => set('current_location_id', v)} emptyLabel="– unbekannt –" />
        </div>
        <div className="flex items-end pb-2">
          <Toggle
            label="Gegnertyp"
            hint="z. B. „Bandit“ – mehrfach einsetzbar"
            checked={draft.is_generic ?? false}
            onChange={(v) => set('is_generic', v)}
          />
        </div>
        <NpcPresenceEditor npc={npc} locations={locations} />
      </section>

      <SectionTabs<Section>
        tabs={[
          { key: 'rollenspiel', label: 'Rollenspiel' },
          { key: 'werte', label: 'Stat-Block' },
          { key: 'begegnungen', label: 'Begegnungen & Haltung' },
          { key: 'geheim', label: 'Geheimnisse & DM-Notizen', tone: 'secret' },
          { key: 'spieler', label: 'Für Spieler' },
        ]}
        active={section}
        onChange={setSection}
      />

      {section === 'rollenspiel' && (
        <div className="grid gap-4 md:grid-cols-2">
          <RichTextField label="Aussehen" value={draft.appearance} onChange={(v) => set('appearance', v)} />
          <RichTextField
            label="Stimme & Eigenheiten"
            value={draft.voice}
            onChange={(v) => set('voice', v)}
            placeholder="Spricht langsam, kaut auf einem Halm, nennt alle „Freundchen“ …"
          />
          <RichTextField label="Motivation" value={draft.motivation} onChange={(v) => set('motivation', v)} />
          <RichTextField label="Hintergrundgeschichte" value={draft.backstory} onChange={(v) => set('backstory', v)} />
          <div className="md:col-span-2">
            <RichTextField
              label="Dialoge & typische Sätze"
              rows={6}
              tone="secret"
              value={draft.dialogue}
              onChange={(v) => set('dialogue', v)}
              placeholder={'**Begrüßung**\n- „Ihr seid nicht von hier. Gut.“\n\n**Wenn bedroht** _(lügt)_\n- „Ich weiß von nichts!“'}
            />
          </div>
        </div>
      )}

      {section === 'werte' && (
        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-5">
            <TemplateLink npc={npc} flush={flush} />
            <StatFields values={draft} set={(k, v) => set(k, v as never)} inheritance={inheritance} />
          </div>
          <div className="lg:sticky lg:top-4 lg:self-start">
            <Label>Vorschau</Label>
            <StatBlock npc={draft} />
          </div>
        </div>
      )}

      {section === 'begegnungen' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Haltung</h2>
            <Button onClick={() => openCapture({ npc_ids: [npc.id] })}>
              <Plus className="size-4" /> Begegnung <Kbd>Alt I</Kbd>
            </Button>
          </div>
          <AttitudeMatrix npcIds={[npc.id]} />
          <AttitudeHistory npcId={npc.id} />
          <h2 className="text-lg font-semibold">Begegnungen</h2>
          <Timeline filters={{ npc_id: npc.id }} emptyText="Die Gruppe ist diesem NPC noch nicht begegnet." />
        </div>
      )}

      {section === 'geheim' && (
        <div className="grid gap-4 md:grid-cols-2">
          <RichTextField label="Geheimnisse" tone="secret" rows={8} value={draft.secrets} onChange={(v) => set('secrets', v)} />
          <RichTextField label="DM-Notizen" tone="secret" rows={8} value={draft.dm_notes} onChange={(v) => set('dm_notes', v)} />
          <DmOnlyHint />
        </div>
      )}

      {section === 'spieler' && (
        <div className="max-w-2xl space-y-4">
          <Toggle
            label="Den Spielern bekannt"
            hint="Nur bekannte NPCs erscheinen später in der Spieleransicht – mit den Angaben unten, nie mit Geheimnissen oder Werten."
            checked={draft.known_to_players ?? false}
            onChange={(v) => set('known_to_players', v)}
          />
          <TextField
            label="Name, wie die Gruppe ihn kennt"
            value={draft.public_name}
            onChange={(v) => set('public_name', v)}
            placeholder={`leer = „${draft.name}“, z. B. „Der Mann mit der Narbe“`}
          />
          <RichTextField
            label="Was die Gruppe über den NPC weiß"
            value={draft.public_description}
            onChange={(v) => set('public_description', v)}
          />
        </div>
      )}
      </>
      )}
    </div>
  )
}

/** Fast leer → gleich im Formular öffnen */
function npcIsEmpty(n: NPC) {
  return ![n.title, n.appearance, n.voice, n.motivation, n.backstory, n.dialogue, n.secrets, n.dm_notes, n.public_description].some((v) => v?.trim()) && !n.template_id && !n.hp_max
}

/** In welchem Reiter steht ein Feld (Beschriftung im Formular)? */
const FIELD_SECTION: Record<string, Section> = {
  Geheimnisse: 'geheim',
  'DM-Notizen': 'geheim',
  'Was die Gruppe über den NPC weiß': 'spieler',
  'Name, wie die Gruppe ihn kennt': 'spieler',
}

/**
 * Leseansicht des NPCs (Phase 3): oben, was man am Tisch braucht – Stimme, Motivation, Dialoge;
 * daneben Geheimnisse und Werte. Doppelklick auf einen Abschnitt öffnet das Feld im Formular.
 */
function NpcRead({ npc, locations, onEdit, onEncounters }: { npc: NPC; locations: Location[]; onEdit: (field: string) => void; onEncounters: () => void }) {
  const places = locations.flatMap((l) => (l.npcs ?? []).filter((e) => e.npc_id === npc.id).map((e) => ({ l, e })))
  const home = locations.find((l) => l.id === npc.home_location_id)
  const now = locations.find((l) => l.id === npc.current_location_id)
  const hasStats = !!(npc.hp_max || npc.ac || npc.template_id)
  const known = npc.known_to_players
  const left = [npc.voice, npc.motivation, npc.dialogue, npc.appearance, npc.backstory].some((v) => v?.trim())
  return (
    <div className="space-y-4" data-testid="npc-read">
      <ReadFacts
        items={[
          home && (
            <>
              wohnt in <Link className="text-fg hover:text-accent" to={`/orte/${home.id}`}>{home.name}</Link>
            </>
          ),
          now && now.id !== home?.id && (
            <>
              gerade in <Link className="text-fg hover:text-accent" to={`/orte/${now.id}`}>{now.name}</Link>
            </>
          ),
          ...places.map(({ l, e }) => (
            <>
              anzutreffen: <Link className="text-fg hover:text-accent" to={`/orte/${l.id}`}>{l.name}</Link>
              {presenceLabel(e) && ` (${presenceLabel(e)})`}
            </>
          )),
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="space-y-3">
          <ReadBlock label="Stimme & Eigenheiten" value={npc.voice} onEdit={onEdit} />
          <ReadBlock label="Motivation" value={npc.motivation} onEdit={onEdit} />
          <ReadBlock label="Dialoge & typische Sätze" value={npc.dialogue} tone="secret" onEdit={onEdit} />
          <ReadBlock label="Aussehen" value={npc.appearance} onEdit={onEdit} />
          <ReadBlock label="Hintergrundgeschichte" value={npc.backstory} onEdit={onEdit} />
          {!left && <ReadEmptyHint onEdit={() => onEdit('Stimme & Eigenheiten')} />}
        </div>
        <div className="space-y-3">
          <ReadBlock label="Geheimnisse" value={npc.secrets} tone="secret" onEdit={onEdit} />
          <ReadBlock label="DM-Notizen" value={npc.dm_notes} tone="secret" onEdit={onEdit} />
          {hasStats && (
            <div className="rounded-lg border border-border bg-panel p-3">
              <StatBlock npc={npc} />
            </div>
          )}
          <ReadBlock label={known ? 'Die Gruppe kennt ihn als' : 'Für Spieler'} field="Was die Gruppe über den NPC weiß" onEdit={onEdit}>
            <p className="text-sm">
              {known ? <strong>{npc.public_name || npc.name}</strong> : <span className="text-muted">Den Spielern noch nicht bekannt.</span>}
            </p>
            <RichTextView value={npc.public_description} className="mt-1 text-sm" />
          </ReadBlock>
          <Button size="sm" variant="ghost" onClick={onEncounters}>
            Begegnungen & Haltung
          </Button>
        </div>
      </div>
    </div>
  )
}

/**
 * Vorlage des NPCs: verknüpfen (auswählen, anklicken oder hierher ziehen), lösen oder die eigenen
 * Werte als neue Vorlage speichern.
 */
function TemplateLink({ npc, flush }: { npc: NPC; flush: () => Promise<void> }) {
  const apply = useApplyTemplate()
  const detach = useDetachTemplate()
  const toTemplate = useNpcToTemplate()
  const toast = useToasts((s) => s.show)
  const [picking, setPicking] = useState(false)

  async function link(templateId: number) {
    await flush()
    setPicking(false)
    await apply(npc, templateId)
  }
  const drop = useTemplateDrop((id) => void link(id))

  return (
    <div
      {...drop.props}
      className={cn(
        'rounded-lg border border-dashed p-3 text-sm transition-colors',
        drop.over ? 'border-accent bg-accent/10' : 'border-border',
      )}
    >
      {npc.template_id ? (
        <div className="flex flex-wrap items-center gap-2">
          <LayoutTemplate className="size-4 text-accent" />
          <span>
            Werte aus der Vorlage{' '}
            <Link to={`/vorlagen/${npc.template_id}`} className="font-semibold text-accent hover:underline">
              {npc.template_name}
            </Link>
            <span className="text-muted">
              . Kursive Werte <Link2 className="inline size-3" /> kommen aus der Vorlage; was du änderst, gilt nur für diesen NPC (
              <RotateCcw className="inline size-3" /> setzt zurück).
            </span>
          </span>
          <div className="ml-auto flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setPicking((p) => !p)}>
              Andere Vorlage
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Werte fest übernehmen – spätere Änderungen an der Vorlage wirken dann nicht mehr"
              onClick={async () => {
                await flush()
                await detach.mutateAsync(npc.id)
                toast('Von der Vorlage gelöst – die Werte bleiben erhalten')
              }}
            >
              <Link2Off className="size-4" /> Lösen
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <LayoutTemplate className="size-4 text-muted" />
          <span className="text-muted">
            {drop.over ? 'Loslassen, um die Vorlage anzuwenden' : 'Vorlage hierher ziehen oder auswählen – die Werte bleiben anpassbar.'}
          </span>
          <div className="ml-auto flex gap-1">
            <Button size="sm" onClick={() => setPicking((p) => !p)}>
              Vorlage wählen
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Diese Werte als neue Vorlage speichern und den NPC damit verknüpfen"
              onClick={async () => {
                await flush()
                const t = await toTemplate.mutateAsync(npc.id)
                toast(`Vorlage „${t.name}“ angelegt`)
              }}
            >
              <Save className="size-4" /> Als Vorlage speichern
            </Button>
          </div>
        </div>
      )}
      {picking && <TemplatePalette className="mt-3" onPick={(t) => void link(t.id)} />}
    </div>
  )
}
