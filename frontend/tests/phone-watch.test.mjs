import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

// PIP spots a phone in the visitor's hand while they study: when it speaks up, and that it stays with what was asked.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/room3d/camera/phoneRules';
      export * from './src/pip/room/phoneLines';
      export { getPhoneGuard, switchPhoneGuard, PHONE_GUARD_WORDS } from './src/room3d/lab/phoneGuard';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', platform: 'node', external: ['react'],
})
const code = outputFiles[0].text.replace(/from "react"/g, `from "${import.meta.resolve('react')}"`)
const mod = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
const { createPhoneWatcher, PHONE_SCORE, AGAIN_AFTER_MS, PHONE_LINES, phoneLine } = mod

/** What is said of a row of looks, 1.5 s apart: 'x' a phone, '.' none. */
const watch = looks => {
  const judge = createPhoneWatcher()
  return [...looks].map((look, i) => judge(look === 'x' ? 0.8 : 0.1, i * 1500)).flatMap((event, i) => (event ? [`${i}:${event}`] : []))
}

test('one mistaken look is not a phone; three of the last four are', () => {
  assert.deepEqual(watch('....x.....x....'), [])
  assert.deepEqual(watch('..xx....xx..'), [])
  assert.deepEqual(watch('..xx.x'), ['5:picked'])
  assert.deepEqual(watch('xxx'), ['2:picked'])
  const judge = createPhoneWatcher()
  for (let i = 0; i < 9; i++) assert.equal(judge(PHONE_SCORE - 0.01, i), null)
})

test('a phone lost from sight for a moment is not put down, and is not told off twice', () => {
  assert.deepEqual(watch('xxx...xx....x.x'), ['2:picked'])
  assert.deepEqual(watch('xxx.....'), ['2:picked', '7:down'])
  assert.deepEqual(watch('xxx.....xxx'), ['2:picked', '7:down', '10:picked'])
})

test('held on to, PIP says it once more after a minute, and then no more', () => {
  const said = watch('x'.repeat(200))
  assert.deepEqual(said, ['2:picked', `${2 + AGAIN_AFTER_MS / 1500}:still`])
})

test('the lines are bilingual, short and not the same twice running', () => {
  for (const [moment, lines] of Object.entries(PHONE_LINES)) {
    assert.ok(lines.length >= 3, moment)
    for (const { vi, en } of lines) for (const text of [vi, en]) assert.ok(text.length > 0 && text.length <= 80, text)
    for (const lang of ['vi', 'en']) {
      let before = ''
      for (let i = 0; i < 20; i++) {
        const line = phoneLine(moment, lang)
        assert.notEqual(line, before)
        before = line
      }
    }
  }
})

test('the camera is off until asked for, and no picture is sent or kept', () => {
  assert.deepEqual(mod.getPhoneGuard(), { on: false, status: 'off' })
  mod.switchPhoneGuard(true)
  assert.deepEqual(mod.getPhoneGuard(), { on: true, status: 'waiting' })
  mod.switchPhoneGuard(false)
  assert.equal(mod.getPhoneGuard().status, 'off')
  for (const file of ['camera/phone.worker.ts', 'camera/phoneWatch.ts', 'lab/phoneGuard.ts']) {
    const code = readFileSync(new URL(`../src/room3d/${file}`, import.meta.url), 'utf8')
    assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|sendBeacon|localStorage|indexedDB|toDataURL|toBlob|MediaRecorder/, file)
  }
})
