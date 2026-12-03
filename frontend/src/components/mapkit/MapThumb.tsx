import { Hammer } from 'lucide-react'
import { mediaUrl } from '@/api/client'
import { useMapLayout } from '@/api/mapkit'
import type { GameMap } from '@/api/world'
import { cn } from '@/lib/utils'
import { LayoutLayer } from './LayoutLayer'

/** Vorschaubild einer Karte: Bild der hochgeladenen Karte oder verkleinerte gebaute Karte. */
export function MapThumb({ map, variant = 'preview', className }: { map: GameMap; variant?: 'preview' | 'thumb'; className?: string }) {
  if (map.media_id) return <img src={mediaUrl(map.media_id, variant)} alt="" className={cn('object-cover', className)} />
  return <BuiltThumb map={map} className={className} />
}

function BuiltThumb({ map, className }: { map: GameMap; className?: string }) {
  const { data: layout } = useMapLayout(map.id, !!map.has_layout)
  const cell = map.grid_size_px ?? 70
  return (
    <div className={cn('relative bg-[rgb(20,18,16)]', className)}>
      {layout && (
        <svg viewBox={`0 0 ${layout.cols * cell} ${layout.rows * cell}`} className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <LayoutLayer layout={layout} cell={cell} dm />
        </svg>
      )}
      <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
        <Hammer className="size-3" /> gebaut
      </span>
    </div>
  )
}
