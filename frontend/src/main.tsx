import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AssetsGate } from '@/components/mapkit/AssetsGate'
import { AppShell } from '@/components/layout/AppShell'
import { OverviewPage } from '@/pages/OverviewPage'
import { PlaceholderPage } from '@/pages/PlaceholderPage'
import { FactionDetailPage, FactionListPage } from '@/pages/factions/FactionPages'
import { NpcDetailPage } from '@/pages/npcs/NpcDetailPage'
import { NpcListPage } from '@/pages/npcs/NpcListPage'
import { PcDetailPage } from '@/pages/pcs/PcDetailPage'
import { PcListPage } from '@/pages/pcs/PcListPage'
import { MemoryPage } from '@/pages/memory/MemoryPage'
import { LocationDetailPage, LocationListPage } from '@/pages/locations/LocationPages'
import { MapDetailPage, MapListPage } from '@/pages/maps/MapPages'
import { MapBuilderPage } from '@/pages/maps/MapBuilderPage'
import { PresentationPage } from '@/components/PlayerView'
import { AdventureDetailPage, AdventureListPage } from '@/pages/adventures/AdventurePages'
import { QuestDetailPage, QuestListPage } from '@/pages/adventures/QuestPages'
import { HandoutDetailPage, HandoutListPage } from '@/pages/handouts/HandoutPages'
import { RandomTableDetailPage, RandomTableListPage } from '@/pages/tables/RandomTablePages'
import { TemplateDetailPage, TemplateListPage } from '@/pages/templates/TemplatePages'
import { ScenePage } from '@/pages/adventures/ScenePage'
import { GraphPage } from '@/pages/GraphPage'
import { RulesPage } from '@/pages/RulesPage'
import { BattlePage } from '@/pages/BattlePage'
import { TrashPage } from '@/pages/TrashPage'
import { SessionModePage } from '@/pages/SessionModePage'
import { TagsPage } from '@/pages/TagsPage'
import { TimelinePage } from '@/pages/TimelinePage'
import { SessionDetailPage, SessionListPage } from '@/pages/sessions/SessionPages'
import '@fontsource-variable/alegreya/wght.css'
import '@fontsource-variable/alegreya/wght-italic.css'
import '@fontsource-variable/cinzel/wght.css'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    // Lokales Backend: kein Netz-Retry-Theater, kein Neuladen beim Fensterwechsel nötig
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 30_000 },
  },
})

const router = createBrowserRouter([
  // Zweites Fenster für Beamer/TV: nur Spieleransicht, ohne App-Oberfläche
  { path: '/praesentation', element: <PresentationPage /> },
  {
    element: <AppShell />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'spieler', element: <PcListPage /> },
      { path: 'spieler/:id', element: <PcDetailPage /> },
      { path: 'npcs', element: <NpcListPage /> },
      { path: 'npcs/:id', element: <NpcDetailPage /> },
      { path: 'fraktionen', element: <FactionListPage /> },
      { path: 'fraktionen/:id', element: <FactionDetailPage /> },
      { path: 'sitzungen', element: <SessionListPage /> },
      { path: 'sitzungen/:id', element: <SessionDetailPage /> },
      { path: 'gedaechtnis', element: <MemoryPage /> },
      { path: 'beziehungen', element: <GraphPage /> },
      { path: 'orte', element: <LocationListPage /> },
      { path: 'orte/:id', element: <LocationDetailPage /> },
      { path: 'karten', element: <MapListPage /> },
      { path: 'karten/:id', element: <MapDetailPage /> },
      { path: 'karten/:id/bauen', element: <MapBuilderPage /> },
      { path: 'abenteuer', element: <AdventureListPage /> },
      { path: 'abenteuer/:id', element: <AdventureDetailPage /> },
      { path: 'szenen/:id', element: <ScenePage /> },
      { path: 'quests', element: <QuestListPage /> },
      { path: 'quests/:id', element: <QuestDetailPage /> },
      { path: 'handouts', element: <HandoutListPage /> },
      { path: 'handouts/:id', element: <HandoutDetailPage /> },
      { path: 'tabellen', element: <RandomTableListPage /> },
      { path: 'tabellen/:id', element: <RandomTableDetailPage /> },
      { path: 'vorlagen', element: <TemplateListPage /> },
      { path: 'vorlagen/:id', element: <TemplateDetailPage /> },
      { path: 'regeln', element: <RulesPage /> },
      { path: 'tags', element: <TagsPage /> },
      { path: 'zeitleiste', element: <TimelinePage /> },
      { path: 'spieltisch', element: <SessionModePage /> },
      { path: 'kampf', element: <BattlePage /> },
      { path: 'papierkorb', element: <TrashPage /> },
      { path: '*', element: <PlaceholderPage /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AssetsGate>
        <RouterProvider router={router} />
      </AssetsGate>
    </QueryClientProvider>
  </StrictMode>,
)
