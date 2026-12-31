import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `export { createSession } from './src/typing/index'`,
    resolveDir: process.cwd(),
    sourcefile: 'typing-session-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
})
const { createSession } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

const makeLesson = (lines) => ({
  id: 'test-lesson',
  group: 'words',
  title: { en: 'Test', vi: 'Thử' },
  lines,
})

test('marks and cursor go along with the keys', () => {
  const session = createSession(makeLesson(['Hi']), () => 0)
  const snap = () => {
    const { at, next, marks, finished } = session.state()
    return { at, next, marks: [...marks], finished }
  }
  assert.deepEqual(snap(), { at: 0, next: { code: 'KeyH', shift: true }, marks: ['todo', 'todo'], finished: false })
  assert.equal(session.press('KeyH', true), 'right')
  assert.deepEqual(snap(), { at: 1, next: { code: 'KeyI', shift: false }, marks: ['done', 'todo'], finished: false })
  assert.equal(session.press('KeyI', false), 'right')
  assert.deepEqual(snap(), { at: 2, next: null, marks: ['done', 'done'], finished: true })
})

test('wrong keys do not advance, record expected code in missed, and mark char as missed once done', () => {
  const session = createSession(makeLesson(['Abc']), () => 0)

  // Missing shift on capital A counts as wrong and tracks expected KeyA.
  assert.equal(session.press('KeyA', false), 'wrong')
  assert.equal(session.state().at, 0)
  assert.equal(session.state().wrong, 'KeyA')
  assert.deepEqual(session.state().marks, ['todo', 'todo', 'todo'])
  assert.equal(session.state().accuracy, 0)
  assert.deepEqual(session.state().missed, [{ code: 'KeyA', count: 1 }])

  assert.equal(session.press('KeyA', true), 'right')
  assert.equal(session.state().at, 1)
  assert.equal(session.state().wrong, null)
  assert.deepEqual(session.state().marks, ['missed', 'todo', 'todo'])
  assert.equal(session.state().accuracy, 0.5)

  // Miss KeyB twice so it overtakes KeyA in `missed`.
  assert.equal(session.press('KeyX', false), 'wrong')
  assert.equal(session.press('KeyY', false), 'wrong')
  assert.deepEqual(session.state().missed, [
    { code: 'KeyB', count: 2 },
    { code: 'KeyA', count: 1 },
  ])
  assert.equal(session.state().wrong, 'KeyY')

  assert.equal(session.press('KeyB', false), 'right')
  assert.equal(session.press('KeyC', false), 'right')
  assert.equal(session.state().finished, true)
  assert.deepEqual(session.state().marks, ['missed', 'missed', 'done'])
  assert.equal(session.state().accuracy, 3 / 6)
})

test('ignored keys do not count or disturb state, including after finish', () => {
  const session = createSession(makeLesson(['a']), () => 0)
  const before = session.state()

  for (const code of [
    'ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltLeft', 'MetaLeft',
    'Tab', 'Escape', 'Backspace', 'Delete', 'CapsLock', 'ArrowLeft', 'F5',
  ]) {
    assert.equal(session.press(code, false), 'ignored', code)
  }

  assert.equal(session.state(), before)
  assert.equal(session.state().accuracy, 1)
  assert.equal(session.state().wrong, null)

  assert.equal(session.press('KeyA', false), 'right')
  const finishedState = session.state()
  assert.equal(finishedState.finished, true)
  assert.equal(session.press('KeyA', false), 'ignored')
  assert.equal(session.press('KeyZ', false), 'ignored')
  assert.equal(session.state(), finishedState)
})

test('wpm uses a fake clock from first right key to last and stays 0 under one second', () => {
  let now = 5000
  const session = createSession(makeLesson(['abcde', 'fghij']), () => now)

  // Wrong key before first right key must not start the clock.
  assert.equal(session.press('KeyZ', false), 'wrong')
  now += 5000
  assert.equal(session.state().wpm, 0)

  // First right key at t = 10000.
  assert.equal(session.press('KeyA', false), 'right')
  now += 999
  assert.equal(session.state().wpm, 0)

  // At t = 11000 (1s elapsed, 1 right key): (1 / 5) / (1 / 60) = 12 wpm.
  now = 11000
  assert.equal(session.state().wpm, 12)

  // Type remaining keys including Enter so total right keys = 11, finishing at t = 21000 (11s).
  // Wait: pick a clean finish time t = 22000 (12s = 0.2 min): (11 / 5) / 0.2 = 11 wpm.
  const rest = [
    'KeyB', 'KeyC', 'KeyD', 'KeyE', 'Enter',
    'KeyF', 'KeyG', 'KeyH', 'KeyI',
  ]
  for (const code of rest) {
    now += 500
    assert.equal(session.press(code, false), 'right')
  }
  now = 22000
  assert.equal(session.press('KeyJ', false), 'right')
  const doneState = session.state()
  assert.equal(doneState.finished, true)
  assert.equal(doneState.wpm, 11)

  // Clock advances further after finishing: wpm stays frozen and state object is reused.
  now = 99999
  assert.equal(session.state(), doneState)
  assert.equal(session.state().wpm, 11)
})

test('state() returns the same reference while nothing changes', () => {
  let now = 100
  const session = createSession(makeLesson(['aw']), () => now)
  const s1 = session.state()
  assert.equal(session.state(), s1)

  assert.equal(session.press('KeyA', false), 'right')
  const s2 = session.state()
  assert.notEqual(s2, s1)
  assert.equal(session.state(), s2)

  assert.equal(s2.next?.code, 'KeyW')
  assert.equal(session.press('KeyW', false), 'right')
  assert.equal(session.state().finished, true)
})
