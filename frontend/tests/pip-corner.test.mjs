import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `export * from './src/pip/room/popupRemarks'; export * from './src/pip/room/corner'; export { INTERACTIVE_LIST, OBJECT_PANELS, NO_POPUP, LOOK_AT, ZOOM_TO, isUnfinished } from './src/room3d/lab/interactions'`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true, format: 'esm', platform: 'node', write: false,
})
const mod = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

/** PIP only looks on at a typing lesson: it has no words about it yet. */
const SILENT = new Set(['keyboard'])

test('PIP has two short things to say in every popup with something in it, and says neither twice', () => {
  const opens = mod.INTERACTIVE_LIST.filter(({ id }) => (mod.LOOK_AT.has(id) || mod.ZOOM_TO.has(id) || !mod.NO_POPUP.has(id)) && mod.OBJECT_PANELS[id] !== 'pip' && id !== 'lab-door' && !mod.isUnfinished(id) && !SILENT.has(id))
  assert.ok(opens.length > 12)
  for (const { id } of opens) for (const lang of ['vi', 'en']) {
    const say = mod.createPopupRemarks(() => 0)
    const [one, two, three] = [say(id, lang, 'warm'), say(id, lang, 'warm'), say(id, lang, 'warm')]
    assert.ok(one && two && one !== two, id)
    assert.equal(three, null, id)
    assert.ok(one.length <= 70 && two.length <= 70, `${id} is too long for a bubble`)
  }
  assert.equal(mod.createPopupRemarks()('clock', 'vi', 'huffy'), null)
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
