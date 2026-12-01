import { CalendarDays, Flag, Map as MapIcon, MapPin, NotebookPen, ScrollText, Shield, Users } from 'lucide-react'
import type { SearchHit } from '@/api/memory'

export const ENTITY_ICON: Record<SearchHit['type'], typeof Users> = {
  pc: Shield,
  npc: Users,
  faction: Flag,
  session: CalendarDays,
  interaction: NotebookPen,
  thread: ScrollText,
  location: MapPin,
  map: MapIcon,
}
