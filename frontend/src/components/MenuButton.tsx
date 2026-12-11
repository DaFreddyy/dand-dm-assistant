import { ChevronDown } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui'
import { cn } from '@/lib/utils'

/**
 * Knopf mit aufklappendem Menü (seltener gebrauchte Aktionen). Schließt bei Klick daneben,
 * Esc oder nach einem Klick auf einen Eintrag (außer der Eintrag hält es mit `data-keep-open` offen).
 */
export function MenuButton({ label, icon, children, align = 'right', title }: { label: ReactNode; icon?: ReactNode; children: ReactNode; align?: 'left' | 'right'; title?: string }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={root} className="relative">
      <Button aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={title}>
        {icon}
        {label}
        <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
      </Button>
      {open && (
        <div
          role="menu"
          className={cn(
            'absolute z-40 mt-1 flex min-w-56 flex-col gap-0.5 rounded-lg border border-border bg-panel p-1 shadow-lg',
            '[&_button]:w-full [&_button]:justify-start',
            align === 'right' ? 'right-0' : 'left-0',
          )}
          onClick={(e) => {
            if (!(e.target as HTMLElement).closest('[data-keep-open]')) setOpen(false)
          }}
        >
          {children}
        </div>
      )}
    </div>
  )
}
