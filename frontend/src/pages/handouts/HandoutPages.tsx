import { FileText } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { type Handout, type HandoutPatch, useCreateHandout, useHandout, useHandouts, useUpdateHandout } from '@/api/handouts'
import { DmOnlyHint } from '@/components/DmOnlyHint'
import { EntityHeader } from '@/components/EntityHeader'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { Portrait, PortraitUpload } from '@/components/Portrait'
import { PresentButton } from '@/components/PresentButton'
import { RichTextField } from '@/components/RichText'
import { Button, Label } from '@/components/ui'
import { useEntityDraft } from '@/hooks/useEntityDraft'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { plainText } from '@/lib/richtext'
import { useApp } from '@/stores/app'

export function HandoutListPage() {
  useTab('Handouts')
  const cid = useApp((s) => s.campaignId)!
  const { data: handouts = [] } = useHandouts(cid)
  const create = useCreateHandout(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const filtered = handouts.filter((h) => h.title.toLowerCase().includes(q.trim().toLowerCase()))

  async function onCreate() {
    const h = await create.mutateAsync({ title: 'Neues Handout' })
    navigate(`/handouts/${h.id}`)
  }
  useHotkey('alt+n', onCreate)

  return (
    <ListLayout
      title="Handouts"
      count={handouts.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Handout"
      empty={
        <EmptyState
          icon={<FileText />}
          text="Noch keine Handouts. Briefe, Steckbriefe, Bilder – alles, was du den Spielern zeigen willst."
          action={<Button onClick={onCreate}>Erstes Handout anlegen</Button>}
        />
      }
    >
      {/* Spaltenzahl nach verfügbarer Breite (Laptop mit Seitenleiste), Knopf unter dem Text –
          so bleiben Titel und Vorschau lesbar */}
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
        {filtered.map((h) => (
          <div key={h.id} className="flex flex-col gap-3 rounded-lg border border-border bg-panel p-4 hover:border-accent" data-testid="handout-card">
            <Link to={`/handouts/${h.id}`} className="flex min-w-0 flex-1 gap-4">
              <Portrait mediaId={h.media_id} name={h.title} fit="contain" className="size-14 shrink-0" />
              <div className="min-w-0">
                <div className="line-clamp-2 font-semibold break-words" title={h.title}>
                  {h.title}
                </div>
                {h.text && <p className="mt-1 line-clamp-3 text-xs text-muted">{plainText(h.text)}</p>}
              </div>
            </Link>
            <div className="flex justify-end">
              <PresentButton body={{ mode: 'handout', handout_id: h.id }} label="Zeigen" shownLabel="Ausblenden" />
            </div>
          </div>
        ))}
      </div>
    </ListLayout>
  )
}

export function HandoutDetailPage() {
  const id = Number(useParams().id)
  const { data: handout, isError } = useHandout(id)
  if (isError) return <div className="p-8 text-muted">Handout nicht gefunden.</div>
  if (!handout) return null
  return <HandoutEditor key={handout.id} handout={handout} />
}

function HandoutEditor({ handout }: { handout: Handout }) {
  const cid = useApp((s) => s.campaignId)!
  const update = useUpdateHandout(handout.id)
  const { draft, set, state } = useEntityDraft<Handout>(handout, (p) => update.mutateAsync(p as HandoutPatch))
  useTab(draft.title)

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-8">
      <EntityHeader
        kind="handouts"
        id={handout.id}
        listPath="/handouts"
        name={draft.title}
        onName={(v) => set('title', v)}
        saveState={state}
        subtitle="Handout"
      />
      <div className="flex flex-wrap gap-2">
        <PresentButton body={{ mode: 'handout', handout_id: handout.id }} toastText="Handout wird den Spielern gezeigt" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <RichTextField
            label="Text für die Spieler"
            rows={8}
            value={draft.text}
            onChange={(v) => set('text', v)}
            placeholder="Brieftext, Inschrift, Aushang …"
          />
          <RichTextField label="DM-Notizen" tone="secret" value={draft.dm_notes} onChange={(v) => set('dm_notes', v)} />
          <DmOnlyHint />
        </div>
        <aside>
          <Label>Bild</Label>
          <PortraitUpload
            campaignId={cid}
            mediaId={draft.media_id}
            name={draft.title}
            onChange={(v) => set('media_id', v)}
            kind="handout"
            fit="contain"
            className="aspect-[3/4] w-full"
          />
          <p className="mt-2 text-xs text-muted">Spieler sehen Titel, Bild und Text – nie die DM-Notizen.</p>
        </aside>
      </div>
    </div>
  )
}
