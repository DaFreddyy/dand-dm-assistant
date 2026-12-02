import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Stimmungsmusik: zwei Audio-Spuren im Wechsel → weiches Überblenden zwischen Titeln und Stimmungen. */

export interface Track {
  path: string
  title: string
}

export interface Mood {
  name: string
  tracks: Track[]
}

export interface MusicState {
  /** Stimmung (= Unterordner), die gerade läuft oder zuletzt lief */
  mood: string | null
  track: Track | null
  playing: boolean
  /** 0…1 (Regler); hörbar wird `perceivedVolume` */
  volume: number
  fadeSeconds: number
  /** Im Sitzungsmodus wechselt die Musik mit der aktiven Szene */
  sceneControl: boolean
  error: string | null
}

export const useMusic = create<MusicState>()(
  persist(
    () => ({
      mood: null,
      track: null,
      playing: false,
      volume: 0.6,
      fadeSeconds: 3,
      sceneControl: true,
      error: null,
    }),
    {
      name: 'dm-assistant-music',
      // Nur Einstellungen merken – nach einem Neustart spielt nichts von selbst los
      partialize: (s) => ({ volume: s.volume, fadeSeconds: s.fadeSeconds, sceneControl: s.sceneControl, mood: s.mood }),
    },
  ),
)

export function trackUrl(path: string) {
  return `/api/music/file/${path.split('/').map(encodeURIComponent).join('/')}`
}

/** Regler linear, Lautstärke quadratisch – klingt gleichmäßiger. */
export function perceivedVolume(volume: number) {
  const v = Math.min(1, Math.max(0, volume))
  return v * v
}

/** Zufällige Reihenfolge; der zuletzt gespielte Titel kommt nicht direkt noch einmal. */
export function shuffle(tracks: Track[], lastPath?: string | null, random = Math.random): Track[] {
  const list = [...tracks]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  if (list.length > 1 && list[0].path === lastPath) [list[0], list[1]] = [list[1], list[0]]
  return list
}

/** Stimmung zum Tastenkürzel Alt+1 … Alt+9 (nur Stimmungen mit Musik zählen). */
export function moodForDigit(moods: Mood[], digit: number): Mood | undefined {
  return moods.filter((m) => m.tracks.length > 0)[digit - 1]
}

type AudioLike = Pick<
  HTMLAudioElement,
  'src' | 'volume' | 'currentTime' | 'duration' | 'play' | 'pause' | 'addEventListener' | 'preload'
>

interface Deck {
  el: AudioLike
  gain: number
  timer: ReturnType<typeof setInterval> | null
  track: Track | null
  ending: boolean
}

const TICK_MS = 50

export class MusicEngine {
  private decks: [Deck, Deck] | null = null
  private active = 0
  private tracks: Track[] = []
  private queue: Track[] = []
  private failures = 0
  private readonly createAudio: () => AudioLike
  private readonly store: typeof useMusic

  constructor(createAudio: () => AudioLike = () => new Audio(), store: typeof useMusic = useMusic) {
    this.createAudio = createAudio
    this.store = store
  }

  private get state() {
    return this.store.getState()
  }

  private getDecks(): [Deck, Deck] {
    if (!this.decks) {
      const make = (): Deck => {
        const el = this.createAudio()
        el.preload = 'auto'
        const deck: Deck = { el, gain: 0, timer: null, track: null, ending: false }
        el.addEventListener('timeupdate', () => this.onTime(deck))
        el.addEventListener('ended', () => this.onEnded(deck))
        el.addEventListener('error', () => this.onError(deck))
        return deck
      }
      this.decks = [make(), make()]
    }
    return this.decks
  }

  private apply(deck: Deck) {
    deck.el.volume = Math.min(1, Math.max(0, deck.gain * perceivedVolume(this.state.volume)))
  }

  private fadeTo(deck: Deck, target: number, then?: () => void) {
    if (deck.timer) clearInterval(deck.timer)
    deck.timer = null
    const steps = Math.round((this.state.fadeSeconds * 1000) / TICK_MS)
    if (steps <= 0) {
      deck.gain = target
      this.apply(deck)
      then?.()
      return
    }
    const delta = (target - deck.gain) / steps
    let left = steps
    deck.timer = setInterval(() => {
      left -= 1
      deck.gain = left <= 0 ? target : deck.gain + delta
      this.apply(deck)
      if (left <= 0) {
        clearInterval(deck.timer!)
        deck.timer = null
        then?.()
      }
    }, TICK_MS)
  }

  private isActive(deck: Deck) {
    return this.decks?.[this.active] === deck
  }

