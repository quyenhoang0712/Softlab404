import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'
import { softlabFigures } from '../scripts/softlab-figures.mjs'

const FIGURES = { days: 34, commits: 223, bookLessons: 100 }
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { glassBoard } from './src/room3d/scene/props/glassboard';
      export * as data from './src/room3d/scene/props/glassBoardData';
      export { Interior } from './src/room3d/scene/interior';
      export { INTERACTIVE_LIST, NO_POPUP, isUnfinished } from './src/room3d/lab/interactions';
      export { LESSONS } from './src/typing/lessons';
      export { BUDDY_MOVE_IDS } from './src/pip/body/buddyMoves';
      export { PIP_3D_EMOTION_IDS } from './src/pip/autonomy/emotionEngine';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  define: { __SOFTLAB_FIGURES__: JSON.stringify(FIGURES) },
})
const room = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const { glassBoard, data, Interior } = room

/** The board on canvases that remember the words written since they were last asked, and how large they are. */
function hang(faces = []) {
  let words = []
  const canvases = []
  const ctx = new Proxy({}, {
    get: (_, key) => {
      if (key === 'measureText') return text => ({ width: text.length * 9 })
      if (key === 'fillText') return text => words.push(text)
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} })
      return () => {}
    },
    set: () => true,
  })
  globalThis.document = {
    createElement: () => { const canvas = { getContext: () => ctx }; canvases.push(canvas); return canvas },
    fonts: { load: async () => faces },
  }
  const scene = new Interior()
  canvases.length = 0
  const board = glassBoard(scene)
  return { board, canvases, written: () => { const said = words.join(' '); words = []; return said } }
}

/** Every text the board writes, in one language. */
const texts = lang => [
  // Nothing is pointed at as the next to win once every badge is won.
  ...Object.values(data.TEXT).filter(words => words !== data.TEXT.next || data.MILESTONES.some(m => !m.when)), data.GOAL,
  ...[...data.ROAD, ...data.JOURNEY, ...data.SOFTLAB].flatMap(s => (s.note ? [s.title, s.note] : [s.title])),
  ...data.FIGURES.map(f => f.what),
  ...data.MILESTONES.flatMap(m => (m.when ? [m.when, m.what] : [m.what])),
  ...data.PROJECTS.flatMap(p => [p.name, ...p.parts.filter(part => !part.done).map(part => part.what)]),
].map(words => words[lang])
const nothingMissing = (said, lang) => {
  // A text may be broken over several lines: each of its words is there.
  for (const text of texts(lang)) for (const word of text.split(' ')) assert.ok(said.includes(word), `${lang}: ${text}`)
}

test('the road leads through SoftLab, where it stands now, to the goal; the badges won come before the locked ones', () => {
  assert.equal(data.GOAL.vi, 'AI Engineer')
  assert.deepEqual(data.ROAD.map(stop => Boolean(stop.here)), [false, false, true])
  assert.equal(data.JOURNEY.length, 7)
  assert.equal(data.SOFTLAB.length, 10)
  assert.deepEqual(data.MILESTONES.map(m => Boolean(m.when)), Array(10).fill(true))
  assert.equal(new Set(data.MILESTONES.map(m => m.icon)).size, 10)
  for (const lang of ['vi', 'en']) for (const text of texts(lang)) assert.ok(text.trim())
})

test('every figure is counted, and one that cannot be is left out', () => {
  assert.deepEqual(data.FIGURES.map(f => f.count), [34, 223, 100 + room.LESSONS.length, room.PIP_3D_EMOTION_IDS.length, room.BUDDY_MOVE_IDS.length])
  const lessons = ['ai20k', 'cv', 'python'].flatMap(book => readdirSync(`src/shared/content/${book}`).filter(f => f.endsWith('.md')))
  const warn = console.warn
  console.warn = () => {}
  try {
    // No repository, and nowhere to ask for one.
    assert.deepEqual(softlabFigures({ cwd: '/', env: {} }), { days: null, commits: null, bookLessons: lessons.length })
  } finally {
    console.warn = warn
  }
})

test('the bar for the objects says what the room has: done is what opens on something', () => {
  const objects = room.INTERACTIVE_LIST.filter(({ id }) => !room.NO_POPUP.has(id) && id !== 'lab-door' && id !== 'hidden_archive'
    // The four drawers of robot parts and the robot made of them are one thing to do.
    && !/^robot-.*-drawer$/.test(id))
  const { parts } = data.PROJECTS.find(p => p.name.en === 'Something in every object')
  assert.equal(parts.length, objects.length)
  assert.equal(parts.filter(part => !part.done).length, objects.filter(({ id }) => room.isUnfinished(id)).length)
})

test('the board is written whole in the language chosen, and again only when that changes', () => {
  const { board, written } = hang()
  let painted = 0
  const change = lang => board.setLang(lang, () => { painted += 1 })
  written()
  change('vi')
  const vi = written()
  nothingMissing(vi, 'vi')
  assert.ok(vi.includes('223') && vi.includes('17/22'))
  assert.ok(!vi.includes(data.TEXT.doing.en))
  change('vi')
  assert.equal(written(), '')
  change('en')
  const en = written()
  nothingMissing(en, 'en')
  assert.ok(!en.includes(data.TEXT.doing.vi))
  assert.equal(painted, 2)
})

test('taken out of the room it is drawn larger, in the same language, and put back it is not drawn again', () => {
  const { board, canvases, written } = hang()
  let painted = 0
  const paint = () => { painted += 1 }
  board.setLang('vi', paint)
  written()
  board.setHeld(false, paint)
  assert.equal(written(), '')
  board.setHeld(true, paint)
  nothingMissing(written(), 'vi')
  const [wall, close] = canvases
  assert.equal(canvases.length, 2)
  assert.ok(close.width > 2 * wall.width && close.width <= 4096, `${close.width} pixels across`)
  board.setHeld(false, paint)
  assert.equal(written(), '')
  assert.equal(painted, 3)
})

test('it is written once more when its font comes in', async () => {
  const { board, written } = hang([{}])
  let painted = 0
  board.setLang('vi', () => { painted += 1 })
  written()
  await new Promise(resolve => setTimeout(resolve, 0))
  nothingMissing(written(), 'vi')
  assert.equal(painted, 2)
  board.setLang('en', () => { painted += 1 })
  written()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(written(), '')
})
