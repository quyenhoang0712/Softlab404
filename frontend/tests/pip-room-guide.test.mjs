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
      export * from './src/pip/room/nudges';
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
  ROOM_TOUR, DESK_BRAGS, pickDeskBrag, availableTourStops, OBJECT_INTROS, isPipNear, pickNearbyIntro, loadIntroduced, saveIntroduced,
  favoriteWorkspace, NUDGES, createNudger, loadUsed, saveUsed, buddyStops, buddyStopNear,
  CRAFTING_AT_WORK, CRAFTING_IN_ROOM, createCraftingTalk, pickUnfinishedNearby, isUnfinished,
  INTERACTIVE_LIST, INTERACTIVE_REGISTRY, PipDialogue, dialogueHistoryStore, getWorkspaceDisplayName,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const all = () => true
/** What PIP does not show visitors round to: the archive is a secret. */
const LEFT_OUT = new Set(['hidden_archive'])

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
  assert.equal(pickNearbyIntro('mac-studio', new Set(), id => id !== 'compute_node')?.id, 'keyboard')
  assert.equal(pickNearbyIntro('mac-studio', new Set(), id => id !== 'compute_node' && id !== 'keyboard'), null)
  saveIntroduced(introduced)
  assert.deepEqual([...loadIntroduced()].sort(), [...introduced].sort())
})

test('PIP is near a stop only on the same level and within reach', () => {
  for (const { name, at: [x, y, z] } of buddyStops) assert.equal(buddyStopNear({ x, y, z }), name)
  const [x, y, z] = buddyStops.find(stop => stop.name === 'macbook').at
  assert.equal(buddyStopNear({ x, y: y - 0.74, z }), null)
})

test('PIP has a tease for everything that can be used, and none for the unfinished, its dock, the way out or the secret', () => {
  const without = new Set(['pip-dock', 'lab-door', 'hidden_archive'])
  assert.deepEqual(
    NUDGES.map(({ id }) => id).sort(),
    INTERACTIVE_LIST.map(({ id }) => id).filter(id => !isUnfinished(id) && !without.has(id)).sort(),
  )
  const lines = new Set(NUDGES.flatMap(({ dare, more }) => [...dare, ...more]))
  assert.equal(new Set([...lines].map(line => line.vi)).size, lines.size, 'a line is there twice')
  for (const { id, dare, more } of NUDGES) {
    assert.ok(dare.length > 0, id)
    for (const { vi, en } of dare) assert.ok(/bấm/i.test(vi) && /click/i.test(en), `${id} does not say what to do: ${vi}`)
    for (const { vi, en } of [...dare, ...more]) {
      assert.ok(vi.length <= 80 && en.length <= 80, `${id} is too long for a bubble: ${vi}`)
      assert.doesNotMatch(vi, /(?<!\p{L})tôi(?!\p{L})/iu)
    }
  }
})

test('PIP teases about what is near and unused first, repeats nothing before all is said, and never runs dry', () => {
  const nudger = createNudger(() => 0)
  const near = nudger.next('vi', { stop: 'bookcase', used: new Set(), isShown: all })
  assert.ok(isPipNear(near.id, 'bookcase'))
  // Far from everything: the ones most worth trying.
  assert.equal(nudger.next('vi', { stop: null, used: new Set(), isShown: all }).id, 'keyboard')
  assert.notEqual(nudger.next('vi', { stop: null, used: new Set(), isShown: all }, 'keyboard').id, 'keyboard')
  assert.equal(nudger.next('vi', { stop: null, used: new Set(), isShown: () => false }), null)

  const used = new Set(NUDGES.map(({ id }) => id))
  const said = []
  const total = new Set(NUDGES.flatMap(({ more }) => more)).size
  const knows = createNudger()
  for (let i = 0; i < total; i++) said.push(knows.next('vi', { stop: null, used, isShown: all }).text)
  assert.equal(new Set(said).size, total)
  assert.ok(knows.next('vi', { stop: null, used, isShown: all }))
})

test('back from a thing, PIP says what else it does, each once, and remembers it was used', () => {
  const nudger = createNudger()
  const { more } = NUDGES.find(({ id }) => id === 'compute_node')
  const said = more.map(() => nudger.more('en', 'compute_node'))
  assert.deepEqual([...said].sort(), more.map(line => line.en).sort())
  assert.equal(nudger.more('en', 'compute_node'), null)
  assert.equal(nudger.more('en', 'office-chair'), null)
  saveUsed(new Set(['compute_node', 'clock']))
  assert.deepEqual([...loadUsed()].sort(), ['clock', 'compute_node'])
})

test('a favourite takes three visits', () => {
  assert.equal(favoriteWorkspace({ cv_library: 2 }), null)
  assert.equal(favoriteWorkspace({ cv_library: 3, dev_terminal: 5, coffee_break: 9 }), 'dev_terminal')
  assert.equal(favoriteWorkspace({ vision_workspace: 9 }), null, 'nothing in there yet')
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

test('PIP shows off the mouse from beside it, once, in lines that fit its bubble', () => {
  const names = new Set(buddyStops.map(stop => stop.name))
  for (const brag of DESK_BRAGS) assert.ok(brag.near.every(name => names.has(name)), brag.id)
  for (const brag of DESK_BRAGS) assert.ok(brag.vi.length <= 80 && brag.en.length <= 80, `${brag.id} is too long for a bubble`)
  assert.equal(pickDeskBrag(null, new Set()), null)
  assert.equal(pickDeskBrag('door', new Set()), null)
  assert.equal(pickDeskBrag('cv-screen', new Set()).id, 'mouse')
  assert.equal(pickDeskBrag('cv-screen', new Set(['mouse'])), null)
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
