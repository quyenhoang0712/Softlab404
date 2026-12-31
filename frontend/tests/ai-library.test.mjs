import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

/** Canvases that remember the words painted on them, and how much room each took. */
const painted = []
const context = () => {
  const words = []
  painted.push(words)
  let font = 10
  return new Proxy({}, {
    get: (_, key) => {
      if (key === 'measureText') return text => ({ width: text.length * font * 0.62 })
      if (key === 'fillText') return text => words.push({ text, width: text.length * font * 0.62 })
      return () => ({ addColorStop() {} })
    },
    set: (_, key, value) => {
      if (key === 'font') font = Number(/([\d.]+)px/.exec(value)[1])
      return true
    },
  })
}
globalThis.document = { createElement: () => { const ctx = context(); return { getContext: () => ctx } } }

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/room3d/scene/props/aiLibrary'; export * from './src/shared/config/shelfBooks'; export { lessonsOf } from './src/shared/content/lessons'; export * as T from 'three'`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm',
})
const { createAiLibrary, SHELF_BOOKS, lessonsOf, T } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const setup = (lang = 'en') => {
  painted.length = 0
  const library = createAiLibrary(lang)
  library.group.updateMatrixWorld(true)
  const books = new Map()
  library.group.traverse(o => { if (o.userData.book) books.set(o.userData.book, o) })
  return { library, books }
}
const boxOf = o => new T.Box3().setFromObject(o, true)
const looking = (x, y) => new T.Raycaster(new T.Vector3(x, y, 5), new T.Vector3(0, 0, -1))

test('three books are on the shelf, and every lesson of each is there, in order, with no question at its end', () => {
  assert.deepEqual(SHELF_BOOKS.map(b => b.id), ['ai20k', 'python', 'cv'])
  for (const [id, count] of [['ai20k', 24], ['python', 26], ['cv', 50]]) {
    const folder = `src/shared/content/${id}/`
    const lessons = lessonsOf(Object.fromEntries(readdirSync(folder).filter(f => f.endsWith('.md')).map(f => [folder + f, readFileSync(folder + f, 'utf8')])))
    assert.equal(lessons.length, count, id)
    // The course had days without a lesson; the other books have no gaps.
    if (id !== 'ai20k') assert.deepEqual(lessons.map(l => l.day), lessons.map((_, i) => i + 1))
    for (const { day, title, blocks } of lessons) {
      assert.ok(title, `${id} ${day} has a title`)
      const headings = blocks.filter(b => b.type === 'heading').map(b => JSON.stringify(b.text))
      // The vision book puts its links after that.
      const last = id === 'cv' ? headings.at(-2) : headings.at(-1)
      assert.ok(last.includes('Nhớ nhanh'), `${id} ${day} ends with what to remember`)
      if (id === 'cv') assert.ok(headings.at(-1).includes('Đọc thêm'), `${id} ${day} says where to read on`)
    }
  }
})

test('the case has one compartment, and all the books stand on its one board, clear of each other', () => {
  const { library, books } = setup()
  const whole = boxOf(library.group)
  assert.equal(books.size, SHELF_BOOKS.length)
  const boxes = SHELF_BOOKS.map(b => boxOf(books.get(b.id)))
  for (const box of boxes) {
    assert.ok(box.min.x > whole.min.x + 0.017 && box.max.x < whole.max.x - 0.017)
    assert.ok(box.max.y < whole.max.y - 0.017)
  }
  for (const [i, box] of boxes.entries()) {
    if (!i) continue
    assert.ok(Math.abs(boxes[0].min.y - box.min.y) < 0.001)
    assert.ok(box.min.x > boxes[i - 1].max.x)
  }
  // Nothing under them but the foot of the case: no second shelf.
  assert.ok(boxes[0].min.y - whole.min.y < 0.1)
  library.dispose()
})

test('titles are painted whole in both languages, no longer than their spine', () => {
  const { library } = setup('en')
  for (const lang of ['en', 'vi']) {
    if (lang === 'vi') {
      painted.forEach(words => { words.length = 0 })
      library.relabel('vi')
    }
    const words = painted.flat()
    for (const book of SHELF_BOOKS) {
      const title = `${book.name} · ${book.title[lang]}`
      const spine = words.find(w => w.text === title)
      assert.ok(spine, `${title} is on its spine`)
      // A spine is painted 1024 high, two thirds of it for the title.
      assert.ok(spine.width <= 1024 * 0.66 + 1, title)
    }
    assert.ok(!words.some(w => /…|\.\.\./.test(w.text)))
  }
  library.dispose()
})

test('a press on a book finds that book, and one on the wood none', () => {
  const { library, books } = setup()
  for (const book of SHELF_BOOKS) {
    const middle = boxOf(books.get(book.id)).getCenter(new T.Vector3())
    assert.equal(library.pick(looking(middle.x, middle.y)), book.id)
  }
  const whole = boxOf(library.group)
  assert.equal(library.pick(looking(0, whole.max.y - 0.005)), null)
  assert.equal(library.pick(looking(0, whole.min.y + 0.05)), null)
  assert.equal(library.pick(looking(3, 3)), null)
  library.dispose()
})

test('a book taken comes straight out, is gone while it is open, and goes back to where it stood', () => {
  const { library, books } = setup()
  const homes = new Map([...books].map(([id, o]) => [id, o.getWorldPosition(new T.Vector3())]))
  const run = state => { for (let i = 0; i < 240 && library.step(1 / 60, state); i++); library.group.updateMatrixWorld(true) }
  for (const { id } of SHELF_BOOKS) {
    const at = () => books.get(id).getWorldPosition(new T.Vector3()).sub(homes.get(id))
    run({ near: null, out: id, gone: false })
    const out = at()
    assert.ok(out.z > 0.1 && Math.abs(out.x) < 1e-6 && Math.abs(out.y) < 1e-6, id)
    run({ near: null, out: id, gone: true })
    assert.equal(books.get(id).visible, false)
    run({ near: null, out: null, gone: false })
    assert.equal(books.get(id).visible, true)
    assert.ok(at().length() < 1e-6, id)
  }
  library.dispose()
  assert.equal(library.group.parent, null)
})
