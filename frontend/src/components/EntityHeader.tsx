import { Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { type EntityKind, useTrash } from '@/api/entities'
import { PortraitUpload } from '@/components/Portrait'
import { Button, type SaveState, SaveIndicator } from '@/components/ui'
import { useApp } from '@/stores/app'
import { useToasts } from '@/stores/toast'

/** Kopf einer Detailseite: Porträt, Name (direkt editierbar), Untertitel, Speicherstatus, Löschen. */
export function EntityHeader({
  kind,
  id,
  listPath,
  name,
  onName,
  portraitId,
  onPortrait,
  saveState,
  subtitle,
  badges,
  actions,
}: {
  kind: EntityKind
  id: number
  listPath: string
  name: string
  onName: (name: string) => void
  portraitId?: number | null
  onPortrait?: (id: number | null) => void
  saveState: SaveState
  subtitle?: ReactNode
  badges?: ReactNode
  /** zusätzliche Knöpfe neben dem Speicherstatus, z. B. „An Spieler senden“ */
  actions?: ReactNode
}) {
  const campaignId = useApp((s) => s.campaignId)!
  const closeTab = useApp((s) => s.closeTab)
  const { remove, restore } = useTrash(kind)
  const navigate = useNavigate()
  const toast = useToasts((s) => s.show)

  async function onDelete() {
    await remove.mutateAsync(id)
    const path = `${listPath}/${id}`
    closeTab(path, '')
    navigate(listPath)
    toast(`„${name}“ in den Papierkorb verschoben`, {
      label: 'Rückgängig',
      run: () => {
        void restore.mutateAsync(id).then(() => navigate(path))
      },
    })
  }

  return (
    <header className="flex items-start gap-5">
      {onPortrait && (
        <PortraitUpload
          campaignId={campaignId}
          mediaId={portraitId}
          name={name}
          onChange={onPortrait}
          className="size-28 shrink-0"
        />
      )}
      <div className="min-w-0 flex-1 pt-1">
        <input
          aria-label="Name"
          value={name}
          onChange={(e) => onName(e.target.value)}
          onBlur={(e) => !e.target.value.trim() && onName('Unbenannt')}
          className="w-full bg-transparent font-serif text-3xl font-bold outline-none"
        />
        {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
        {badges && <div className="mt-2 flex flex-wrap gap-1.5">{badges}</div>}
      </div>
      <div className="flex items-center gap-2 pt-2">
        {actions}
        <SaveIndicator state={saveState} />
        <Button variant="ghost" size="icon" onClick={onDelete} title="In den Papierkorb" aria-label="Löschen">
          <Trash2 className="size-4" />
        </Button>
      </div>
    </header>
  )
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${className ?? 'border-border text-muted'}`}>
      {children}
    </span>
  )
}
