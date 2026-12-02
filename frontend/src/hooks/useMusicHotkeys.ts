import { useEffect, useRef } from 'react'
import { useMusicLibrary } from '@/api/music'
import { type Mood, moodForDigit, music, useMusic } from '@/lib/music'
import { useToasts } from '@/stores/toast'

/** Tastenkürzel der Stimmungsmusik – greifen überall, auch in der Spieleransicht (F9).
 *  Alt+M Start/Pause · Alt+1…9 Stimmung · Alt+0 ausblenden · Alt+. nächster Titel · Alt+↑/↓ Lautstärke */
export function musicHotkey(e: Pick<KeyboardEvent, 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'code'>):
  | { action: 'toggle' | 'stop' | 'next' | 'louder' | 'quieter' }
  | { action: 'mood'; digit: number }
  | null {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return null
  const digit = /^Digit([0-9])$/.exec(e.code) ?? /^Numpad([0-9])$/.exec(e.code)
  if (digit) return digit[1] === '0' ? { action: 'stop' } : { action: 'mood', digit: Number(digit[1]) }
  switch (e.code) {
    case 'KeyM':
      return { action: 'toggle' }
    case 'Period':
    case 'NumpadDecimal':
      return { action: 'next' }
    case 'ArrowUp':
      return { action: 'louder' }
    case 'ArrowDown':
      return { action: 'quieter' }
    default:
      return null
  }
}

export function useMusicHotkeys() {
  const { data } = useMusicLibrary()
  const moods = useRef<Mood[]>([])
  useEffect(() => {
    moods.current = data?.moods ?? []
  }, [data])
  const toast = useToasts((s) => s.show)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      const hit = musicHotkey(e)
      if (!hit) return
      e.preventDefault()
      const s = useMusic.getState()
      switch (hit.action) {
        case 'toggle':
          if (music.toggle(moods.current)) {
            const now = useMusic.getState()
            toast(now.playing ? `Musik: ${now.mood ?? ''}` : 'Musik pausiert', undefined, 2500)
          } else toast(useMusic.getState().error ?? 'Keine Musik', undefined, 4000)
          break
        case 'stop':
          music.pause()
          toast('Musik ausgeblendet', undefined, 2500)
          break
        case 'next':
          music.next()
          break
        case 'louder':
        case 'quieter':
          music.setVolume(s.volume + (hit.action === 'louder' ? 0.1 : -0.1))
          toast(`Lautstärke ${Math.round(useMusic.getState().volume * 100)} %`, undefined, 1500)
          break
        case 'mood': {
          const mood = moodForDigit(moods.current, hit.digit)
          if (!mood) toast(`Keine Stimmung auf Alt+${hit.digit} – Musikordner füllen`, undefined, 4000)
          else if (music.playMood(mood)) toast(`Musik: ${mood.name}`, undefined, 2500)
          break
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toast])
}
