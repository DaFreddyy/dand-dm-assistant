/**
 * Kartenvorlagen als JSON für die Backend-Gegenprobe (`backend/tests/fixtures/map_templates.json`).
 * Neu schreiben: `pnpm templates:export`. Ohne TPL_EXPORT prüft der Test, dass die Datei aktuell ist.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { MAP_TEMPLATES } from '../src/lib/mapkit/templates'

const file = resolve(__dirname, '../../backend/tests/fixtures/map_templates.json')

it('Fixture der Kartenvorlagen ist aktuell', () => {
  const data = Object.fromEntries(
    MAP_TEMPLATES.flatMap((t) => [[t.key, t.build().layout], ...(t.floors ?? []).map((f) => [`${t.key}@${f.level}`, f.build().layout])]),
  )
  const json = JSON.stringify(data) + '\n'
  if (process.env.TPL_EXPORT) writeFileSync(file, json)
  expect(existsSync(file), 'pnpm templates:export ausführen').toBe(true)
  expect(readFileSync(file, 'utf8') === json, 'Vorlagen geändert: pnpm templates:export ausführen').toBe(true)
})
