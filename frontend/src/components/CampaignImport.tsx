import { FileUp, Loader2 } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate } from 'react-router'
import { useImportCampaign } from '@/api/campaigns'
import { Button } from '@/components/ui'
import { useApp } from '@/stores/app'

/** Exportdatei (ZIP/JSON) wählen → neue Kampagne, danach direkt dorthin wechseln. */
export function CampaignImport({ onDone }: { onDone?: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const importCampaign = useImportCampaign()
  const setCampaign = useApp((s) => s.setCampaign)
  const navigate = useNavigate()

  async function onFile(file: File | undefined) {
    if (!file) return
    const campaign = await importCampaign.mutateAsync(file).catch(() => null)
    if (input.current) input.current.value = ''
    if (!campaign) return
    setCampaign(campaign.id)
    navigate('/')
    onDone?.()
  }

  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept=".zip,.json,application/zip,application/json"
        className="hidden"
        aria-label="Exportdatei wählen"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />
      <Button type="button" onClick={() => input.current?.click()} disabled={importCampaign.isPending}>
        {importCampaign.isPending ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
        Kampagne importieren…
      </Button>
      <p className="text-xs text-muted">
        ZIP- oder JSON-Export des DM-Assistenten. Wird als neue Kampagne angelegt, bestehende bleiben unverändert.
      </p>
      {importCampaign.isError && (
        <p className="text-sm text-danger" role="alert">
          {importCampaign.error.message}
        </p>
      )}
    </div>
  )
}
