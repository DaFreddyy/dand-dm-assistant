import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useCampaign, useUpdateCampaign } from '@/api/campaigns'
import { Input, Label, SaveIndicator, Textarea } from '@/components/ui'
import { useAutosave } from '@/hooks/useAutosave'
import { useTab } from '@/hooks/useTab'
import { MODULES } from '@/modules'
import { useApp } from '@/stores/app'

type Draft = { name: string; description: string; ingame_calendar: string }

export function OverviewPage() {
  const campaignId = useApp((s) => s.campaignId)
  const { data: campaign } = useCampaign(campaignId)
  useTab('Übersicht')

  if (!campaign) return null
  return <CampaignEditor key={campaign.id} id={campaign.id} initial={campaign} />
}

function CampaignEditor({
  id,
  initial,
}: {
  id: number
  initial: { name: string; description?: string | null; ingame_calendar?: string | null }
}) {
  const update = useUpdateCampaign(id)
  const [draft, setDraft] = useState<Draft>({
    name: initial.name,
    description: initial.description ?? '',
    ingame_calendar: initial.ingame_calendar ?? '',
  })
  const autosave = useAutosave<Draft>((d) =>
    update.mutateAsync({
      name: d.name.trim() || initial.name,
      description: d.description || null,
      ingame_calendar: d.ingame_calendar || null,
    }),
  )

  useEffect(() => {
    document.title = `${draft.name} · DM-Assistent`
  }, [draft.name])

  function change<K extends keyof Draft>(key: K, value: string) {
    const next = { ...draft, [key]: value }
    setDraft(next)
    autosave.schedule(next)
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 p-8">
      <header className="flex items-start gap-4">
        <input
          aria-label="Kampagnenname"
          value={draft.name}
          onChange={(e) => change('name', e.target.value)}
          className="min-w-0 flex-1 bg-transparent font-display text-3xl font-semibold outline-none"
        />
        <div className="pt-3">
          <SaveIndicator state={autosave.state} />
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-2">
          <Label htmlFor="desc">Beschreibung</Label>
          <Textarea
            id="desc"
            className="min-h-40"
            value={draft.description}
            onChange={(e) => change('description', e.target.value)}
            placeholder="Worum geht es in der Kampagne?"
          />
        </div>
        <div>
          <Label htmlFor="cal">In-Game-Kalender</Label>
          <Input
            id="cal"
            value={draft.ingame_calendar}
            onChange={(e) => change('ingame_calendar', e.target.value)}
            placeholder="z. B. Kalender von Harptos"
          />
          <p className="mt-2 text-xs text-muted">Alles wird automatisch gespeichert.</p>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">Module</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.slice(1).map((m) => (
            <Link
              key={m.path}
              to={m.path}
              className="rounded-lg border border-border bg-panel p-4 transition-colors hover:border-accent"
            >
              <div className="mb-1 flex items-center gap-2 font-serif text-[17px] font-semibold">
                <m.icon className="size-4 text-accent" />
                {m.label}
              </div>
              <p className="text-xs text-muted">{m.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex items-center justify-between rounded-lg border border-border bg-panel p-4">
        <div>
          <h2 className="font-medium">Datensicherung</h2>
          <p className="text-xs text-muted">
            Alle Kampagnen und Bilder als ZIP. Zusätzlich legt die App bei jedem Start automatisch ein Backup an.
          </p>
        </div>
        <a
          href="/api/export"
          download
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-panel-2 px-4 text-sm font-medium hover:bg-border/60"
        >
          <Download className="size-4" /> Sicherung herunterladen
        </a>
      </section>
    </div>
  )
}
