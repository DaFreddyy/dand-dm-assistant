import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router'

/** Aktiver Abschnitt einer Detailseite im URL-Hash (#werte) – bleibt beim Tab-Wechsel und Neuladen erhalten. */
export function useSection<T extends string>(sections: readonly T[], fallback: T): [T, (s: T) => void] {
  const { hash, pathname } = useLocation()
  const navigate = useNavigate()
  const current = hash.slice(1) as T
  const active = sections.includes(current) ? current : fallback
  const set = useCallback(
    (s: T) => navigate({ pathname, hash: s === fallback ? '' : s }, { replace: true }),
    [navigate, pathname, fallback],
  )
  return [active, set]
}
