// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

describe('Themen „Taverne“ und „Pergament“', () => {
  it('erfüllen WCAG AA (scripts/check-contrast.mjs)', () => {
    const script = fileURLToPath(new URL('./check-contrast.mjs', import.meta.url))
    const out = execFileSync(process.execPath, [script], { encoding: 'utf8' })
    expect(out).toContain('Alle Kontraste erfüllen WCAG AA.')
  })
})
