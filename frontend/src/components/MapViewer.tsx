import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useMemo, useState } from 'react'
import { ImageOverlay, MapContainer, Marker, Rectangle, SVGOverlay, useMap, useMapEvents } from 'react-leaflet'
import { mediaUrl } from '@/api/client'
import { useMapLayout } from '@/api/mapkit'
import type { GameMap, MapPin } from '@/api/world'
import { LayoutLayer } from '@/components/mapkit/LayoutLayer'
import { fogOverlay, fromLatLng, gridOverlay, normalizeRect, type Rect, toLatLng } from '@/lib/mapcoords'

export type MapTool = 'move' | 'pin' | 'reveal'

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function pinIcon(pin: MapPin, selected: boolean) {
  const color = pin.color || '#d0453b'
  const border = pin.dm_only ? '2px dashed #fff' : '2px solid #fff'
  const ring = selected ? 'box-shadow:0 0 0 3px rgba(255,255,255,.8);' : ''
  const label = pin.label
    ? `<div style="position:absolute;top:14px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:12px;font-weight:600;color:#fff;text-shadow:0 1px 3px #000,0 0 2px #000">${escapeHtml(pin.label)}</div>`
    : ''
  return L.divIcon({
    className: 'map-pin',
    iconSize: [0, 0],
    html: `<div style="position:relative"><div style="position:absolute;left:-8px;top:-8px;width:16px;height:16px;border-radius:50%;background:${color};border:${border};${ring}"></div>${label}</div>`,
  })
}

function FitOnLoad({ bounds }: { bounds: L.LatLngBoundsExpression }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(bounds)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}

/** Klicks/Ziehen je nach Werkzeug: Pin setzen oder Bereich aufdecken. */
function ToolHandler({
  tool,
  w,
  h,
  onPin,
  onReveal,
  onDraft,
  onBackgroundClick,
}: {
  tool: MapTool
  w: number
  h: number
  onPin: (x: number, y: number) => void
  onReveal: (r: Rect) => void
  onDraft: (r: Rect | null) => void
  onBackgroundClick: () => void
}) {
  const map = useMap()
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (tool === 'reveal') map.dragging.disable()
    else map.dragging.enable()
    map.getContainer().style.cursor = tool === 'move' ? '' : 'crosshair'
  }, [tool, map])

  useMapEvents({
    click: (e) => {
      if (tool === 'pin') {
        const { x, y } = fromLatLng(e.latlng.lat, e.latlng.lng, w, h)
        onPin(x, y)
      } else if (tool === 'move') onBackgroundClick()
    },
    mousedown: (e) => {
      if (tool !== 'reveal') return
      setStart(fromLatLng(e.latlng.lat, e.latlng.lng, w, h))
    },
    mousemove: (e) => {
      if (tool !== 'reveal' || !start) return
      const p = fromLatLng(e.latlng.lat, e.latlng.lng, w, h)
      onDraft(normalizeRect({ x1: start.x, y1: start.y, x2: p.x, y2: p.y }))
    },
    mouseup: (e) => {
      if (tool !== 'reveal' || !start) return
      const p = fromLatLng(e.latlng.lat, e.latlng.lng, w, h)
      const rect = normalizeRect({ x1: start.x, y1: start.y, x2: p.x, y2: p.y })
      setStart(null)
      onDraft(null)
      if (rect.x2 - rect.x1 > 0.003 && rect.y2 - rect.y1 > 0.003) onReveal(rect)
    },
  })
  return null
}

