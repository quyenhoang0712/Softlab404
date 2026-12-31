import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const bundle = await build({
  stdin: {
    contents: `
      export { LESSONS, createSession } from './src/typing/index'
      export { toStrokes } from './src/typing/strokes'
    `,
    resolveDir: process.cwd(),
    sourcefile: 'typing-lessons-entry.ts',
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'es2022',
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
})
const { LESSONS, createSession, toStrokes } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
)

const HOME_KEYS = new Set([
  'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL',
  'Space', 'Enter',
])
const TOP_KEYS = new Set([
  ...HOME_KEYS,
  'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP',
])
const BOTTOM_KEYS = new Set([
  ...HOME_KEYS,
  'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM',
])

const REACHABLE_CODES = new Set([
  ...TOP_KEYS,
  ...BOTTOM_KEYS,
  'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash',
  'Semicolon', 'Quote', 'Comma', 'Period', 'Slash',
  'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4',
  'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
])

test('the course covers every group, in English, with unique ids and lines that fit', () => {
  const seenIds = new Set()
  for (const group of ['home', 'top', 'bottom', 'words', 'sentences', 'essays']) {
    assert.ok(LESSONS.filter((l) => l.group === group).length >= 3, `expected >= 3 lessons for ${group}`)
  }

  for (const lesson of LESSONS) {
    assert.ok(!seenIds.has(lesson.id), `duplicate id ${lesson.id}`)
    seenIds.add(lesson.id)
    assert.ok(lesson.title.en.trim().length > 0, `${lesson.id} missing en title`)
    assert.ok(lesson.title.vi.trim().length > 0, `${lesson.id} missing vi title`)
    const [minLines, maxLines] = lesson.group === 'essays' ? [8, 12] : [3, 5]
    assert.ok(lesson.lines.length >= minLines && lesson.lines.length <= maxLines, `${lesson.id} line count`)
    for (const line of lesson.lines) {
      assert.ok(line.length > 0 && line.length <= 48, `${lesson.id} line too long: "${line}"`)
      assert.match(line, /^[ -~]+$/, `${lesson.id} line is not plain English`)
      assert.equal(line, line.trim(), `${lesson.id} line has outer whitespace`)
    }
  }
})

test('every lesson can be typed to its end on the keys of the board', () => {
  for (const lesson of LESSONS) {
    let now = 0
    const session = createSession(lesson, () => now)
    for (let { next } = session.state(); next; { next } = session.state()) {
      assert.ok(REACHABLE_CODES.has(next.code), `${lesson.id} unreachable code ${next.code}`)
      now += 100
      assert.equal(session.press(next.code, next.shift), 'right', lesson.id)
    }
    const end = session.state()
    assert.equal(end.finished, true)
    assert.equal(end.at, end.text.length)
    assert.equal(end.accuracy, 1)
    assert.ok(end.marks.every((m) => m === 'done'), `${lesson.id} marks not all done`)
  }
})

test('row drills stay on their rows', () => {
  const rows = { home: HOME_KEYS, top: TOP_KEYS, bottom: BOTTOM_KEYS }
  for (const lesson of LESSONS.filter(({ group }) => rows[group])) {
    for (const { code, shift } of toStrokes(lesson.lines.join('\n'))) {
      assert.ok(rows[lesson.group].has(code), `${lesson.id} used ${code}`)
      assert.equal(shift, false, `${lesson.id} should not need shift`)
    }
  }
})

test('the sentences have capitals, commas, full stops and question marks', () => {
  const joined = LESSONS.filter((l) => l.group === 'sentences').flatMap((l) => l.lines).join('\n')
  for (const sign of [/[A-Z]/, /,/, /\./, /\?/]) assert.match(joined, sign)
})

test('the essays are six clean passages with richer punctuation', () => {
  const essays = LESSONS.filter((l) => l.group === 'essays')
  assert.deepEqual(
    essays.map((l) => l.id),
    ['en-essays-1', 'en-essays-2', 'en-essays-3', 'en-essays-4', 'en-essays-5', 'en-essays-6'],
  )
  for (const essay of essays) {
    assert.ok(essay.title.en.length <= 34, `${essay.id} en title too long`)
    assert.ok(essay.title.vi.length <= 34, `${essay.id} vi title too long`)
    for (const line of essay.lines) {
      assert.doesNotMatch(line, / {2}/, `${essay.id} double space`)
      assert.doesNotMatch(line, /--/, `${essay.id} double hyphen`)
    }
  }
  const night = essays.at(-1).lines.join('\n')
  for (const sign of [/\d/, /'/, /;/, /:/, /"/, /\?/]) assert.match(night, sign)
})
