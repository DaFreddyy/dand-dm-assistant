/**
 * Koordinaten auf Karten: gespeichert wird normiert (0..1, Ursprung oben links),
 * Leaflet (CRS.Simple) rechnet in [lat, lng] mit Ursprung unten links und Bildpixeln.
 */

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

export function toLatLng(x: number, y: number, w: number, h: number): [number, number] {
  return [(1 - y) * h, x * w]
}

export function fromLatLng(lat: number, lng: number, w: number, h: number): { x: number; y: number } {
  return { x: clamp01(lng / w), y: clamp01(1 - lat / h) }
}

export interface Rect {
  x1: number
  y1: number
  x2: number
  y2: number
}

export function normalizeRect(r: Rect): Rect {
  return {
    x1: clamp01(Math.min(r.x1, r.x2)),
    y1: clamp01(Math.min(r.y1, r.y2)),
    x2: clamp01(Math.max(r.x1, r.x2)),
    y2: clamp01(Math.max(r.y1, r.y2)),
  }
}

/** Overlay als Bild: halbtransparenter Nebel mit ausgesparten Bereichen (für die DM-Ansicht). */
export function fogOverlay(reveals: Rect[], w: number, h: number, alpha = 0.6): string {
  const scale = 1024 / Math.max(w, h)
  const cw = Math.max(1, Math.round(w * scale))
  const ch = Math.max(1, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  ctx.fillStyle = `rgba(0,0,0,${alpha})`
  ctx.fillRect(0, 0, cw, ch)
  for (const r of reveals) ctx.clearRect(r.x1 * cw, r.y1 * ch, (r.x2 - r.x1) * cw, (r.y2 - r.y1) * ch)
  return canvas.toDataURL('image/png')
}

/** Raster-Overlay für Battlemaps (Linien im Abstand grid Pixel des Originalbilds). */
export function gridOverlay(w: number, h: number, grid: number, offX = 0, offY = 0): string {
  const scale = Math.min(1, 4096 / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx || grid < 4) return ''
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = offX % grid; x <= w; x += grid) {
    ctx.moveTo(x * scale, 0)
    ctx.lineTo(x * scale, canvas.height)
  }
  for (let y = offY % grid; y <= h; y += grid) {
    ctx.moveTo(0, y * scale)
    ctx.lineTo(canvas.width, y * scale)
  }
  ctx.stroke()
  return canvas.toDataURL('image/png')
}