export function MapViewer({
  map,
  tool,
  selectedPinId,
  showFog,
  onSelectPin,
  onAddPin,
  onMovePin,
  onReveal,
}: {
  map: GameMap
  tool: MapTool
  selectedPinId: number | null
  showFog: boolean
  onSelectPin: (id: number | null) => void
  onAddPin: (x: number, y: number) => void
  onMovePin: (pin: MapPin, x: number, y: number) => void
  onReveal: (r: Rect) => void
}) {
  const w = map.width ?? 1000
  const h = map.height ?? 1000
  const { data: layout } = useMapLayout(map.id, !!map.has_layout)
  const bounds: L.LatLngBoundsExpression = [
    [0, 0],
    [h, w],
  ]
  const [draft, setDraft] = useState<Rect | null>(null)

  const revealsKey = JSON.stringify(map.reveals ?? [])
  const fogUrl = useMemo(
    () => (showFog && map.fog_enabled ? fogOverlay(JSON.parse(revealsKey) as Rect[], w, h) : ''),
    [showFog, map.fog_enabled, revealsKey, w, h],
  )
  const gridUrl = useMemo(
    () =>
      map.show_grid && map.grid_size_px && (!map.has_layout || map.media_id) ? gridOverlay(w, h, map.grid_size_px, map.grid_offset_x ?? 0, map.grid_offset_y ?? 0) : '',
    [map.show_grid, map.grid_size_px, map.grid_offset_x, map.grid_offset_y, map.has_layout, map.media_id, w, h],
  )

  return (
    <MapContainer
      crs={L.CRS.Simple}
      bounds={bounds}
      minZoom={-6}
      maxZoom={4}
      zoomSnap={0.25}
      zoomDelta={0.5}
      wheelPxPerZoomLevel={120}
      attributionControl={false}
      style={{ height: '100%', width: '100%' }}
    >
      <FitOnLoad bounds={bounds} />
      {map.media_id ? (
        <>
          <ImageOverlay url={mediaUrl(map.media_id, 'original')} bounds={bounds} />
          {layout && (
            <SVGOverlay bounds={bounds} attributes={{ viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none' }}>
              <LayoutLayer layout={layout} cell={map.grid_size_px ?? 70} offsetX={map.grid_offset_x ?? 0} offsetY={map.grid_offset_y ?? 0} dm />
            </SVGOverlay>
          )}
        </>
      ) : (
        layout && (
          <SVGOverlay bounds={bounds} attributes={{ viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none' }}>
            <rect width={w} height={h} fill="rgb(20,18,16)" />
            <LayoutLayer layout={layout} cell={map.grid_size_px ?? 70} dm />
            {map.show_grid && (
              <>
                <defs>
                  <pattern id={`built-grid-${map.id}`} width={map.grid_size_px ?? 70} height={map.grid_size_px ?? 70} patternUnits="userSpaceOnUse">
                    <path d={`M ${map.grid_size_px ?? 70} 0 L 0 0 0 ${map.grid_size_px ?? 70}`} fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth={1.5} />
                  </pattern>
                </defs>
                <rect width={w} height={h} fill={`url(#built-grid-${map.id})`} />
              </>
            )}
          </SVGOverlay>
        )
      )}
      {gridUrl && <ImageOverlay url={gridUrl} bounds={bounds} />}
      {fogUrl && <ImageOverlay url={fogUrl} bounds={bounds} />}
      {draft && (
        <Rectangle
          bounds={[toLatLng(draft.x1, draft.y2, w, h), toLatLng(draft.x2, draft.y1, w, h)]}
          pathOptions={{ color: '#4ade80', weight: 2, dashArray: '6 4', fillOpacity: 0.1 }}
        />
      )}
      {(map.pins ?? []).map((pin) => (
        <Marker
          key={pin.id}
          position={toLatLng(pin.x, pin.y, w, h)}
          icon={pinIcon(pin, pin.id === selectedPinId)}
          draggable={tool === 'move'}
          eventHandlers={{
            click: (e) => {
              L.DomEvent.stopPropagation(e)
              onSelectPin(pin.id ?? null)
            },
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng()
              const { x, y } = fromLatLng(ll.lat, ll.lng, w, h)
              onMovePin(pin, x, y)
            },
          }}
        />
      ))}
      <ToolHandler
        tool={tool}
        w={w}
        h={h}
        onPin={onAddPin}
        onReveal={onReveal}
        onDraft={setDraft}
        onBackgroundClick={() => onSelectPin(null)}
      />
    </MapContainer>
  )
}
