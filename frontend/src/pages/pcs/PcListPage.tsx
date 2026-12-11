import { Eye, Heart, Shield, Zap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useCreatePc, usePcs } from '@/api/entities'
import { Badge } from '@/components/EntityHeader'
import { EmptyState, ListLayout } from '@/components/ListLayout'
import { Portrait } from '@/components/Portrait'
import { Button } from '@/components/ui'
import { useHotkey } from '@/hooks/useHotkey'
import { useTab } from '@/hooks/useTab'
import { formatBonus } from '@/lib/dnd'
import { cn } from '@/lib/utils'
import { useApp } from '@/stores/app'

export function PcListPage() {
  useTab('Spielercharaktere')
  const cid = useApp((s) => s.campaignId)!
  const { data: pcs = [] } = usePcs(cid)
  const create = useCreatePc(cid)
  const navigate = useNavigate()
  const [q, setQ] = useState('')

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return pcs.filter((p) =>
      [p.name, p.player_name, p.character_class].some((v) => v?.toLowerCase().includes(needle)),
    )
  }, [pcs, q])

  async function onCreate() {
    const pc = await create.mutateAsync({ name: 'Neuer Charakter' })
    navigate(`/spieler/${pc.id}`)
  }
  useHotkey('alt+n', onCreate)

  return (
    <ListLayout
      title="Spielercharaktere"
      count={pcs.length}
      search={q}
      onSearch={setQ}
      onCreate={onCreate}
      createLabel="Charakter"
      empty={
        <EmptyState
          icon={<Shield />}
          text="Noch keine Spielercharaktere. Lege die Heldengruppe an."
          action={<Button onClick={onCreate}>Ersten Charakter anlegen</Button>}
        />
      }
    >
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,18rem),1fr))]">
        {filtered.map((pc) => (
          <Link
            key={pc.id}
            to={`/spieler/${pc.id}`}
            className={cn(
              'flex gap-4 rounded-lg border border-border bg-panel p-4 transition-colors hover:border-accent',
              !pc.is_active && 'opacity-60',
            )}
          >
            <Portrait mediaId={pc.portrait_media_id} name={pc.name} className="size-16 text-lg" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{pc.name}</div>
              <div className="truncate text-xs text-muted">
                {[pc.species, pc.character_class && `${pc.character_class} ${pc.level}`].filter(Boolean).join(' · ') ||
                  `Stufe ${pc.level}`}
                {pc.player_name && ` — ${pc.player_name}`}
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs tabular-nums">
                <span title="Rüstungsklasse" className="inline-flex items-center gap-1">
                  <Shield className="size-3.5 text-muted" /> {pc.ac ?? '–'}
                </span>
                <span title="Trefferpunkte" className="inline-flex items-center gap-1">
                  <Heart className="size-3.5 text-muted" /> {pc.hp_current ?? '–'}/{pc.hp_max ?? '–'}
                </span>
                <span title="Initiative" className="inline-flex items-center gap-1">
                  <Zap className="size-3.5 text-muted" /> {formatBonus(pc.initiative_bonus)}
                </span>
                <span title="Passive Wahrnehmung" className="inline-flex items-center gap-1">
                  <Eye className="size-3.5 text-muted" /> {pc.passive_perception ?? '–'}
                </span>
              </div>
              {!pc.is_active && <Badge className="mt-2 border-border text-muted">ausgeschieden</Badge>}
            </div>
          </Link>
        ))}
      </div>
    </ListLayout>
  )
}
