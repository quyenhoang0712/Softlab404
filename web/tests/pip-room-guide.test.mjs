import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const storage = new Map()
globalThis.window = {
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  },
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/roomGuide';
      export { INTERACTIVE_LIST, INTERACTIVE_REGISTRY } from './src/rooms/node_01/vision/interactions';
      export { PipDialogue, dialogueHistoryStore, getWorkspaceDisplayName } from './src/pip/autonomy/dialogue';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const {
  ROOM_TOUR, availableTourStops, wasRoomTourOffered, markRoomTourOffered, pickUnvisitedObject, favoriteWorkspace,
  INTERACTIVE_LIST, INTERACTIVE_REGISTRY, PipDialogue, dialogueHistoryStore, getWorkspaceDisplayName,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const all = () => true

test('the tour introduces every clickable object once, except the hidden archive', () => {
  const covered = ROOM_TOUR.flatMap(stop => stop.covers)
  assert.equal(new Set(covered).size, covered.length)
  assert.deepEqual(
    [...covered].sort(),
    INTERACTIVE_LIST.map(meta => meta.id).filter(id => id !== 'hidden_archive').sort(),
  )
  for (const stop of ROOM_TOUR) {
    assert.ok(stop.covers.includes(stop.focus))
    assert.ok(stop.vi.length <= 80 && stop.en.length <= 80, `${stop.focus} is too long for a bubble`)
  }
})

test('the tour drops what this visitor cannot click', () => {
  assert.equal(availableTourStops(all).length, ROOM_TOUR.length)
  const stops = availableTourStops(id => id !== 'turntable' && id !== 'lab-door')
  assert.equal(stops.length, ROOM_TOUR.length - 1)
  assert.ok(stops.some(stop => stop.focus === 'speakers'))
})

test('the tour is offered only once', () => {
  assert.equal(wasRoomTourOffered(), false)
  markRoomTourOffered()
  assert.equal(wasRoomTourOffered(), true)
})

test('PIP points at unopened panels, one after another, and never at a switch or the secret', () => {
  const suggested = new Set()
  for (let id = pickUnvisitedObject({}, suggested, all); id; id = pickUnvisitedObject({}, suggested, all)) suggested.add(id)
  assert.ok(suggested.has('main_computer') && suggested.has('bookshelf'))
  for (const id of ['lighting_lamp', 'coffee', 'pip-dock', 'lab-door', 'hidden_archive']) assert.ok(!suggested.has(id), id)
  assert.equal(pickUnvisitedObject({ vision_workspace: 1 }, new Set(), all), 'macbook')
})

test('a favourite takes three visits', () => {
  assert.equal(favoriteWorkspace({ cv_library: 2 }), null)
  assert.equal(favoriteWorkspace({ cv_library: 3, dev_terminal: 5, coffee_break: 9 }), 'dev_terminal')
})

test('PIP names every workspace instead of reading out its id', () => {
  for (const { workspace } of INTERACTIVE_LIST) {
    if (workspace === 'room_action' || workspace === 'lab_exit') continue
    for (const lang of ['vi', 'en']) assert.ok(!getWorkspaceDisplayName(workspace, lang).includes('_'), `${workspace} ${lang}`)
  }
  assert.ok(INTERACTIVE_REGISTRY['robot-arm'])
})

test('a reload does not open with the same line', () => {
  const say = () => new PipDialogue(dialogueHistoryStore('test.said')).speakSituation('room_enter', 'vi', { nowMs: 0 }).lineId
  const first = say()
  const second = say()
  assert.notEqual(first, second)
})