  private onTime(deck: Deck) {
    if (!this.isActive(deck) || !this.state.playing || deck.ending) return
    const { duration, currentTime } = deck.el
    const fade = this.state.fadeSeconds
    // Rechtzeitig vor dem Ende zum nächsten Titel überblenden (nur bei Titeln, die lang genug sind)
    if (fade > 0 && Number.isFinite(duration) && duration > fade * 2 && duration - currentTime <= fade) {
      deck.ending = true
      this.startNext()
    }
  }

  private onEnded(deck: Deck) {
    if (this.isActive(deck) && this.state.playing && !deck.ending) this.startNext()
  }

  private onError(deck: Deck) {
    if (!this.isActive(deck) || !deck.track) return
    this.failures += 1
    const name = deck.track.title
    if (this.failures >= Math.max(1, this.tracks.length)) {
      this.store.setState({ playing: false, error: `Musik lässt sich nicht abspielen („${name}“)` })
      return
    }
    if (this.state.playing) this.startNext()
    this.store.setState({ error: `„${name}“ übersprungen (Format nicht abspielbar?)` })
  }

  private startNext() {
    if (this.tracks.length === 0) return
    if (this.queue.length === 0) this.queue = shuffle(this.tracks, this.state.track?.path)
    const track = this.queue.shift()!
    const decks = this.getDecks()
    const old = decks[this.active]
    this.active = 1 - this.active
    const next = decks[this.active]

    next.track = track
    next.ending = false
    next.gain = 0
    next.el.src = trackUrl(track.path)
    next.el.currentTime = 0
    this.apply(next)
    Promise.resolve(next.el.play()).then(
      () => {
        this.failures = 0
      },
      () => undefined, // Fehler meldet das „error“-Ereignis
    )
    this.fadeTo(next, 1)
    if (old.track) this.fadeTo(old, 0, () => old.el.pause())
    this.store.setState({ track, playing: true, error: null })
  }

  /** Stimmung starten (oder fortsetzen, wenn sie schon gewählt ist). false = keine Musik vorhanden. */
  playMood(mood: Mood): boolean {
    if (mood.tracks.length === 0) {
      this.store.setState({ error: `Keine Musik im Ordner „${mood.name}“` })
      return false
    }
    const same = this.state.mood === mood.name && this.tracks.length > 0
    if (same && this.state.playing) return true
    if (same && this.decks?.[this.active].track) {
      this.tracks = mood.tracks
      this.resume()
      return true
    }
    this.tracks = mood.tracks
    this.queue = shuffle(mood.tracks, this.state.track?.path)
    this.failures = 0
    this.store.setState({ mood: mood.name })
    this.startNext()
    return true
  }

  /** Langsam ausblenden; Position bleibt erhalten (Alt+M setzt fort). */
  pause() {
    if (!this.state.playing) return
    this.store.setState({ playing: false })
    const deck = this.decks?.[this.active]
    if (deck) this.fadeTo(deck, 0, () => deck.el.pause())
  }

  /** Setzt den aktuellen Titel fort. false = es gibt keinen (dann `playMood`). */
  resume(): boolean {
    const deck = this.decks?.[this.active]
    if (!deck?.track || this.tracks.length === 0) return false
    Promise.resolve(deck.el.play()).catch(() => undefined)
    this.store.setState({ playing: true, error: null })
    this.fadeTo(deck, 1)
    return true
  }

  /** Alt+M: Pause/Fortsetzen; ohne laufenden Titel die zuletzt gewählte (sonst erste) Stimmung. */
  toggle(moods: Mood[]): boolean {
    if (this.state.playing) {
      this.pause()
      return true
    }
    if (this.resume()) return true
    const withMusic = moods.filter((m) => m.tracks.length > 0)
    const mood = withMusic.find((m) => m.name === this.state.mood) ?? withMusic[0]
    if (!mood) {
      this.store.setState({ error: 'Noch keine Musik im Musikordner' })
      return false
    }
    return this.playMood(mood)
  }

  next() {
    if (this.tracks.length > 0) this.startNext()
  }

  setVolume(volume: number) {
    this.store.setState({ volume: Math.round(Math.min(1, Math.max(0, volume)) * 100) / 100 })
    this.decks?.forEach((d) => this.apply(d))
  }

  setFadeSeconds(seconds: number) {
    this.store.setState({ fadeSeconds: Math.min(15, Math.max(0, seconds)) })
  }
}

/** Eine Instanz für die ganze App – läuft weiter, auch wenn Seiten wechseln oder F9 aktiv ist. */
export const music = new MusicEngine()
