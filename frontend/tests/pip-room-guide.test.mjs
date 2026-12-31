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
      export * from './src/pip/room/roomGuide';
      export * from './src/pip/room/craftingLines';
      export { buddyStops, buddyStopNear } from './src/room3d/scene/buddyMap';
      export { INTERACTIVE_LIST, INTERACTIVE_REGISTRY, isUnfinished } from './src/room3d/lab/interactions';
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
  ROOM_TOUR, DESK_BRAGS, GUITAR_BRAGS, pickDeskBrag, availableTourStops, OBJECT_INTROS, isPipNear, pickNearbyIntro, loadIntroduced, saveIntroduced,
  pickUnvisitedObject, favoriteWorkspace, buddyStops, buddyStopNear,
  CRAFTING_AT_WORK, CRAFTING_IN_ROOM, createCraftingTalk, pickUnfinishedNearby, isUnfinished,
  INTERACTIVE_LIST, INTERACTIVE_REGISTRY, PipDialogue, dialogueHistoryStore, getWorkspaceDisplayName,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const all = () => true
/** What PIP does not show visitors round to: the archive is a secret, and it has no words about the typing lessons yet. */
const LEFT_OUT = new Set(['hidden_archive', 'keyboard'])

test('the tour introduces every clickable object once, except what is left out', () => {
  const covered = ROOM_TOUR.flatMap(stop => stop.covers)
  assert.equal(new Set(covered).size, covered.length)
  assert.deepEqual(
    [...covered].sort(),
    INTERACTIVE_LIST.map(meta => meta.id).filter(id => !LEFT_OUT.has(id)).sort(),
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

test('every clickable object but what is left out has one intro, at stops PIP can reach', () => {
  assert.deepEqual(
    OBJECT_INTROS.map(intro => intro.id).sort(),
    INTERACTIVE_LIST.map(meta => meta.id).filter(id => !LEFT_OUT.has(id)).sort(),
  )
  const names = new Set(buddyStops.map(stop => stop.name))
  for (const intro of OBJECT_INTROS) {
    assert.ok(intro.near.length > 0 && intro.near.every(name => names.has(name)), intro.id)
    assert.ok(intro.vi.length <= 80 && intro.en.length <= 80, `${intro.id} is too long for a bubble`)
  }
})

test('PIP introduces only what it is next to, each thing once', () => {
  assert.equal(pickNearbyIntro(null, new Set(), all), null)
  const introduced = new Set()
  for (let intro = pickNearbyIntro('bookcase', introduced, all); intro; intro = pickNearbyIntro('bookcase', introduced, all)) {
    assert.ok(isPipNear(intro.id, 'bookcase'))
    introduced.add(intro.id)
  }
  assert.ok(introduced.has('bookshelf') && !introduced.has('main_computer'))
  assert.equal(pickNearbyIntro('mac-studio', new Set(), id => id !== 'compute_node'), null)
  saveIntroduced(introduced)
  assert.deepEqual([...loadIntroduced()].sort(), [...introduced].sort())
})

test('PIP is near a stop only on the same level and within reach', () => {
  for (const { name, at: [x, y, z] } of buddyStops) assert.equal(buddyStopNear({ x, y, z }), name)
  const [x, y, z] = buddyStops.find(stop => stop.name === 'macbook').at
  assert.equal(buddyStopNear({ x, y: y - 0.74, z }), null)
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

test('PIP shows off the keyboard and the mouse from beside them, each once, in lines that fit its bubble', () => {
  const names = new Set(buddyStops.map(stop => stop.name))
  for (const brag of DESK_BRAGS) assert.ok(brag.near.every(name => names.has(name)), brag.id)
  for (const brag of [...DESK_BRAGS, ...GUITAR_BRAGS]) assert.ok(brag.vi.length <= 80 && brag.en.length <= 80, `${brag.id} is too long for a bubble`)
  assert.equal(pickDeskBrag(null, new Set()), null)
  assert.equal(pickDeskBrag('door', new Set()), null)
  assert.equal(pickDeskBrag('cv-screen', new Set()).id, 'keyboard')
  assert.equal(pickDeskBrag('cv-screen', new Set(['keyboard'])).id, 'mouse')
  assert.equal(pickDeskBrag('cv-screen', new Set(['keyboard', 'mouse'])), null)
})

test('PIP has a word about everything still being made, that fits its bubble, and repeats none before all are said', () => {
  const unfinished = INTERACTIVE_LIST.map(meta => meta.id).filter(isUnfinished)
  assert.ok(unfinished.includes('main_computer') && unfinished.includes('soldering-station'))
  for (const id of ['macbook', 'notebook', 'bookshelf', 'coffee', 'electric-guitar', 'lab-door']) assert.ok(!unfinished.includes(id), id)
  for (const lines of [CRAFTING_AT_WORK, CRAFTING_IN_ROOM]) for (const lang of ['vi', 'en']) for (const id of unfinished) {
    const talk = createCraftingTalk(lines)
    const said = lines.map(() => talk(lang, id))
    assert.equal(new Set(said).size, lines.length)
    assert.ok(talk(lang, id))
    for (const line of said) assert.ok(line.length <= 80 && !line.includes('{'), line)
  }
})

test('PIP speaks of an unfinished thing only from beside it, each once', () => {
  assert.equal(pickUnfinishedNearby(null, new Set(), all), null)
  assert.equal(pickUnfinishedNearby('bookcase', new Set(), all), null)
  // The Mac Studio is done: PIP no longer says it is being put together.
  assert.equal(pickUnfinishedNearby('mac-studio', new Set(), all), null)
  assert.equal(pickUnfinishedNearby('cv-screen', new Set(), all), 'main_computer')
  assert.equal(pickUnfinishedNearby('cv-screen', new Set(['main_computer']), all), null)
  assert.equal(pickUnfinishedNearby('cv-screen', new Set(), id => id !== 'main_computer'), null)
})
