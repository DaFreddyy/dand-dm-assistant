import { Pin, PinOff } from 'lucide-react'
import { Button } from '@/components/ui'
import { useRules } from '@/stores/rules'

/** Regel am Spieltisch anheften / lösen (in der Regelsuche auch per Enter) */
export function PinButton({ ruleId }: { ruleId: string }) {
  const pinned = useRules((s) => s.pins.includes(ruleId))
  const togglePin = useRules((s) => s.togglePin)
  return (
    <Button size="sm" variant={pinned ? 'primary' : 'secondary'} onClick={() => togglePin(ruleId)} title="Am Spieltisch anheften (Enter)">
      {pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
      {pinned ? 'Gelöst' : 'Anheften'}
    </Button>
  )
}
