import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/pip/room/popupRemarks'; export * from './src/pip/room/corner'; export * from './src/pip/room/howToData'; export * from './src/pip/host/popups'; export { INTERACTIVE_LIST, OBJECT_PANELS, NO_POPUP, LOOK_AT, ZOOM_TO, isUnfinished } from './src/room3d/lab/interactions'`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true, format: 'esm', platform: 'node', write: false,
})
const mod = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

test('PIP teaches every popup with something in it: what it is, then how to use it, and says nothing twice by itself', () => {
  const opens = mod.INTERACTIVE_LIST.filter(({ id }) => (mod.LOOK_AT.has(id) || mod.ZOOM_TO.has(id) || !mod.NO_POPUP.has(id)) && mod.OBJECT_PANELS[id] !== 'pip' && id !== 'lab-door' && !mod.isUnfinished(id))
  assert.ok(opens.length > 13)
  for (const { id } of opens) for (const [at, lang] of ['vi', 'en'].entries()) {
    const { what, steps } = mod.HOW_TO[id]
    const say = mod.createPopupTalk()
    const said = []
    for (let text = say(id, lang, 'warm'); text; text = say(id, lang, 'warm')) said.push(text)
    assert.equal(new Set(said).size, said.length, id)
    assert.equal(said[0], what[at])
    assert.equal(said[1], steps[0][at])
    for (const step of steps) assert.ok(said.includes(step[at]), `${id}: ${step[at]}`)
    assert.ok(said.length > steps.length + 1, `${id} has no joke`)
    for (const text of said) assert.ok(text.length <= 80, `${text} is too long for a bubble`)
    // Asked, it goes over it again.
    assert.equal(say(id, lang, 'warm', true), what[at])
  }
})

test('out of sorts PIP volunteers nothing, but still answers when asked', () => {
  const say = mod.createPopupTalk()
  assert.equal(say('clock', 'vi', 'huffy'), null)
  assert.equal(say('clock', 'vi', 'huffy', true), mod.HOW_TO.clock.what[0])
  // One popup does not use up another's words.
  assert.equal(say('keyboard', 'en', 'warm'), mod.HOW_TO.keyboard.what[1])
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
