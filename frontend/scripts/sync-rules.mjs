#!/usr/bin/env node
/**
 * Übernimmt die Regeldaten aus dem Regel-Repo (dand-rule-assistant) nach src/rules/srd/.
 *
 *   pnpm sync:rules ../../dand-rule-assistant
 *
 * Das Regel-Repo bleibt die Quelle: Import aus dem SRD, Bereinigung, Kuration, Tests.
 * Hier liegt nur eine Kopie, damit der DM-Assistent komplett offline läuft.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const source = resolve(process.argv[2] ?? '../../dand-rule-assistant')
const target = resolve(import.meta.dirname, '../src/rules/srd')
if (!existsSync(join(source, 'data/srd/de'))) {
  console.error(`Kein Regel-Repo unter ${source} (erwartet data/srd/de). Pfad als Argument angeben.`)
  process.exit(1)
}

rmSync(target, { recursive: true, force: true })
for (const lang of ['de', 'en']) {
  mkdirSync(join(target, lang), { recursive: true })
  for (const file of readdirSync(join(source, 'data/srd', lang))) {
    if (file.endsWith('.json')) cpSync(join(source, 'data/srd', lang, file), join(target, lang, file))
  }
  cpSync(join(source, `data/synonyme.${lang}.json`), join(target, `synonyms.${lang}.json`))
}
cpSync(join(source, 'data/srd/QUELLEN.md'), join(target, 'QUELLEN.md'))
cpSync(join(source, 'schema/rule.schema.json'), join(target, 'rule.schema.json'))
// Suchfälle des Regel-Repos laufen hier als Tests mit (src/rules/rules.test.ts)
cpSync(join(source, 'tests/search-cases.json'), resolve(target, '../search-cases.json'))

let commit = 'unbekannt'
try {
  commit = execSync('git rev-parse HEAD', { cwd: source }).toString().trim()
} catch {
  /* kein Git – egal */
}
writeFileSync(
  join(target, 'origin.json'),
  JSON.stringify({ repo: 'DaFreddyy/dand-rule-assistant', commit, synced: new Date().toISOString().slice(0, 10) }, null, 2) + '\n',
)
console.log(`Regeldaten übernommen aus ${source} (${commit.slice(0, 12)}) → ${target}`)
