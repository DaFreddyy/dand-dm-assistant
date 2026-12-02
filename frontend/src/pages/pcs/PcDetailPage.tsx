import { useParams } from 'react-router'
import { type PC, type PCPatch, usePc, useUpdatePc } from '@/api/entities'
import { RichTextField } from '@/components/RichText'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { Badge, EntityHeader } from '@/components/EntityHeader'
import { PresentButton } from '@/components/PresentButton'
import { NumberField, SectionTabs, TextField, Toggle } from '@/components/fields'
import { SkillsEditor } from '@/components/SkillsEditor'
import { Timeline } from '@/components/Timeline'
import { Button, Kbd, Label } from '@/components/ui'
import { useCapture } from '@/stores/capture'
import { Plus } from 'lucide-react'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useSection } from '@/hooks/useSection'
import { useTab } from '@/hooks/useTab'
import { ABILITIES, BACKGROUNDS, CLASSES, proficiencyBonus, SPECIES } from '@/lib/dnd'

export function PcDetailPage() {
  const id = Number(useParams().id)
  const { data: pc, isError } = usePc(id)
  if (isError) return <div className="p-8 text-muted">Charakter nicht gefunden.</div>
  if (!pc) return null
  return <PcEditor key={pc.id} pc={pc} />
}

const SECTIONS = ['werte', 'story', 'begegnungen', 'geheim'] as const
type Section = (typeof SECTIONS)[number]

