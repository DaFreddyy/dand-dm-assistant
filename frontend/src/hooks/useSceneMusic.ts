import { useEffect, useRef } from 'react'
import { useMusicLibrary } from '@/api/music'
import { music, useMusic } from '@/lib/music'
import { useToasts } from '@/stores/toast'

/** Sitzungsmodus: Wird eine Szene mit Stimmungsmusik aktiv, blendet die Musik dorthin über (abschaltbar). */
export function useSceneMusic(scene: { id: number; music_mood?: string | null } | undefined) {
  const { data: lib } = useMusicLibrary()
  const toast = useToasts((s) => s.show)
  const applied = useRef<string | null>(null)
  const key = scene?.music_mood ? `${scene.id}:${scene.music_mood}` : null

  useEffect(() => {
    if (!key || !lib || applied.current === key) return
    applied.current = key
    if (!useMusic.getState().sceneControl) return
    const mood = lib.moods.find((m) => m.name === scene!.music_mood)
    if (!mood || mood.tracks.length === 0) {
      toast(`Stimmungsmusik „${scene!.music_mood}“: Ordner fehlt oder ist leer`, undefined, 4000)
      return
    }
    if (useMusic.getState().mood === mood.name && useMusic.getState().playing) return
    if (music.playMood(mood)) toast(`Musik: ${mood.name}`, undefined, 2500)
  }, [key, lib, scene, toast])
}
