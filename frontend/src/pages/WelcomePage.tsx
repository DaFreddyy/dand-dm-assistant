import { CampaignImport } from '@/components/CampaignImport'
import { CampaignForm } from '@/components/NewCampaignDialog'

export function WelcomePage() {
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-panel p-6 shadow-xl">
        <div className="mb-6 flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="size-10" />
          <div>
            <h1 className="text-lg font-semibold">Willkommen, Spielleitung!</h1>
            <p className="text-sm text-muted">Lege deine erste Kampagne an, um loszulegen.</p>
          </div>
        </div>
        <CampaignForm />
        <div className="mt-5 border-t border-border pt-4">
          <CampaignImport />
        </div>
      </div>
    </div>
  )
}
