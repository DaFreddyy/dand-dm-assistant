import { Download, FileJson, FileText } from 'lucide-react'
import { useEffect, useState } from 'react'
import { exportUrl, useCampaign, useUpdateCampaign } from '@/api/campaigns'
import { CampaignImport } from '@/components/CampaignImport'
import { Cockpit } from '@/components/Cockpit'
import { FullBackupPanel } from '@/components/FullBackupPanel'
import { Input, Label, SaveIndicator, Textarea } from '@/components/ui'
import { useAutosave } from '@/hooks/useAutosave'
import { useTab } from '@/hooks/useTab'
import { useApp } from '@/stores/app'

const DOWNLOAD_CLASS =
  'inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-panel-2 px-4 text-sm font-medium hover:bg-border/60'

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

      <Cockpit />

      <details className="group rounded-lg border border-border bg-panel p-4" open={!draft.description}>
        <summary className="cursor-pointer text-sm font-semibold text-muted group-open:mb-3 group-open:text-fg">Beschreibung & Kalender</summary>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <Label htmlFor="desc">Beschreibung</Label>
            <Textarea
              id="desc"
              className="min-h-32"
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
          </div>
        </div>
      </details>

      <details className="group">
        <summary className="cursor-pointer text-sm font-semibold text-muted group-open:mb-3 group-open:text-fg">Export, Import und Umzug</summary>
        <div className="space-y-4">
      <section className="space-y-3 rounded-lg border border-border bg-panel p-4">
        <div>
          <h2 className="font-medium">Kampagne exportieren</h2>
          <p className="text-xs text-muted">
            Nur diese Kampagne – zum Weitergeben, Übertragen auf einen anderen Rechner oder Wiederherstellen über „Kampagne
            importieren“. Markdown ist zum Lesen, Drucken oder für Notiz-Apps (enthält DM-Geheimnisse).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={exportUrl(id, 'zip')} download className={DOWNLOAD_CLASS}>
            <Download className="size-4" /> ZIP mit Bildern
          </a>
          <a href={exportUrl(id, 'json')} download className={DOWNLOAD_CLASS}>
            <FileJson className="size-4" /> JSON (nur Daten)
          </a>
          <a href={exportUrl(id, 'markdown')} download className={DOWNLOAD_CLASS}>
            <FileText className="size-4" /> Markdown
          </a>
        </div>
        <div className="border-t border-border pt-3">
          <CampaignImport />
        </div>
      </section>

      <FullBackupPanel />
        </div>
      </details>
    </div>
  )
}
