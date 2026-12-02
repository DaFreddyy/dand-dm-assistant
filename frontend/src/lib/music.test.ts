import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { musicHotkey } from '@/hooks/useMusicHotkeys'
import { type Mood, MusicEngine, moodForDigit, perceivedVolume, shuffle, trackUrl, useMusic } from './music'

type Listener = () => void

class FakeAudio {
  src = ''
  volume = 1
  currentTime = 0
  duration = NaN
  preload = ''
  paused = true
  listeners: Record<string, Listener[]> = {}
  play = vi.fn(() => {
    this.paused = false
    return Promise.resolve()
  })
  pause = vi.fn(() => {
    this.paused = true
  })
  addEventListener(type: string, fn: Listener) {
    ;(this.listeners[type] ??= []).push(fn)
  }
  emit(type: string) {
    this.listeners[type]?.forEach((fn) => fn())
  }
}

const kampf: Mood = {
  name: 'Kampf',
  tracks: [
    { path: 'Kampf/a.mp3', title: 'a' },
    { path: 'Kampf/b.mp3', title: 'b' },
  ],
}
const taverne: Mood = { name: 'Taverne', tracks: [{ path: 'Taverne/Laute & Bier.mp3', title: 'Laute & Bier' }] }
const leer: Mood = { name: 'Rast', tracks: [] }

function setup() {
  const audios: FakeAudio[] = []
  const engine = new MusicEngine(() => {
    const a = new FakeAudio()
    audios.push(a)
    return a as unknown as HTMLAudioElement
  })
  return { engine, audios }
}

