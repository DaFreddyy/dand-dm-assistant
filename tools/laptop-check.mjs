// Laptop-Prüfung (Nutzbarkeit): jede Seite bei 1366 × 768 öffnen und melden, wenn Inhalt seitlich
// übersteht oder rechts abgeschnitten ist, und ob die Seitenleiste ohne Scrollen passt.
//
// Aufruf (App muss laufen, z. B. mit Beispieldaten – siehe docs/HANDOVER.md):
//   node tools/laptop-check.mjs http://127.0.0.1:8765 [campaignId]
// Braucht das npm-Paket „playwright“ mit Chromium (nur zum Prüfen, nicht in der App).
const base = process.argv[2] ?? 'http://127.0.0.1:8765'
const campaignId = Number(process.argv[3] ?? 1)
let chromium
try {
  ;({ chromium } = await import('playwright'))
} catch {
  // global installiert (NODE_PATH) – das findet nur require
  try {
    const { createRequire } = await import('node:module')
    ;({ chromium } = createRequire(import.meta.url)('playwright'))
  } catch {
    chromium = null
  }
}
if (!chromium) {
  console.error('playwright fehlt: npm i -g playwright && npx playwright install chromium')
  process.exit(2)
}

const api = async (path) => (await fetch(base + path)).json()
const first = async (path) => (await api(path).catch(() => []))[0]?.id
const cid = campaignId
const ids = {
  npc: await first(`/api/campaigns/${cid}/npcs`),
  pc: await first(`/api/campaigns/${cid}/pcs`),
  loc: await first(`/api/campaigns/${cid}/locations`),
  adv: await first(`/api/campaigns/${cid}/adventures`),
  scene: await first(`/api/campaigns/${cid}/scenes`),
  session: await first(`/api/campaigns/${cid}/sessions`),
  faction: await first(`/api/campaigns/${cid}/factions`),
  quest: await first(`/api/campaigns/${cid}/quests`),
  handout: await first(`/api/campaigns/${cid}/handouts`),
  table: await first(`/api/campaigns/${cid}/random-tables`),
  map: await first(`/api/campaigns/${cid}/maps`),
}
const routes = [
  '/', '/spieltisch', '/kampf', '/sitzungen', '/spieler', '/npcs', '/vorlagen', '/fraktionen', '/beziehungen',
  '/gedaechtnis', '/zeitleiste', '/orte', '/karten', '/abenteuer', '/regeln', '/quests', '/handouts', '/tabellen', '/tags',
  ids.npc && `/npcs/${ids.npc}`, ids.pc && `/spieler/${ids.pc}`, ids.loc && `/orte/${ids.loc}`, ids.adv && `/abenteuer/${ids.adv}`,
  ids.scene && `/szenen/${ids.scene}`, ids.session && `/sitzungen/${ids.session}`, ids.faction && `/fraktionen/${ids.faction}`,
  ids.quest && `/quests/${ids.quest}`, ids.handout && `/handouts/${ids.handout}`, ids.table && `/tabellen/${ids.table}`,
  ids.map && `/karten/${ids.map}`,
].filter(Boolean)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(base + '/')
await page.evaluate((c) => {
  localStorage.clear()
  localStorage.setItem('dm-assistant-ui', JSON.stringify({ state: { campaignId: c }, version: 0 }))
}, cid)

let problems = 0
for (const route of routes) {
  await page.goto(base + route)
  await page.waitForTimeout(900)
  const r = await page.evaluate(() => {
    const main = document.querySelector('main')
    const nav = document.querySelector('nav[aria-label=Navigation]')
    const out = { overflow: 0, cut: [], navScroll: nav ? nav.scrollHeight - nav.clientHeight : 0 }
    if (!main) return out
    out.overflow = main.scrollWidth - main.clientWidth
    const right = main.getBoundingClientRect().right
    for (const el of main.querySelectorAll('button, a, input, select, textarea, h1, h2, h3, label')) {
      const b = el.getBoundingClientRect()
      if (b.width > 0 && b.height > 0 && b.left < right && b.right > right + 2 && getComputedStyle(el).visibility !== 'hidden') {
        out.cut.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 40))
      }
    }
    out.cut = [...new Set(out.cut)].slice(0, 5)
    return out
  })
  const bad = r.overflow > 1 || r.cut.length || r.navScroll > 0
  if (bad) problems++
  console.log(`${bad ? '✗' : '✓'} ${route}${r.overflow > 1 ? ` · ${r.overflow}px seitlich` : ''}${r.cut.length ? ` · abgeschnitten: ${r.cut.join(' | ')}` : ''}${r.navScroll > 0 ? ` · Seitenleiste scrollt (${r.navScroll}px)` : ''}`)
}
if (errors.length) console.log('Fehler im Browser:', [...new Set(errors)].join(' / '))
await browser.close()
console.log(problems ? `${problems} Seite(n) mit Problemen` : 'Alles passt auf 1366 × 768')
process.exit(problems || errors.length ? 1 : 0)
