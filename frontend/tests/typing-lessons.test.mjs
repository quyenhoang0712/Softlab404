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

test('course covers every language and group with unique ids and valid line lengths', () => {
  const langs = ['en', 'vi']
  const groups = ['home', 'top', 'bottom', 'words', 'sentences']
  const seenIds = new Set()

  for (const lang of langs) {
    for (const group of groups) {
      const matching = LESSONS.filter((l) => l.lang === lang && l.group === group)
      assert.ok(matching.length >= 3, `expected >= 3 lessons for ${lang}/${group}`)
    }
  }

  for (const lesson of LESSONS) {
    assert.ok(!seenIds.has(lesson.id), `duplicate id ${lesson.id}`)
    seenIds.add(lesson.id)
    assert.ok(lesson.title.en.trim().length > 0, `${lesson.id} missing en title`)
    assert.ok(lesson.title.vi.trim().length > 0, `${lesson.id} missing vi title`)
    assert.ok(lesson.lines.length >= 3 && lesson.lines.length <= 5, `${lesson.id} line count`)
    for (const line of lesson.lines) {
      assert.ok(line.length > 0 && line.length <= 48, `${lesson.id} line too long: "${line}"`)
      assert.equal(line, line.normalize('NFC'), `${lesson.id} line not NFC`)
      assert.equal(line, line.trim(), `${lesson.id} line has outer whitespace`)
    }
  }
})

test('every lesson can be typed to completion in every fitting method with reachable keys', () => {
  const methods = ['en', 'telex', 'vni']
  for (const lesson of LESSONS) {
    for (const method of methods) {
      let now = 0
      const session = createSession(lesson, method, () => now)
      let steps = 0
      while (!session.state().finished) {
        const next = session.state().next
        assert.ok(next, `${lesson.id} (${method}) missing next stroke`)
        assert.ok(REACHABLE_CODES.has(next.code), `${lesson.id} unreachable code ${next.code}`)
        now += 100
        const res = session.press(next.code, next.shift)
        assert.equal(res, 'right', `${lesson.id} (${method}) expected right at step ${steps}`)
        steps += 1
        assert.ok(steps < 2000, `${lesson.id} (${method}) did not finish`)
      }
      const end = session.state()
      assert.equal(end.finished, true)
      assert.equal(end.at, end.text.length)
      assert.equal(end.next, null)
      assert.equal(end.accuracy, 1)
      assert.ok(end.marks.every((m) => m === 'done'), `${lesson.id} (${method}) marks not all done`)
    }
  }
})

test('row drills stay on their assigned rows (checked in Telex for Vietnamese)', () => {
  for (const lesson of LESSONS) {
    if (lesson.group !== 'home' && lesson.group !== 'top' && lesson.group !== 'bottom') {
      continue
    }
    const allowed =
      lesson.group === 'home'
        ? HOME_KEYS
        : lesson.group === 'top'
          ? TOP_KEYS
          : BOTTOM_KEYS
    const method = lesson.lang === 'vi' ? 'telex' : 'en'
    const strokes = toStrokes(lesson.lines.join('\n'), method)
    for (const s of strokes) {
      assert.ok(
        allowed.has(s.code),
        `${lesson.id} (${method}) used out-of-row key ${s.code}`,
      )
      assert.equal(s.shift, false, `${lesson.id} row drill should not need shift`)
    }
  }
})

test('sentences lessons exercise capitals, commas, full stops, and question marks', () => {
  for (const lang of ['en', 'vi']) {
    const joined = LESSONS.filter((l) => l.lang === lang && l.group === 'sentences')
      .flatMap((l) => l.lines)
      .join('\n')
    assert.match(joined, /\p{Lu}/u, `${lang} sentences should include capitals`)
    assert.ok(joined.includes(','), `${lang} sentences should include commas`)
    assert.ok(joined.includes('.'), `${lang} sentences should include full stops`)
    assert.ok(joined.includes('?'), `${lang} sentences should include question marks`)
  }
})
