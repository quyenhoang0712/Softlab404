import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { glassBoard } from './src/room3d/scene/props/glassboard';
      export * as data from './src/room3d/scene/props/glassBoardData';
      export { Interior } from './src/room3d/scene/interior';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { glassBoard, data, Interior } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

/** The board on a canvas that remembers the words written since it was last asked. */
function hang(faces = []) {
  let words = []
  const ctx = new Proxy({}, {
    get: (_, key) => {
      if (key === 'measureText') return text => ({ width: text.length * 15 })
      if (key === 'fillText') return text => words.push(text)
      if (key === 'createLinearGradient') return () => ({ addColorStop() {} })
      return () => {}
    },
    set: () => true,
  })
  const canvas = { getContext: () => ctx }
  globalThis.document = { createElement: () => canvas, fonts: { load: async () => faces } }
  const board = glassBoard(new Interior())
  return { board, written: () => { const said = words.join(' '); words = []; return said } }
}
const texts = lang => [
  data.BOARD_TITLE, data.JOURNEY_TITLE, data.SOFTLAB_TITLE,
  ...[...data.JOURNEY, ...data.SOFTLAB].flatMap(s => (s.note ? [s.title, s.note] : [s.title])),
  ...data.MILESTONES.flatMap(m => [m.when, m.what]),
].map(words => words[lang])

test('seven stickers on each side and the plan, every text in both languages', () => {
  assert.equal(data.JOURNEY.length, 7)
  assert.equal(data.SOFTLAB.length, 7)
  assert.deepEqual(data.MILESTONES.map(m => m.state), [...Array(6).fill('done'), 'doing', 'next'])
  for (const lang of ['vi', 'en']) for (const text of texts(lang)) assert.ok(text.trim())
})

test('the board is written whole in the language chosen, and again only when that changes', () => {
  const { board, written } = hang()
  let painted = 0
  const change = lang => board.setLang(lang, () => { painted += 1 })
  written()
  change('vi')
  const vi = written()
  for (const text of texts('vi')) assert.ok(vi.includes(text), text)
  assert.ok(!vi.includes(data.BOARD_TITLE.en))
  change('vi')
  assert.equal(written(), '')
  change('en')
  const en = written()
  for (const text of texts('en')) assert.ok(en.includes(text), text)
  assert.ok(!en.includes(data.BOARD_TITLE.vi))
  assert.equal(painted, 2)
})

test('it is written once more when its font comes in', async () => {
  const { board, written } = hang([{}])
  let painted = 0
  board.setLang('vi', () => { painted += 1 })
  written()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.ok(written().includes(data.BOARD_TITLE.vi))
  assert.equal(painted, 2)
  board.setLang('en', () => { painted += 1 })
  written()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(written(), '')
})
