import type { ReactNode } from 'react'
import { useAssets } from '@/api/assets'

/**
 * Lädt beim Start einmal die eigenen Grafiken (lokaler Ordner), damit Karten sie gleich beim
 * ersten Zeichnen kennen. Schlägt das fehl, läuft die App ohne sie weiter.
 */
export function AssetsGate({ children }: { children: ReactNode }) {
  const { isPending } = useAssets()
  return isPending ? null : <>{children}</>
}
