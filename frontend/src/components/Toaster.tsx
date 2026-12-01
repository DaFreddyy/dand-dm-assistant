import { X } from 'lucide-react'
import { useToasts } from '@/stores/toast'

export function Toaster() {
  const { toasts, dismiss } = useToasts()
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex items-center gap-3 rounded-lg border border-l-4 border-border border-l-accent bg-panel-2 px-4 py-2.5 text-sm shadow-xl"
        >
          <span>{t.message}</span>
          {t.action && (
            <button
              className="font-semibold text-accent hover:underline"
              onClick={() => {
                t.action!.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          )}
          <button onClick={() => dismiss(t.id)} aria-label="Schließen" className="text-muted hover:text-fg">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  )
}
