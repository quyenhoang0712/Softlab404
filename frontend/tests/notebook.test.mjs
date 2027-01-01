import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/room3d/lab/notebook/lines';
      export * from './src/room3d/lab/notebook/study';
      export * from './src/room3d/lab/notebook/guests';
      export { TEXT } from './src/room3d/lab/notebook/paper';
      export { leafCurve, bookTransform } from './src/room3d/scene/props/notebook';
      export * as THREE from 'three';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const {
  createLines, cut, lineAt, studyPages, dayOf, dayName, loadNotes, saveNotes, guestPages, readGuests, signGuestbook, TEXT, leafCurve, bookTransform, THREE,
} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

/** Ten letters to a line. */
const every = paragraph => Array.from({ length: Math.max(1, Math.ceil(paragraph.length / 10)) }, (_, i) => i * 10)
const linesOf = createLines(every)

test('writing is broken by paragraph, no letter is lost, and the caret is in the line it stands in', () => {
  const text = 'abcdefghijklm\n\nxyz'
  const starts = linesOf(text, 100)
  assert.deepEqual(starts, [0, 10, 14, 15])
  assert.deepEqual(cut(text, starts), ['abcdefghij', 'klm', '', 'xyz'])
  assert.deepEqual([0, 9, 10, 13, 14, 15, 18].map(caret => lineAt(starts, caret)), [0, 0, 1, 1, 2, 3, 3])
  assert.deepEqual(linesOf('', 100), [0])
})

test('the study notebook: what to do first, then a page for every day written and today last, two by two', () => {
  const tasks = [{ id: '1', text: 'a', done: false }]
  const notes = { '2027-01-01': 'b', '2026-12-30': 'c', '2026-12-31': '  ' }
  const pages = studyPages({ tasks, draft: '', notes, today: '2027-01-02' }, linesOf)
  assert.deepEqual(pages.map(page => page.day ?? page.kind), ['about', 'tasks', '2026-12-30', '2027-01-01', '2027-01-02', 'blank'])
  // The last line of the tasks is the one still to be written.
  assert.deepEqual(pages[1].rows.map(({ task, row }) => [task?.id ?? null, row]), [['1', 0], [null, 1]])
})

test('a day longer than its page goes on to the next, and so do the tasks', () => {
  const text = Array.from({ length: TEXT.rows + 3 }, (_, i) => `line ${i}`).join('\n')
  const days = studyPages({ tasks: [], draft: '', notes: { '2027-01-02': text }, today: '2027-01-02' }, linesOf).filter(page => page.kind === 'day')
  assert.deepEqual(days.map(({ part, lines }) => [part, lines.length]), [[0, TEXT.rows], [1, 3]])
  const tasks = Array.from({ length: TEXT.rows + 2 }, (_, i) => ({ id: String(i), text: 'x', done: false }))
  const listed = studyPages({ tasks, draft: '', notes: {}, today: '2027-01-02' }, linesOf).filter(page => page.kind === 'tasks')
  assert.equal(listed.length, 2)
  assert.equal(listed.flatMap(page => page.rows).length, tasks.length + 1)
  for (const { rows } of listed) for (const { row, lines } of rows) assert.ok(row + lines.length <= TEXT.rows)
})

test('notes are kept by the visitor’s own day, and what is not a note is left out', t => {
  const before = globalThis.window
  t.after(() => { globalThis.window = before })
  const kept = new Map()
  globalThis.window = { localStorage: { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) } }
  assert.equal(dayOf(new Date(2027, 0, 2, 23, 59)), '2027-01-02')
  assert.equal(dayName('2027-01-02', 'vi'), 'Thứ Bảy, 2/1/2027')
  assert.equal(dayName('2027-01-02', 'en'), 'Saturday, 2 January 2027')
  assert.equal(saveNotes({ '2027-01-02': 'học\nvẽ', '2027-01-01': ' ' }), true)
  assert.deepEqual(loadNotes(), { '2027-01-02': 'học\nvẽ' })
  for (const broken of ['{', '[]', 'null', '{"x":"y","2027-01-01":3}']) {
    kept.set('softlab.room.study.v1', broken)
    assert.deepEqual(loadNotes(), {})
  }
  globalThis.window = { get localStorage() { throw new Error('private') } }
  assert.deepEqual(loadNotes(), {})
  assert.equal(saveNotes({}), false)
})

