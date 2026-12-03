/** Untergrund zu möglichst wenigen Rechtecken zusammenfassen (schnelleres Zeichnen großer Karten). */
export type TerrainRect = { t: number; x: number; y: number; w: number; h: number }

export function meshTerrain(terrain: readonly number[], cols: number, rows: number): TerrainRect[] {
  if (terrain.length !== cols * rows) return []
  // 1. Zeilenweise Läufe gleicher Werte
  // 2. Läufe mit gleicher Spanne und gleichem Wert in der Folgezeile nach unten verlängern
  const open = new Map<string, TerrainRect>() // Schlüssel: x:w:t
  const done: TerrainRect[] = []
  for (let y = 0; y < rows; y++) {
    const runs: TerrainRect[] = []
    let x = 0
    while (x < cols) {
      const t = terrain[y * cols + x]
      let end = x + 1
      while (end < cols && terrain[y * cols + end] === t) end++
      if (t >= 0) runs.push({ t, x, y, w: end - x, h: 1 })
      x = end
    }
    const next = new Map<string, TerrainRect>()
    for (const run of runs) {
      const key = `${run.x}:${run.w}:${run.t}`
      const prev = open.get(key)
      if (prev) {
        prev.h++
        next.set(key, prev)
        open.delete(key)
      } else next.set(key, run)
    }
    for (const r of open.values()) done.push(r)
    open.clear()
    for (const [k, r] of next) open.set(k, r)
  }
  for (const r of open.values()) done.push(r)
  return done
}
