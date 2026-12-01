import { cva, type VariantProps } from 'class-variance-authority'
import { Check, Loader2, TriangleAlert, X } from 'lucide-react'
import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
  useEffect,
  useRef,
} from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-fg shadow-sm hover:brightness-110',
        secondary: 'border border-border bg-panel-2 hover:bg-border/60',
        ghost: 'hover:bg-panel-2',
      },
      size: { sm: 'h-8 px-3', md: 'h-9 px-4', icon: 'h-8 w-8' },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

export function Button({
  className,
  variant,
  size,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />
}

const fieldClass =
  'w-full rounded-md border border-border bg-panel px-3 py-2 text-sm placeholder:text-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/35'

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldClass, 'h-9', className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldClass, 'min-h-24 resize-y', className)} {...props} />
}

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted">
      {children}
    </label>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-panel-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">
      {children}
    </kbd>
  )
}

/** Modaler Dialog auf Basis des nativen <dialog> (Escape, Fokusfalle inklusive). */
export function Modal({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={cn(
        'paper m-auto w-full max-w-lg rounded-lg border border-border bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/60',
        className,
      )}
    >
      {title && (
        <div className="wood wood-h flex items-center justify-between rounded-t-[7px] border-b-2 border-border px-4 py-2.5">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Schließen">
            <X className="size-4" />
          </Button>
        </div>
      )}
      {open && children}
    </dialog>
  )
}

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export function SaveIndicator({ state }: { state: SaveState }) {
  if (state === 'idle') return null
  const map = {
    pending: { icon: <Loader2 className="size-3.5" />, text: 'Änderungen…', cls: 'text-muted' },
    saving: { icon: <Loader2 className="size-3.5 animate-spin" />, text: 'Speichert…', cls: 'text-muted' },
    saved: { icon: <Check className="size-3.5" />, text: 'Gespeichert', cls: 'text-success' },
    error: { icon: <TriangleAlert className="size-3.5" />, text: 'Nicht gespeichert', cls: 'text-danger' },
  }[state]
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs', map.cls)} aria-live="polite">
      {map.icon}
      {map.text}
    </span>
  )
}
