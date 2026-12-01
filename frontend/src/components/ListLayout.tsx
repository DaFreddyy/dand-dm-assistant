import { Plus, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button, Kbd } from '@/components/ui'

export function ListLayout({
  title,
  count,
  search,
  onSearch,
  onCreate,
  createLabel,
  filters,
  children,
  empty,
}: {
  title: string
  count?: number
  search: string
  onSearch: (q: string) => void
  onCreate: () => void
  createLabel: string
  filters?: ReactNode
  children: ReactNode
  empty?: ReactNode
}) {
  return (
    <div className="mx-auto max-w-6xl space-y-5 p-8">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-semibold">
          {title} {count !== undefined && <span className="text-base font-normal text-muted">({count})</span>}
        </h1>
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
          <input
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Filtern…"
            aria-label="Filtern"
            className="h-9 w-56 rounded-md border border-border bg-panel pr-3 pl-8 text-sm focus:border-accent focus:outline-none"
          />
        </div>
        {filters}
        <Button variant="primary" onClick={onCreate} title="Neu anlegen (Alt+N)">
          <Plus className="size-4" /> {createLabel} <Kbd>Alt N</Kbd>
        </Button>
      </header>
      {count === 0 && !search ? empty : children}
    </div>
  )
}

export function EmptyState({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-lg border border-dashed border-border py-16 text-center text-muted">
      <div className="mb-3 [&>svg]:size-10">{icon}</div>
      <p className="mb-4 text-sm">{text}</p>
      {action}
    </div>
  )
}
