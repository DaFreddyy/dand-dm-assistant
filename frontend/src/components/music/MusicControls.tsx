import { FolderOpen, Music, Pause, Play, RefreshCw, SkipForward, Square, Volume1, Volume2, VolumeX } from 'lucide-react'
import { useState } from 'react'
import { openMusicFolder, useMusicLibrary, useSetMusicFolder } from '@/api/music'
import { Button, Input, Kbd } from '@/components/ui'
import { type Mood, music, useMusic } from '@/lib/music'
import { cn } from '@/lib/utils'
import { useToasts } from '@/stores/toast'

/** Alt+Nummer je Stimmung (leere Ordner bekommen keine Nummer, wie in `moodForDigit`). */
function hotkeyDigits(moods: Mood[]) {
  return new Map(moods.filter((m) => m.tracks.length > 0).map((m, i) => [m.name, i + 1]))
}

/** Knöpfe je Stimmung; Nummer = Tastenkürzel Alt+Nummer. */
export function MoodButtons({ moods, compact = false }: { moods: Mood[]; compact?: boolean }) {
  const { mood: current, playing } = useMusic()
  const toast = useToasts((s) => s.show)
  const digits = hotkeyDigits(moods)
  return (
    <div className={cn('flex flex-wrap', compact ? 'gap-1' : 'gap-1.5')}>
      {moods.map((m) => {
        const empty = m.tracks.length === 0
        const n = digits.get(m.name) ?? null
        const active = m.name === current
        return (
          <button
            key={m.name}
            type="button"
            disabled={empty}
            aria-pressed={active && playing}
            onClick={() => {
              if (active && playing) music.pause()
              else if (!music.playMood(m)) toast(useMusic.getState().error ?? 'Keine Musik')
            }}
            title={
              empty
                ? `Ordner „${m.name}“ ist leer – Musikdateien hineinlegen`
                : `${m.tracks.length} Titel${n && n <= 9 ? ` · Alt+${n}` : ''}`
            }
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border text-sm transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40',
              compact ? 'h-7 px-2' : 'h-8 px-2.5',
              active ? 'border-accent bg-accent/15 text-fg' : 'border-border bg-panel-2 text-muted hover:text-fg',
            )}
          >
            {active && playing && <span className="size-1.5 animate-pulse rounded-full bg-accent" aria-hidden />}
            {m.name}
            {n && n <= 9 && <span className="text-[10px] tabular-nums text-muted">{n}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function TransportButtons({ moods }: { moods: Mood[] }) {
  const { playing, track } = useMusic()
  const toast = useToasts((s) => s.show)
  return (
    <div className="flex items-center gap-1">
      <Button
        size="icon"
        variant={playing ? 'secondary' : 'primary'}
        aria-label={playing ? 'Musik pausieren' : 'Musik abspielen'}
        title={playing ? 'Pausieren (Alt+M)' : 'Abspielen (Alt+M)'}
        onClick={() => {
          if (!music.toggle(moods)) toast(useMusic.getState().error ?? 'Keine Musik')
        }}
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </Button>
      <Button size="icon" variant="ghost" aria-label="Nächster Titel" title="Nächster Titel (Alt+.)" disabled={!track} onClick={() => music.next()}>
        <SkipForward className="size-4" />
      </Button>
      <Button size="icon" variant="ghost" aria-label="Ausblenden" title="Ausblenden (Alt+0)" disabled={!playing} onClick={() => music.pause()}>
        <Square className="size-3.5" />
      </Button>
    </div>
  )
}

export function VolumeSlider({ className }: { className?: string }) {
  const volume = useMusic((s) => s.volume)
  const Icon = volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  return (
    <label className={cn('flex items-center gap-2 text-sm text-muted', className)} title="Lautstärke (Alt+↑ / Alt+↓)">
      <Icon className="size-4 shrink-0" aria-hidden />
      <input
        aria-label="Lautstärke"
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={volume}
        onChange={(e) => music.setVolume(Number(e.target.value))}
        className="min-w-0 flex-1 accent-[var(--accent)]"
      />
      <span className="w-9 text-right text-xs tabular-nums">{Math.round(volume * 100)} %</span>
    </label>
  )
}

/** Vollständiges Bedienfeld (Seitenleiste → „Musik“). */
export function MusicPanel() {
  const { data: lib, refetch, isFetching } = useMusicLibrary()
  const { track, mood, playing, fadeSeconds, sceneControl, error } = useMusic()
  const setFolder = useSetMusicFolder()
  const toast = useToasts((s) => s.show)
  const [folderDraft, setFolderDraft] = useState<string | null>(null)
  const moods = lib?.moods ?? []
  const total = moods.reduce((n, m) => n + m.tracks.length, 0)

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Music className="size-4 text-accent" aria-hidden />
        <h2 className="flex-1 text-sm font-semibold">Stimmungsmusik</h2>
        <TransportButtons moods={moods} />
      </div>

      <p className="truncate text-sm" aria-live="polite">
        {track ? (
          <>
            <span className={cn('font-medium', !playing && 'text-muted')}>{mood}</span>
            <span className="text-muted"> · {track.title}{!playing && ' (pausiert)'}</span>
          </>
        ) : (
          <span className="text-muted">Stimmung wählen – die Musik blendet weich über.</span>
        )}
      </p>
      {error && <p className="text-xs text-accent">{error}</p>}

      {moods.length > 0 ? (
        <MoodButtons moods={moods} />
      ) : (
        <p className="text-sm text-muted">{lib && !lib.exists ? 'Musikordner nicht gefunden.' : 'Keine Stimmungsordner gefunden.'}</p>
      )}
      {lib && total === 0 && (
        <p className="rounded-md border border-border bg-panel-2 p-2 text-xs text-muted">
          Noch keine Musik: Lege MP3/OGG-Dateien in die Unterordner des Musikordners (z. B. „Kampf“, „Taverne“) und
          klicke „Neu einlesen“. Jeder neue Unterordner wird zu einer eigenen Stimmung.
        </p>
      )}

      <div className="space-y-2">
        <VolumeSlider />
        <label className="flex items-center gap-2 text-sm text-muted" title="Dauer des Überblendens zwischen Titeln und Stimmungen">
          <span className="w-20 shrink-0">Überblenden</span>
          <input
            aria-label="Überblenden in Sekunden"
            type="range"
            min={0}
            max={10}
            step={0.5}
            value={fadeSeconds}
            onChange={(e) => music.setFadeSeconds(Number(e.target.value))}
            className="min-w-0 flex-1 accent-[var(--accent)]"
          />
          <span className="w-9 text-right text-xs tabular-nums">{fadeSeconds} s</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={sceneControl}
            onChange={(e) => useMusic.setState({ sceneControl: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          Szenen wechseln die Musik (Sitzungsmodus)
        </label>
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            onClick={() =>
              openMusicFolder().catch(() => toast(`Ordner ließ sich nicht öffnen: ${lib?.folder ?? ''}`))
            }
          >
            <FolderOpen className="size-4" /> Ordner öffnen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} /> Neu einlesen
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setFolderDraft(folderDraft === null ? (lib?.is_default ? '' : lib?.folder ?? '') : null)}>
            Ordner ändern…
          </Button>
        </div>
        <p className="break-all text-xs text-muted" title="Musikordner">
          {lib?.folder}
          {lib?.is_default && ' (Standard)'}
        </p>
        {folderDraft !== null && (
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              setFolder.mutate(folderDraft.trim() || null, {
                onSuccess: () => {
                  setFolderDraft(null)
                  toast('Musikordner übernommen')
                },
                onError: (err) => toast(err.message),
              })
            }}
          >
            <Input
              aria-label="Eigener Musikordner"
              placeholder="z. B. C:\Users\…\Music\DnD (leer = Standard)"
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              className="h-8 py-1"
            />
            <Button size="sm" type="submit" variant="primary">
              OK
            </Button>
          </form>
        )}
        <p className="text-[11px] leading-relaxed text-muted">
          <Kbd>Alt M</Kbd> Start/Pause · <Kbd>Alt 1–9</Kbd> Stimmung · <Kbd>Alt 0</Kbd> ausblenden · <Kbd>Alt .</Kbd> nächster Titel ·{' '}
          <Kbd>Alt ↑↓</Kbd> Lautstärke
        </p>
      </div>
    </div>
  )
}

/** Kompakte Musikleiste für den Spieltisch. */
export function MusicQuickBar() {
  const { data: lib } = useMusicLibrary()
  const { track, playing } = useMusic()
  const moods = lib?.moods ?? []
  if (!moods.some((m) => m.tracks.length > 0)) return null
  return (
    <section className="space-y-2 rounded-lg border border-border bg-panel p-3" aria-label="Stimmungsmusik">
      <div className="flex items-center gap-2">
        <Music className={cn('size-4', playing ? 'text-accent' : 'text-muted')} aria-hidden />
        <h2 className="text-sm font-semibold">Musik</h2>
        <span className="min-w-0 flex-1 truncate text-xs text-muted">{track ? `${track.title}${playing ? '' : ' (pausiert)'}` : ''}</span>
        <TransportButtons moods={moods} />
      </div>
      <MoodButtons moods={moods} compact />
      <VolumeSlider />
    </section>
  )
}