function PcEditor({ pc }: { pc: PC }) {
  const update = useUpdatePc(pc.id)
  const { draft, set, state } = useEntityDraft<PC>(pc, (patch) => update.mutateAsync(patch as PCPatch))
  const [section, setSection] = useSection<Section>(SECTIONS, 'werte')
  const openCapture = useCapture((s) => s.openCapture)
  useTab(draft.name)

  const hpRatio = draft.hp_max ? Math.max(0, Math.min(1, (draft.hp_current ?? 0) / draft.hp_max)) : null

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <EntityHeader
        kind="pcs"
        id={pc.id}
        listPath="/spieler"
        name={draft.name}
        onName={(v) => set('name', v)}
        portraitId={draft.portrait_media_id}
        onPortrait={(v) => set('portrait_media_id', v)}
        saveState={state}
        actions={<PresentButton body={{ mode: 'portrait', pc_id: pc.id }} label="Porträt zeigen" toastText="Porträt wird gezeigt" />}
        subtitle={
          <>
            {[draft.species, draft.character_class, draft.subclass].filter(Boolean).join(' · ') || 'Charakter'}
            {' · '}Stufe {draft.level}
            {draft.player_name && <> · gespielt von {draft.player_name}</>}
          </>
        }
        badges={!draft.is_active && <Badge>ausgeschieden</Badge>}
      />

      {/* Kampfwerte auf einen Blick – am Tisch das Wichtigste */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <NumberField label="RK" value={draft.ac} onChange={(v) => set('ac', v)} min={0} max={40} />
        <div className="col-span-2">
          <Label>Trefferpunkte (aktuell / max / temp)</Label>
          <div className="flex gap-1.5">
            <NumberInput value={draft.hp_current} onChange={(v) => set('hp_current', v)} label="TP aktuell" />
            <NumberInput value={draft.hp_max} onChange={(v) => set('hp_max', v)} label="TP max" />
            <NumberInput value={draft.hp_temp} onChange={(v) => set('hp_temp', v ?? 0)} label="Temporäre TP" />
          </div>
          {hpRatio !== null && (
            <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-panel-2">
              <div
                className={hpRatio > 0.5 ? 'h-full bg-success' : hpRatio > 0.25 ? 'h-full bg-amber-500' : 'h-full bg-danger'}
                style={{ width: `${hpRatio * 100}%` }}
              />
            </div>
          )}
        </div>
        <NumberField label="Initiative" value={draft.initiative_bonus} onChange={(v) => set('initiative_bonus', v)} />
        <NumberField label="Pass. Wahrn." value={draft.passive_perception} onChange={(v) => set('passive_perception', v)} />
        <TextField label="Bewegung" value={draft.speed} onChange={(v) => set('speed', v)} placeholder="9 m" />
      </section>

      <SectionTabs<Section>
        tabs={[
          { key: 'werte', label: 'Werte & Stammdaten' },
          { key: 'story', label: 'Story' },
          { key: 'begegnungen', label: 'Begegnungen' },
          { key: 'geheim', label: 'Geheimnisse & DM-Notizen', tone: 'secret' },
        ]}
        active={section}
        onChange={setSection}
      />

      {section === 'werte' && (
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Spieler:in" value={draft.player_name} onChange={(v) => set('player_name', v)} />
              <NumberField
                label="Stufe"
                value={draft.level}
                onChange={(v) => v !== null && set('level', v)}
                min={1}
                max={20}
                hint={`Übungsbonus +${proficiencyBonus(draft.level ?? 1)}`}
              />
              <TextField label="Klasse" value={draft.character_class} onChange={(v) => set('character_class', v)} suggestions={CLASSES} />
              <TextField label="Unterklasse" value={draft.subclass} onChange={(v) => set('subclass', v)} />
              <TextField label="Spezies" value={draft.species} onChange={(v) => set('species', v)} suggestions={SPECIES} />
              <TextField label="Hintergrund" value={draft.background} onChange={(v) => set('background', v)} suggestions={BACKGROUNDS} />
              <NumberField label="Pass. Motiv erkennen" value={draft.passive_insight} onChange={(v) => set('passive_insight', v)} />
              <NumberField
                label="Pass. Nachforschungen"
                value={draft.passive_investigation}
                onChange={(v) => set('passive_investigation', v)}
              />
            </div>
            <div>
              <Label>Rettungswürfe</Label>
              <div className="grid grid-cols-6 gap-1.5">
                {ABILITIES.map((a) => {
                  const key = `save_${a.key}` as const
                  return (
                    <div key={a.key} className="text-center">
                      <div className="text-[11px] font-semibold text-muted">{a.short}</div>
                      <NumberInput value={draft[key]} onChange={(v) => set(key, v)} label={`Rettungswurf ${a.label}`} />
                    </div>
                  )
                })}
              </div>
            </div>
            <Toggle
              label="Aktiv in der Gruppe"
              hint="Ausgeschiedene Charaktere bleiben erhalten, werden aber ausgegraut."
              checked={draft.is_active ?? true}
              onChange={(v) => set('is_active', v)}
            />
          </div>
          <div>
            <Label>Fertigkeiten (Klick auf ○ = geübt/Expertise)</Label>
            <SkillsEditor skills={draft.skills ?? []} onChange={(v) => set('skills', v)} />
          </div>
        </div>
      )}

      {section === 'story' && (
        <div className="grid gap-4 md:grid-cols-2">
          <RichTextField label="Hintergrundgeschichte" rows={10} className="md:col-span-2" value={draft.backstory} onChange={(v) => set('backstory', v)} />
          <RichTextField label="Persönliche Ziele" value={draft.goals} onChange={(v) => set('goals', v)} />
          <RichTextField label="Bindungen" value={draft.bonds} onChange={(v) => set('bonds', v)} placeholder="Personen, Orte, Gegenstände, die dem Charakter wichtig sind" />
        </div>
      )}

      {section === 'begegnungen' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button onClick={() => openCapture({ pc_ids: [pc.id] })}>
              <Plus className="size-4" /> Begegnung <Kbd>Alt I</Kbd>
            </Button>
          </div>
          <Timeline filters={{ pc_id: pc.id }} emptyText="Noch keine Begegnungen mit diesem Charakter." />
        </div>
      )}

      {section === 'geheim' && (
        <div className="grid gap-4 md:grid-cols-2">
          <RichTextField label="Geheimnisse" tone="secret" rows={8} value={draft.secrets} onChange={(v) => set('secrets', v)} />
          <RichTextField
            label="DM-Notizen"
            tone="secret"
            rows={8}
            value={draft.dm_notes}
            onChange={(v) => set('dm_notes', v)}
            placeholder="Ideen für Hooks, offene Fäden, Plot-Anknüpfungen …"
          />
          <DmOnlyHint />
        </div>
      )}
    </div>
  )
}

function NumberInput({
  value,
  onChange,
  label,
}: {
  value: number | null | undefined
  onChange: (v: number | null) => void
  label: string
}) {
  return (
    <input
      aria-label={label}
      title={label}
      type="number"
      value={value ?? ''}
      onChange={(e) => {
        const raw = e.target.value
        if (raw === '') return onChange(null)
        const n = Number.parseInt(raw, 10)
        if (!Number.isNaN(n)) onChange(n)
      }}
      className="h-9 w-full min-w-0 rounded-md border border-border bg-panel px-2 text-center text-sm tabular-nums focus:border-accent focus:outline-none"
    />
  )
}
