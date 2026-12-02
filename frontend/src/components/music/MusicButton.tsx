import { Music } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useMusicLibrary } from '@/api/music'
import { Kbd } from '@/components/ui'
import { useMusic } from '@/lib/music'
import { cn } from '@/lib/utils'
import { MusicPanel } from './MusicControls'

/** Eintrag „Musik“ unten in der Seitenleiste; öffnet das Bedienfeld daneben (kein Modal – Kürzel bleiben aktiv). */
export function MusicButton() {
  const [open, setOpen] = useState(false)
  const { mood, playing } = useMusic()
  const { refetch } = useMusicLibrary()
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) void refetch() // neu hinzugefügte Dateien gleich sehen
          setOpen(!open)
        }}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted hover:bg-panel-2 hover:text-fg',
          open && 'bg-panel-2 text-fg',
        )}
      >
        <Music className={cn('size-4', playing && 'text-accent')} />
        <span className="flex-1 truncate text-left">{playing && mood ? `Musik: ${mood}` : 'Musik'}</span>
        {playing && <span className="size-2 animate-pulse rounded-full bg-accent" aria-hidden />}
        <Kbd>Alt M</Kbd>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Stimmungsmusik"
          className="absolute bottom-0 left-full z-40 ml-2 w-96 rounded-lg border border-border bg-panel p-4 shadow-xl"
        >
          <MusicPanel />
        </div>
      )}
    </div>
  )
}
