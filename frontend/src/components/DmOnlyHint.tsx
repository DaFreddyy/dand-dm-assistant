import { EyeOff } from 'lucide-react'

/** Hinweis, dass diese Felder nie in der Spieleransicht auftauchen. */
export function DmOnlyHint() {
  return (
    <p className="flex items-center gap-2 text-xs text-muted md:col-span-2">
      <EyeOff className="size-3.5" /> Nur für dich sichtbar – erscheint nie in der Spieleransicht.
    </p>
  )
}