beforeEach(() => {
  vi.useFakeTimers()
  useMusic.setState({ mood: null, track: null, playing: false, volume: 1, fadeSeconds: 1, sceneControl: true, error: null })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('Hilfsfunktionen', () => {
  it('kodiert Pfade für die URL', () => {
    expect(trackUrl('Taverne/Laute & Bier.mp3')).toBe('/api/music/file/Taverne/Laute%20%26%20Bier.mp3')
  })

  it('Lautstärke quadratisch und begrenzt', () => {
    expect(perceivedVolume(0.5)).toBe(0.25)
    expect(perceivedVolume(2)).toBe(1)
    expect(perceivedVolume(-1)).toBe(0)
  })

  it('mischt, ohne den letzten Titel direkt zu wiederholen', () => {
    for (let i = 0; i < 20; i++) {
      const list = shuffle(kampf.tracks, 'Kampf/a.mp3')
      expect(list[0].path).toBe('Kampf/b.mp3')
      expect(list).toHaveLength(2)
    }
    expect(shuffle(taverne.tracks, taverne.tracks[0].path)).toEqual(taverne.tracks)
  })

  it('Alt+Nummer zählt nur Stimmungen mit Musik', () => {
    const moods = [leer, kampf, taverne]
    expect(moodForDigit(moods, 1)?.name).toBe('Kampf')
    expect(moodForDigit(moods, 2)?.name).toBe('Taverne')
    expect(moodForDigit(moods, 3)).toBeUndefined()
  })

  it('erkennt die Musik-Tastenkürzel', () => {
    const k = (code: string, extra = {}) => musicHotkey({ altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, code, ...extra })
    expect(k('KeyM')).toEqual({ action: 'toggle' })
    expect(k('Digit3')).toEqual({ action: 'mood', digit: 3 })
    expect(k('Numpad2')).toEqual({ action: 'mood', digit: 2 })
    expect(k('Digit0')).toEqual({ action: 'stop' })
    expect(k('Period')).toEqual({ action: 'next' })
    expect(k('ArrowUp')).toEqual({ action: 'louder' })
    expect(k('ArrowDown')).toEqual({ action: 'quieter' })
    // bestehende Kürzel bleiben unberührt
    for (const code of ['KeyR', 'KeyB', 'KeyI', 'KeyK', 'KeyN', 'KeyL', 'ArrowLeft', 'ArrowRight']) expect(k(code)).toBeNull()
    expect(k('KeyM', { ctrlKey: true })).toBeNull() // AltGr = Strg+Alt
    expect(k('KeyM', { altKey: false })).toBeNull()
  })
})

describe('MusicEngine', () => {
  it('startet eine Stimmung und blendet ein', () => {
    const { engine, audios } = setup()
    expect(engine.playMood(kampf)).toBe(true)
    const deck = audios.find((a) => a.src)!
    expect(deck.src).toMatch(/^\/api\/music\/file\/Kampf\/[ab]\.mp3$/)
    expect(deck.play).toHaveBeenCalled()
    expect(deck.volume).toBe(0)
    vi.advanceTimersByTime(500)
    expect(deck.volume).toBeGreaterThan(0.3)
    expect(deck.volume).toBeLessThan(0.7)
    vi.advanceTimersByTime(600)
    expect(deck.volume).toBe(1)
    expect(useMusic.getState()).toMatchObject({ mood: 'Kampf', playing: true })
  })

  it('blendet beim Stimmungswechsel über', () => {
    const { engine, audios } = setup()
    engine.playMood(kampf)
    vi.advanceTimersByTime(1100)
    const [second, first] = audios // Spuren wechseln sich ab: erste Stimmung auf Spur 2
    engine.playMood(taverne)
    expect(second.src).toBe(trackUrl('Taverne/Laute & Bier.mp3'))
    vi.advanceTimersByTime(500)
    expect(first.volume).toBeGreaterThan(0.3)
    expect(second.volume).toBeGreaterThan(0.3)
    vi.advanceTimersByTime(600)
    expect(first.volume).toBe(0)
    expect(first.pause).toHaveBeenCalled()
    expect(second.volume).toBe(1)
    expect(useMusic.getState().mood).toBe('Taverne')
  })

  it('gleiche Stimmung erneut wählen startet nicht neu', () => {
    const { engine, audios } = setup()
    engine.playMood(kampf)
    const src = audios[1].src
    engine.playMood(kampf)
    expect(audios[0].src).toBe('')
    expect(audios[1].src).toBe(src)
  })

  it('leere Stimmung meldet einen Hinweis', () => {
    const { engine } = setup()
    expect(engine.playMood(leer)).toBe(false)
    expect(useMusic.getState().error).toContain('Rast')
    expect(useMusic.getState().playing).toBe(false)
  })

  it('pausiert mit Ausblenden und setzt fort', () => {
    const { engine, audios } = setup()
    engine.playMood(taverne)
    vi.advanceTimersByTime(1100)
    const deck = audios[1]
    engine.pause()
    expect(useMusic.getState().playing).toBe(false)
    vi.advanceTimersByTime(1100)
    expect(deck.volume).toBe(0)
    expect(deck.pause).toHaveBeenCalled()

    expect(engine.toggle([taverne])).toBe(true)
    expect(useMusic.getState().playing).toBe(true)
    expect(deck.play).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(1100)
    expect(deck.volume).toBe(1)
  })

  it('Alt+M ohne laufenden Titel startet die zuletzt gewählte Stimmung', () => {
    const { engine } = setup()
    useMusic.setState({ mood: 'Taverne' })
    expect(engine.toggle([leer, kampf, taverne])).toBe(true)
    expect(useMusic.getState().track?.path).toBe('Taverne/Laute & Bier.mp3')
    useMusic.setState({ playing: false, track: null })
    expect(new MusicEngine(() => new FakeAudio() as unknown as HTMLAudioElement).toggle([leer])).toBe(false)
  })

  it('blendet vor dem Titelende zum nächsten Titel über', () => {
    const { engine, audios } = setup()
    engine.playMood(kampf)
    vi.advanceTimersByTime(1100)
    const deck = audios[1]
    const first = useMusic.getState().track!.path
    deck.duration = 120
    deck.currentTime = 100
    deck.emit('timeupdate')
    expect(audios[0].src).toBe('')
    deck.currentTime = 119.2
    deck.emit('timeupdate')
    expect(audios[0].src).toBe(trackUrl(kampf.tracks.find((t) => t.path !== first)!.path))
    deck.emit('timeupdate') // nur einmal wechseln
    deck.emit('ended')
    expect(audios[1].src).toBe(trackUrl(first))
  })

  it('kurze Titel wechseln erst am Ende', () => {
    const { engine, audios } = setup()
    engine.playMood(taverne)
    const deck = audios[1]
    deck.duration = 1.5
    deck.currentTime = 1
    deck.emit('timeupdate')
    expect(audios[0].src).toBe('')
    deck.emit('ended')
    expect(audios[0].src).toBe(trackUrl('Taverne/Laute & Bier.mp3')) // ein Titel → Schleife
  })

  it('überspringt nicht abspielbare Titel und gibt irgendwann auf', () => {
    const { engine, audios } = setup()
    engine.playMood(kampf)
    audios[1].emit('error')
    expect(useMusic.getState().error).toContain('übersprungen')
    expect(audios[0].src).not.toBe('')
    audios[0].emit('error')
    expect(useMusic.getState().playing).toBe(false)
    expect(useMusic.getState().error).toContain('nicht abspielen')
  })

  it('Lautstärke wirkt sofort auf die laufende Spur', () => {
    const { engine, audios } = setup()
    engine.playMood(taverne)
    vi.advanceTimersByTime(1100)
    engine.setVolume(0.5)
    expect(audios[1].volume).toBe(0.25)
    engine.setVolume(3)
    expect(useMusic.getState().volume).toBe(1)
  })

  it('ohne Überblendzeit wird sofort umgeschaltet', () => {
    useMusic.setState({ fadeSeconds: 0 })
    const { engine, audios } = setup()
    engine.playMood(kampf)
    expect(audios[1].volume).toBe(1)
    engine.playMood(taverne)
    expect(audios[1].pause).toHaveBeenCalled()
    expect(audios[0].volume).toBe(1)
  })
})
