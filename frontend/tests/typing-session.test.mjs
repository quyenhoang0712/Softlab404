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

const makeLesson = (lines, lang = 'vi') => ({
  id: 'test-lesson',
  lang,
  group: 'words',
  title: { en: 'Test', vi: 'Thử' },
  lines,
})

test('marks and cursor of "tiếng" advance step by step in Telex', () => {
  let t = 0
  const session = createSession(makeLesson(['tiếng'], 'vi'), 'telex', () => t)

  const snap = () => {
    const s = session.state()
    return { at: s.at, next: s.next?.code ?? null, marks: [...s.marks], finished: s.finished }
  }

  assert.deepEqual(snap(), {
    at: 0,
    next: 'KeyT',
    marks: ['todo', 'todo', 'todo', 'todo', 'todo'],
    finished: false,
  })

  assert.equal(session.press('KeyT', false), 'right')
  assert.deepEqual(snap(), {
    at: 1,
    next: 'KeyI',
    marks: ['done', 'todo', 'todo', 'todo', 'todo'],
    finished: false,
  })

  assert.equal(session.press('KeyI', false), 'right')
  assert.deepEqual(snap(), {
    at: 2,
    next: 'KeyE',
    marks: ['done', 'done', 'todo', 'todo', 'todo'],
    finished: false,
  })

  assert.equal(session.press('KeyE', false), 'right')
  assert.deepEqual(snap(), {
    at: 2,
    next: 'KeyE',
    marks: ['done', 'done', 'part', 'todo', 'todo'],
    finished: false,
  })

  assert.equal(session.press('KeyE', false), 'right')
  assert.deepEqual(snap(), {
    at: 3,
    next: 'KeyN',
    marks: ['done', 'done', 'part', 'todo', 'todo'],
    finished: false,
  })

  assert.equal(session.press('KeyN', false), 'right')
  assert.deepEqual(snap(), {
    at: 4,
    next: 'KeyG',
    marks: ['done', 'done', 'part', 'done', 'todo'],
    finished: false,
  })

  assert.equal(session.press('KeyG', false), 'right')
  assert.deepEqual(snap(), {
    at: 2,
    next: 'KeyS',
    marks: ['done', 'done', 'part', 'done', 'done'],
    finished: false,
  })

  t = 2000
  assert.equal(session.press('KeyS', false), 'right')
  assert.deepEqual(snap(), {
    at: 5,
    next: null,
    marks: ['done', 'done', 'done', 'done', 'done'],
    finished: true,
  })
})

test('marks of "đường" finish both ư and ơ cleanly on the shared horn key', () => {
  const session = createSession(makeLesson(['đường'], 'vi'), 'telex', () => 0)
  session.press('KeyD', false)
  assert.deepEqual(session.state().marks, ['part', 'todo', 'todo', 'todo', 'todo'])
  session.press('KeyD', false)
  assert.deepEqual(session.state().marks, ['done', 'todo', 'todo', 'todo', 'todo'])
  session.press('KeyU', false)
  assert.deepEqual(session.state().marks, ['done', 'part', 'todo', 'todo', 'todo'])
  session.press('KeyO', false)
  assert.deepEqual(session.state().marks, ['done', 'part', 'part', 'todo', 'todo'])
  // Pressing w finishes `ư` while `ờ` still waits for tone `f`.
  session.press('KeyW', false)
  assert.deepEqual(session.state().marks, ['done', 'done', 'part', 'todo', 'todo'])
  session.press('KeyN', false)
  session.press('KeyG', false)
  assert.equal(session.state().at, 2)
  assert.equal(session.state().next?.code, 'KeyF')
  session.press('KeyF', false)
  assert.deepEqual(session.state().marks, ['done', 'done', 'done', 'done', 'done'])
  assert.equal(session.state().finished, true)
})

test('wrong keys do not advance, record expected code in missed, and mark char as missed once done', () => {
  const session = createSession(makeLesson(['Abc'], 'en'), 'en', () => 0)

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
  const session = createSession(makeLesson(['a'], 'en'), 'en', () => 0)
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
  const session = createSession(makeLesson(['abcde', 'fghij'], 'en'), 'en', () => now)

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

test('state() returns the same reference while nothing changes, and English stays literal', () => {
  let now = 100
  const session = createSession(makeLesson(['aw'], 'en'), 'telex', () => now)
  const s1 = session.state()
  assert.equal(session.state(), s1)

  assert.equal(session.press('KeyA', false), 'right')
  const s2 = session.state()
  assert.notEqual(s2, s1)
  assert.equal(session.state(), s2)

  // English lesson under Telex still expects literal KeyW.
  assert.equal(s2.next?.code, 'KeyW')
  assert.equal(session.press('KeyW', false), 'right')
  assert.equal(session.state().finished, true)
})
