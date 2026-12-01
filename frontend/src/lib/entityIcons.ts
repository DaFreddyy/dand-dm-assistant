import { CalendarDays, Flag, NotebookPen, ScrollText, Shield, Users } from 'lucide-react'
import type { SearchHit } from '@/api/memory'

export const ENTITY_ICON: Record<SearchHit['type'], typeof Users> = {
  pc: Shield,
  npc: Users,
  faction: Flag,
  session: CalendarDays,
  interaction: NotebookPen,
  thread: ScrollText,
}
