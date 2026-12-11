import { ImagePlus, Loader2, Trash2 } from 'lucide-react'
import { type DragEvent, useRef, useState } from 'react'
import { mediaUrl } from '@/api/client'
import { uploadMedia } from '@/api/entities'
import { cn } from '@/lib/utils'

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      // nur Wörter mit Buchstabe oder Ziffer – „H1 – Brief“ ergibt „HB“, nicht „H–“
      .filter((w) => /[\p{L}\p{N}]/u.test(w))
      .slice(0, 2)
      .map((w) => w.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase())
      .join('') || '?'
  )
}

/** Rundes/eckiges Porträt mit Initialen als Platzhalter. */
export function Portrait({
  mediaId,
  name,
  className,
  variant = 'thumb',
  fit = 'cover',
}: {
  mediaId?: number | null
  name: string
  className?: string
  variant?: 'thumb' | 'preview'
  fit?: 'cover' | 'contain'
}) {
  return (
    <div
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-panel-2 font-semibold text-muted',
        className,
      )}
    >
      {mediaId ? (
        <img
          src={mediaUrl(mediaId, variant)}
          alt={name}
          className={cn('size-full', fit === 'contain' ? 'object-contain' : 'object-cover')}
          draggable={false}
        />
      ) : (
        <span>{initials(name)}</span>
      )}
    </div>
  )
}

/** Porträt mit Upload per Klick oder Drag & Drop. */
export function PortraitUpload({
  campaignId,
  mediaId,
  name,
  onChange,
  className,
  kind = 'portrait',
  fit = 'cover',
}: {
  campaignId: number
  mediaId?: number | null
  name: string
  onChange: (mediaId: number | null) => void
  className?: string
  /** Medienart beim Hochladen (Handouts: 'handout') */
  kind?: 'portrait' | 'handout'
  /** 'contain' zeigt das ganze Bild (z. B. Briefe, Handouts) */
  fit?: 'cover' | 'contain'
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function upload(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const media = await uploadMedia(campaignId, file, kind)
      onChange(media.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload fehlgeschlagen')
    } finally {
      setBusy(false)
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    void upload(e.dataTransfer.files[0])
  }

  return (
    <div className={cn('group relative', className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        title="Bild wählen oder hierher ziehen"
        className={cn('block size-full rounded-lg', over && 'ring-2 ring-accent')}
      >
        <Portrait mediaId={mediaId} name={name} variant="preview" fit={fit} className="size-full text-3xl" />
        <span className="absolute inset-0 grid place-items-center rounded-lg bg-black/55 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
          {busy ? <Loader2 className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
        </span>
      </button>
      {mediaId && !busy && (
        <button
          type="button"
          onClick={() => onChange(null)}
          title="Bild entfernen"
          className="absolute top-1 right-1 rounded bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100"
        >
          <Trash2 className="size-3.5" />
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => {
          void upload(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  )
}
