import {
  BookOpenText,
  CalendarDays,
  Dices,
  FileText,
  Flag,
  History,
  LayoutTemplate,
  Map,
  MapPin,
  NotebookPen,
  Scale,
  ScrollText,
  Share2,
  Shield,
  Swords,
  Tags,
  Trash2,
  type LucideIcon,
  Users,
} from 'lucide-react'

/** Bis zu dieser Phase ist alles umgesetzt. */
export const CURRENT_PHASE = 5

export interface AppModule {
  path: string
  label: string
  icon: LucideIcon
  phase: number
  description: string
  /** schon nutzbar, obwohl die Phase noch nicht abgeschlossen ist */
  ready?: boolean
}

export const MODULES: AppModule[] = [
  { path: '/', label: 'Übersicht', icon: BookOpenText, phase: 0, description: 'Kampagne im Überblick' },
  { path: '/sitzungen', label: 'Sitzungen', icon: CalendarDays, phase: 2, description: 'Sessions, Anwesenheit und Notizen' },
  { path: '/spieler', label: 'Spielercharaktere', icon: Shield, phase: 1, description: 'PCs mit Kampf- und Probenwerten, Story und Porträt' },
  { path: '/npcs', label: 'NPCs', icon: Users, phase: 1, description: 'NPCs mit Rollenspiel-Hilfen und Stat-Block' },
  { path: '/vorlagen', label: 'Vorlagen', icon: LayoutTemplate, phase: 5, ready: true, description: 'Stat-Vorlagen für NPCs und Monster – auf NPCs ziehen, Werte erben' },
  { path: '/fraktionen', label: 'Fraktionen', icon: Flag, phase: 1, description: 'Gruppierungen und ihre Ziele' },
  { path: '/beziehungen', label: 'Beziehungen', icon: Share2, phase: 5, ready: true, description: 'Beziehungsgraph: Haltungen, Fraktionen, Begegnungen, Erwähnungen' },
  { path: '/gedaechtnis', label: 'Begegnungen', icon: NotebookPen, phase: 2, description: 'Wer hat wen wann wo getroffen – Haltungen und offene Fäden' },
  { path: '/zeitleiste', label: 'Zeitleiste', icon: History, phase: 5, ready: true, description: 'Sitzungen, Begegnungen und Ereignisse nach In-Game-Datum' },
  { path: '/orte', label: 'Orte', icon: MapPin, phase: 3, description: 'Welt → Region → Stadt → Gebäude → Raum' },
  { path: '/karten', label: 'Karten', icon: Map, phase: 3, description: 'Übersichtskarten und Battlemaps mit Pins' },
  { path: '/abenteuer', label: 'Abenteuer', icon: Swords, phase: 4, description: 'Plots, Szenen, Encounter und Verzweigungen' },
  { path: '/regeln', label: 'Regeln', icon: Scale, phase: 5, ready: true, description: 'SRD 5.2.1 auf Deutsch und Englisch – Alt+R von überall' },
  { path: '/quests', label: 'Quests', icon: ScrollText, phase: 4, description: 'Haupt- und Nebenquests mit Verlauf' },
  { path: '/handouts', label: 'Handouts', icon: FileText, phase: 5, ready: true, description: 'Briefe, Bilder und Aushänge zum Zeigen' },
  { path: '/tabellen', label: 'Zufallstabellen', icon: Dices, phase: 5, ready: true, description: 'Namen, Begegnungen, Beute, Wetter, Gerüchte – Würfeln per Klick' },
  { path: '/tags', label: 'Tags', icon: Tags, phase: 5, ready: true, description: 'Schlagwörter für alle Einträge – vergeben im Kontextpanel' },
  { path: '/papierkorb', label: 'Papierkorb', icon: Trash2, phase: 5, ready: true, description: 'Gelöschtes ansehen und wiederherstellen' },
]

export function moduleForPath(pathname: string): AppModule | undefined {
  if (pathname === '/') return MODULES[0]
  return MODULES.find((m) => m.path !== '/' && pathname.startsWith(m.path))
}
