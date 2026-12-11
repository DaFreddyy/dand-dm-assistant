import { MonitorUp, MonitorX } from 'lucide-react'
import { isPresented, type PresentIn, usePresent, usePresentationTarget } from '@/api/world'
import { Button } from '@/components/ui'
import { useToasts } from '@/stores/toast'

/**
 * „An Spieler senden“: schickt Porträt, Vorlesetext, Handout oder Quests in die Spieleransicht.
 * Wird es gerade gezeigt, blendet ein zweiter Klick es wieder aus (Schwarzbild).
 * Was die Spieler davon sehen, filtert der Server (/api/player/*).
 */
export function PresentButton({
  body,
  label = 'An Spieler senden',
  shownLabel = 'Wird gezeigt – ausblenden',
  toastText = 'Wird den Spielern gezeigt',
  size = 'sm',
  disabled,
  title,
}: {
  body: PresentIn
  label?: string
  shownLabel?: string
  toastText?: string
  size?: 'sm' | 'md'
  disabled?: boolean
  title?: string
}) {
  const present = usePresent()
  const { data: target } = usePresentationTarget()
  const toast = useToasts((s) => s.show)
  const shown = isPresented(target, body)

  function onClick() {
    if (shown) {
      present.mutate({ mode: 'blank' }, { onSuccess: () => toast('Ausgeblendet') })
      return
    }
    present.mutate(body, {
      onSuccess: () => toast(toastText),
      onError: (e) => toast(e instanceof Error ? e.message : 'Senden fehlgeschlagen'),
    })
  }

  return (
    <Button
      size={size}
      variant={shown ? 'primary' : 'secondary'}
      onClick={onClick}
      disabled={disabled || present.isPending}
      aria-pressed={shown}
      title={title ?? (shown ? 'Spieleransicht ausblenden (Schwarzbild)' : 'In der Spieleransicht zeigen (F9 / Spielerfenster)')}
    >
      {shown ? <MonitorX className="size-4" /> : <MonitorUp className="size-4" />}
      {shown ? shownLabel : label}
    </Button>
  )
}
