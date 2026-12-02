/**
 * Kräftebasiertes Layout (Fruchterman-Reingold) für den Beziehungsgraphen.
 * Deterministisch (Startpositionen auf einem Kreis), damit sich das Bild beim Neuladen nicht ändert.
 */

export interface Point {
  x: number
  y: number
}

export interface LayoutEdge {
  source: string
  target: string
  weight?: number
}

export function forceLayout(
  keys: string[],
  edges: LayoutEdge[],
  { width = 1000, height = 700, iterations }: { width?: number; height?: number; iterations?: number } = {},
): Map<string, Point> {
  const n = keys.length
  const pos = new Map<string, Point>()
  if (n === 0) return pos
  const cx = width / 2
  const cy = height / 2
  if (n === 1) {
    pos.set(keys[0], { x: cx, y: cy })
    return pos
  }
  const radius = Math.min(width, height) * 0.4
  keys.forEach((k, i) => {
    const a = (2 * Math.PI * i) / n
    pos.set(k, { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) })
  })

  const index = new Map(keys.map((k, i) => [k, i]))
  const links = edges
    .filter((e) => index.has(e.source) && index.has(e.target) && e.source !== e.target)
    .map((e) => [index.get(e.source)!, index.get(e.target)!, Math.min(e.weight ?? 1, 4)] as const)
  const xs = keys.map((k) => pos.get(k)!.x)
  const ys = keys.map((k) => pos.get(k)!.y)
  const k = Math.sqrt((width * height) / n) * 0.75
  const steps = iterations ?? (n > 150 ? 120 : 300)
  let temp = width / 8

  for (let step = 0; step < steps; step++) {
    const dx = new Float64Array(n)
    const dy = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        let ddx = xs[i] - xs[j]
        let ddy = ys[i] - ys[j]
        let dist = Math.hypot(ddx, ddy)
        if (dist < 0.01) {
          // exakt übereinander: deterministisch auseinanderschieben
          ddx = (i - j) * 0.1
          ddy = 0.1
          dist = Math.hypot(ddx, ddy)
        }
        const force = (k * k) / dist
        dx[i] += (ddx / dist) * force
        dy[i] += (ddy / dist) * force
        dx[j] -= (ddx / dist) * force
        dy[j] -= (ddy / dist) * force
      }
    }
    for (const [a, b, w] of links) {
      const ddx = xs[a] - xs[b]
      const ddy = ys[a] - ys[b]
      const dist = Math.max(Math.hypot(ddx, ddy), 0.01)
      const force = ((dist * dist) / k) * (0.6 + 0.2 * w)
      dx[a] -= (ddx / dist) * force
      dy[a] -= (ddy / dist) * force
      dx[b] += (ddx / dist) * force
      dy[b] += (ddy / dist) * force
    }
    for (let i = 0; i < n; i++) {
      // leichte Schwerkraft zur Mitte hält unverbundene Knoten im Bild
      dx[i] += (cx - xs[i]) * 0.02 * (k / 10)
      dy[i] += (cy - ys[i]) * 0.02 * (k / 10)
      const len = Math.max(Math.hypot(dx[i], dy[i]), 0.01)
      const move = Math.min(len, temp)
      xs[i] = Math.min(width - 40, Math.max(40, xs[i] + (dx[i] / len) * move))
      ys[i] = Math.min(height - 40, Math.max(40, ys[i] + (dy[i] / len) * move))
    }
    temp = Math.max(temp * 0.97, 1)
  }
  keys.forEach((key, i) => pos.set(key, { x: xs[i], y: ys[i] }))
  return pos
}

/** Nachbarn eines Knotens (für Hervorhebung und Fokus). */
export function neighbours(key: string, edges: LayoutEdge[]): Set<string> {
  const out = new Set<string>([key])
  for (const e of edges) {
    if (e.source === key) out.add(e.target)
    if (e.target === key) out.add(e.source)
  }
  return out
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('')
}
