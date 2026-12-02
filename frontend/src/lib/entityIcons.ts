import {
  BookMarked,
  CalendarDays,
  Clapperboard,
  FileText,
  Flag,
  Gavel,
  History,
  Map as MapIcon,
  MapPin,
  NotebookPen,
  ScrollText,
  Shield,
  Swords,
  Users,
} from 'lucide-react'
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
  adventure: Swords,
  scene: Clapperboard,
  quest: BookMarked,
  house_rule: Gavel,
  handout: FileText,
  timeline_event: History,
}
