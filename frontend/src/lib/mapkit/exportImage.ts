/**
 * Karte als Bild (PNG) – komplett im Browser, offline.
 *
 * Gebaute Karten werden wie auf dem Bildschirm als SVG gezeichnet (`LayoutLayer`), die Texturen
 * als data-URL eingebettet (ein SVG als Bild lädt keine fremden Dateien) und über ein Canvas zu
 * PNG. Die Spieler-Version lässt weg, was die Spieleransicht auch weglässt (wie
 * `map_layout.player_layout` im Backend, aber ohne Nebel): versteckte Gegenstände,
 * DM-Beschriftungen und Notizen an Gegenständen; Geheimtüren werden Wand, verschlossene Türen Tür.
 */
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { assetUrl } from './assets'
import type { Layout } from '@/api/mapkit'
import { LayoutLayer } from '@/components/mapkit/LayoutLayer'
import { TERRAIN_BY_ID } from './catalog'

export const SCREEN_CELL = 70
/** 1 Zoll (2,54 cm) je Feld bei 150 dpi – passt zu Miniaturen */
export const PRINT_CELL = 150
/** Sichere Canvas-Grenzen (Chrome/Edge: Kante 32767, Fläche ~268 Mio. Pixel; Reserve) */
const MAX_EDGE = 16384
const MAX_AREA = 120_000_000

const PLAYER_WALL: Record<string, string> = { secret_door: 'wall', door_locked: 'door' }

export function playerLayout(layout: Layout): Layout {
  const d = layout.data
  return {
    ...layout,
    data: {
      ...d,
      walls: (d.walls ?? []).map((w) => ({ ...w, kind: (PLAYER_WALL[w.kind ?? 'wall'] ?? w.kind) as typeof w.kind })),
      objects: (d.objects ?? []).filter((o) => !o.hidden).map((o) => ({ ...o, label: null })),
      labels: (d.labels ?? []).filter((l) => !l.dm_only),
    },
  }
}

/** Pixel je Feld nach Größe, ggf. verkleinert, damit das Canvas nicht zu groß wird */
export function fitCell(cols: number, rows: number, wanted: number): { cell: number; scaled: boolean } {
  let cell = wanted
  const limit = Math.min(MAX_EDGE / cols, MAX_EDGE / rows, Math.sqrt(MAX_AREA / (cols * rows)))
  if (cell > limit) cell = Math.floor(limit)
  return { cell: Math.max(4, cell), scaled: cell < wanted }
}

function gridLines(cols: number, rows: number, cell: number, offsetX = 0, offsetY = 0, width = cols * cell, height = rows * cell): string {
  const lines: string[] = []
  for (let x = offsetX % cell; x <= width + 0.5; x += cell) lines.push(`M${x} 0V${height}`)
  for (let y = offsetY % cell; y <= height + 0.5; y += cell) lines.push(`M0 ${y}H${width}`)
  const w = Math.max(1, cell / 50)
  return `<path d="${lines.join('')}" stroke="rgba(0,0,0,0.45)" stroke-width="${w * 1.8}" fill="none"/><path d="${lines.join('')}" stroke="rgba(255,255,255,0.35)" stroke-width="${w}" fill="none"/>`
}

async function toDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;')

/** SVG-Text einer gebauten Karte (Texturen eingebettet) */
export async function layoutSvg(layout: Layout, opts: { dm: boolean; grid: boolean; cell: number }): Promise<string> {
  const shown = opts.dm ? layout : playerLayout(layout)
  const width = layout.cols * opts.cell
  const height = layout.rows * opts.cell
  let inner = renderToStaticMarkup(createElement(LayoutLayer, { layout: shown, cell: opts.cell, dm: opts.dm }))
  for (const id of shown.data.palette ?? []) {
    const url = TERRAIN_BY_ID.get(id)?.texture
    if (!url) continue
    const data = await toDataUrl(url)
    inner = inner.split(`href="${escapeAttr(url)}"`).join(`href="${data}"`)
  }
  // eigene Grafiken einbetten (ein SVG-Bild lädt keine externen Dateien)
  for (const type of new Set((shown.data.objects ?? []).map((o) => o.type))) {
    const url = assetUrl(type)
    if (!url) continue
    const data = await toDataUrl(url).catch(() => null)
    if (data) inner = inner.split(`href="${escapeAttr(url)}"`).join(`href="${data}"`)
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="#111"/>${inner}${opts.grid ? gridLines(layout.cols, layout.rows, opts.cell) : ''}</svg>`
  )
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Bild konnte nicht gezeichnet werden'))
    img.src = src
  })
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild zu groß für den Browser'))), 'image/png'))
}

export async function layoutToPng(layout: Layout, opts: { dm: boolean; grid: boolean; cell: number }): Promise<Blob> {
  const svg = await layoutSvg(layout, opts)
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)
  const canvas = document.createElement('canvas')
  canvas.width = layout.cols * opts.cell
  canvas.height = layout.rows * opts.cell
  canvas.getContext('2d')!.drawImage(img, 0, 0)
  return canvasToPng(canvas)
}

/** Bildkarte (hochgeladenes Bild) mit eingezeichnetem Raster */
export async function imageWithGrid(src: string, grid: { size: number; offsetX: number; offsetY: number }): Promise<Blob> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0)
  const lines = await loadImage(
    `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}">${gridLines(0, 0, grid.size, grid.offsetX, grid.offsetY, canvas.width, canvas.height)}</svg>`,
    )}`,
  )
  ctx.drawImage(lines, 0, 0)
  return canvasToPng(canvas)
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  // im Dokument klicken: sonst verlieren mehrere Downloads hintereinander ihren Namen
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Dateiname ohne Zeichen, die Windows nicht mag */
export function fileName(name: string, suffix: string): string {
  const clean = name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Karte'
  return `${clean} ${suffix}.png`
}
