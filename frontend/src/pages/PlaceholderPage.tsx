import { Construction } from 'lucide-react'
import { useLocation } from 'react-router'
import { useTab } from '@/hooks/useTab'
import { moduleForPath } from '@/modules'

export function PlaceholderPage() {
  const { pathname } = useLocation()
  const module = moduleForPath(pathname)
  useTab(module?.label ?? 'Nicht gefunden')

  if (!module) {
    return <div className="p-8 text-muted">Diese Seite gibt es nicht.</div>
  }
  return (
    <div className="grid h-full place-items-center p-8">
      <div className="max-w-sm text-center">
        <module.icon className="mx-auto mb-3 size-10 text-muted" />
        <h1 className="text-xl font-semibold">{module.label}</h1>
        <p className="mt-1 text-sm text-muted">{module.description}</p>
        <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted">
          <Construction className="size-3.5" /> Kommt in Phase {module.phase}
        </p>
      </div>
    </div>
  )
}
