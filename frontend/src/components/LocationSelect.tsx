import { useMemo } from 'react'
import { useLocations } from '@/api/world'
import { treeOrder } from '@/lib/tree'
import { useApp } from '@/stores/app'

export function LocationSelect({
  value,
  onChange,
  id,
  ariaLabel,
  exclude,
  emptyLabel = '– kein Ort –',
  className = 'h-9 w-full rounded-md border border-border bg-panel px-2 text-sm',
}: {
  value: number | null | undefined
  onChange: (id: number | null) => void
  id?: string
  ariaLabel?: string
  exclude?: number
  emptyLabel?: string
  className?: string
}) {
  const cid = useApp((s) => s.campaignId)
  const { data: locations = [] } = useLocations(cid)
  const options = useMemo(() => treeOrder(locations), [locations])
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      className={className}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">{emptyLabel}</option>
      {options
        .filter((o) => o.loc.id !== exclude)
        .map(({ loc, depth }) => (
          <option key={loc.id} value={loc.id}>
            {'  '.repeat(depth)}
            {depth > 0 ? '└ ' : ''}
            {loc.name}
          </option>
        ))}
    </select>
  )
}
