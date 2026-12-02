// Prüft die Kontraste der Theme-Tokens aus src/index.css gegen WCAG AA.
// Aufruf: node scripts/check-contrast.mjs  (Exit-Code 1 bei Verstößen)
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

function block(selector) {
  const start = css.indexOf(`${selector} {`)
  if (start < 0) throw new Error(`Block ${selector} fehlt`)
  const body = css.slice(start, css.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]))
}

function ruleCats(prefix) {
  const re = new RegExp(`^${prefix.replace('.', '\\.')}\\.rule-cat-([\\w]+) \\{ color: (#[0-9a-f]{6}); \\}`, 'gim')
  return [...css.matchAll(re)].map((m) => [m[1], m[2]])
}

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const f = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

const themes = { 'Pergament (hell)': [block(':root'), ruleCats('')], 'Taverne (dunkel)': [block('.dark'), ruleCats('.dark ')] }
let failed = 0
for (const [name, [t, cats]] of Object.entries(themes)) {
  const checks = []
  for (const bg of ['paper-bg', 'paper-panel', 'paper-panel-2']) {
    checks.push(['paper-fg', bg, 4.5], ['paper-muted', bg, 4.5], ['paper-accent', bg, 4.5])
    checks.push(['paper-danger', bg, 4.5], ['paper-success', bg, 4.5])
  }
  checks.push(['paper-accent-fg', 'paper-accent', 4.5])
  for (const bg of ['wood', 'wood-2']) checks.push(['wood-fg', bg, 4.5], ['wood-muted', bg, 4.5], ['wood-accent', bg, 4.5])
  checks.push(['wood-accent-fg', 'wood-accent', 4.5])
  // Rahmen und Bedienelemente: Nicht-Text-Kontrast 3:1 für den Fokus-Ring
  checks.push(['paper-accent', 'paper-bg', 3], ['wood-accent', 'wood', 3])

  console.log(`\n${name}`)
  for (const [fg, bg, min] of checks) {
    const r = ratio(t[fg], t[bg])
    const ok = r >= min
    if (!ok) failed++
    console.log(`${ok ? '  ok ' : '  !! '} ${fg} auf ${bg}: ${r.toFixed(2)} (min ${min})`)
  }
  for (const [cat, color] of cats) {
    for (const bg of ['paper-panel', 'paper-panel-2']) {
      const r = ratio(color, t[bg])
      const ok = r >= 4.5
      if (!ok) failed++
      if (!ok || bg === 'paper-panel-2') console.log(`${ok ? '  ok ' : '  !! '} rule-cat-${cat} auf ${bg}: ${r.toFixed(2)}`)
    }
  }
}
if (failed) {
  console.error(`\n${failed} Kontrast(e) unter WCAG AA`)
  process.exit(1)
}
console.log('\nAlle Kontraste erfüllen WCAG AA.')
