import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/pip/room/popupRemarks'; export * from './src/pip/room/corner'; export * from './src/pip/room/howToData'; export * from './src/pip/host/popups'; export { LESSONS } from './src/typing/lessons'; export { INTERACTIVE_LIST, OBJECT_PANELS, NO_POPUP, LOOK_AT, ZOOM_TO, isUnfinished } from './src/room3d/lab/interactions'`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true, format: 'esm', platform: 'node', write: false,
})
const mod = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

test('PIP introduces what opens, every time, then has its tips and jokes for it in any order, none twice by itself', () => {
  const opens = mod.INTERACTIVE_LIST.filter(({ id }) => (mod.LOOK_AT.has(id) || mod.ZOOM_TO.has(id) || !mod.NO_POPUP.has(id)) && mod.OBJECT_PANELS[id] !== 'pip' && id !== 'lab-door' && !mod.isUnfinished(id))
  assert.ok(opens.length > 13)
  for (const { id } of opens) for (const [at, lang] of ['vi', 'en'].entries()) {
    const { what, steps } = mod.HOW_TO[id]
    const talk = mod.createPopupTalk()
    talk.open()
    const said = []
    for (let text = talk.next(id, lang, 'warm'); text; text = talk.next(id, lang, 'warm')) said.push(text)
    assert.equal(new Set(said).size, said.length, id)
    assert.equal(said[0], what[at])
    for (const step of steps) assert.ok(said.includes(step[at]), `${id}: ${step[at]}`)
    assert.ok(said.length > steps.length + 1, `${id} has no joke`)
    for (const text of said) assert.ok(text.length <= 80, `${text} is too long for a bubble`)
    // Asked, it goes on, not with the words it just said and not with the introduction.
    const again = talk.next(id, lang, 'warm', true)
    assert.ok(again !== said.at(-1) && said.slice(1).includes(again), id)
    // Opened again, it is introduced again.
    talk.open()
    assert.equal(talk.next(id, lang, 'warm'), what[at])
  }
})

test('PIP has the number of typing lessons right', () => {
  assert.ok(mod.HOW_TO.keyboard.steps.some(([vi, en]) => vi.includes(`${mod.LESSONS.length} bài`) && en.includes(`${mod.LESSONS.length} lessons`)))
})

test('the order is not the same each time, and clicking on and on never gives the same words twice running', () => {
  const run = () => {
    const talk = mod.createPopupTalk()
    talk.open()
    return Array.from({ length: 40 }, () => talk.next('keyboard', 'vi', 'warm', true))
  }
  const runs = Array.from({ length: 12 }, run)
  assert.ok(new Set(runs.map(said => said[1])).size > 1)
  for (const said of runs) said.forEach((text, i) => assert.notEqual(text, said[i + 1]))
})

test('out of sorts PIP volunteers nothing, but still answers when asked; what is introduced already is not again', () => {
  const talk = mod.createPopupTalk()
  talk.open()
  assert.equal(talk.next('clock', 'vi', 'huffy'), null)
  assert.equal(talk.next('clock', 'vi', 'huffy', true), mod.HOW_TO.clock.what[0])
  talk.open()
  talk.skipIntro()
  assert.notEqual(talk.next('compute_node', 'en', 'warm'), mod.HOW_TO.compute_node.what[1])
})

test('what is done in a popup reaches PIP until it stops listening', () => {
  const heard = []
  const stop = mod.watchPopups(event => heard.push(event.kind))
  mod.reportPopup({ kind: 'taskAdded' })
  stop()
  mod.reportPopup({ kind: 'musicOn' })
  assert.deepEqual(heard, ['taskAdded'])
})

test('PIP is in one place: in the corner until the last popup that called it has closed', () => {
  let heard = 0
  const stop = mod.watchPipCorner(() => { heard += 1 })
  const shelf = mod.bringPipToCorner(), book = mod.bringPipToCorner()
  shelf(); shelf()
  assert.equal(mod.isPipInCorner(), true)
  book()
  assert.equal(mod.isPipInCorner(), false)
  assert.equal(heard, 4)
  stop()
})