test('the guestbook’s pages hold every line whole, each with its name', () => {
  const guests = Array.from({ length: 20 }, (_, i) => ({ id: `g${i}`, name: 'N', message: 'x'.repeat(5 + 7 * i), at: '2027-01-01T00:00:00Z' }))
  const pages = guestPages(guests, linesOf)
  assert.deepEqual(pages.flat().map(({ guest }) => guest.id), guests.map(({ id }) => id))
  for (const page of pages) for (const { row, lines } of page) assert.ok(row + lines.length + 1 <= TEXT.rows)
  assert.deepEqual(guestPages([], linesOf), [[]])
})

test('the guestbook takes only what it knows from the server, and says why it was not signed', async t => {
  const before = globalThis.fetch
  t.after(() => { globalThis.fetch = before })
  const answer = (status, body) => { globalThis.fetch = async () => new Response(JSON.stringify(body), { status }) }
  const good = { id: '1', name: 'A', message: 'B', created_at: '2027-01-01' }
  answer(200, { entries: [good, { id: 2 }, null] })
  assert.deepEqual(await readGuests(), [{ id: '1', name: 'A', message: 'B', at: '2027-01-01' }])
  answer(503, {})
  await assert.rejects(readGuests())
  for (const [status, body, said] of [[201, { id: 'x' }, { id: 'x' }], [429, {}, 'often'], [400, {}, 'words'], [503, {}, 'away'], [201, {}, 'away']]) {
    answer(status, body)
    assert.deepEqual(await signGuestbook('A', 'B'), said)
  }
  globalThis.fetch = async () => { throw new TypeError('offline') }
  assert.equal(await signGuestbook('A', 'B'), 'away')
})

test('a leaf turns from the right page to the left one without tearing or stretching', () => {
  const ends = [0, 1].map(t => leafCurve(t, 0.02, 0.02).at(-1)[0])
  assert.ok(ends[0] > 0 && Math.abs(ends[0] + ends[1]) < 1e-9)
  for (let t = 0; t <= 1; t += 0.05) {
    const points = leafCurve(t, 0.02, 0.02)
    assert.ok(Math.abs(points[0][0]) < 1e-9)
    for (const [x, y] of points) assert.ok(Number.isFinite(x) && y > 0, `${t}: ${x}, ${y}`)
  }
})

test('a book goes back to the very place it was taken from, and flies without a jump', () => {
  const home = new THREE.Matrix4().compose(new THREE.Vector3(-1.2, 0.76, 0.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.3, 0)), new THREE.Vector3(0.5, 0.5, 0.5))
  const camera = new THREE.OrthographicCamera(-7, 7, 4, -4, 0.1, 50)
  camera.position.set(8, 7, 8)
  camera.lookAt(0, 1, 0)
  camera.updateMatrixWorld()
  const size = { width: 1400, height: 800 }
  const at = (out, open = 0) => bookTransform(home, camera, size, { left: 0, top: 0, width: 1400, height: 800 }, out, open)
  const still = new THREE.Matrix4()
  at(0).elements.forEach((value, i) => assert.ok(Math.abs(value - still.elements[i]) < 1e-6, `${i}: ${value}`))
  const place = out => new THREE.Vector3().setFromMatrixPosition(at(out).multiply(home))
  const way = place(0).distanceTo(place(1))
  for (let out = 0; out < 1; out += 0.01) assert.ok(place(out).distanceTo(place(out + 0.01)) < way * 0.06)
})
