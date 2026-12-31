import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/presence';
      export * from './src/pip/autonomy/idleBudget';
      export { createDeskBuddy } from './src/pip/body/deskBuddy'; export { createBuddyDriver } from './src/pip/body/buddyDriver';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as map from './src/room3d/scene/buddyMap';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const source = outputFiles[0].text

/** A page load: the store read afresh from what `saved` holds. */
let loads = 0
async function load(saved) {
  globalThis.window = {
    localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
  }
  return import(`data:text/javascript;base64,${Buffer.from(`${source}\n// load ${++loads}`).toString('base64')}`)
}
const page = await load(new Map())
const { createDeskBuddy, createBuddyDriver, PipIdleBudget, IDLE_LINES_MAX, pipMayTalk, pipActsAlone, pipRoutine, DEFAULT_PIP_PRESENCE, layout, map } = page

test('mute, hide, sleep and auto off are kept across a reload', async () => {
  const saved = new Map()
  const first = await load(saved)
  assert.deepEqual(first.getPipPresence(), DEFAULT_PIP_PRESENCE)
  let told = 0
  first.watchPipPresence(() => { told++ })
  first.updatePipPresence({ muted: true, autoMode: false })
  first.updatePipPresence({ muted: true })
  assert.equal(told, 1, 'told of a change, and only of a change')
  const second = await load(saved)
  assert.deepEqual(second.getPipPresence(), { muted: true, visible: true, asleep: false, autoMode: false })
  second.updatePipPresence({ visible: false, asleep: true })
  const third = await load(saved)
  assert.deepEqual(third.getPipPresence(), { muted: true, visible: false, asleep: true, autoMode: false })
  // Called: out and awake, still as quiet as it was told to be.
  third.rousePip()
  assert.deepEqual((await load(saved)).getPipPresence(), { muted: true, visible: true, asleep: false, autoMode: false })
})

test('a broken or foreign save leaves PIP as on a first visit', async () => {
  for (const junk of ['{', 'null', '[]', '{"muted":"yes","visible":0}']) {
    const { getPipPresence } = await load(new Map([['softlab.pip.presence.v1', junk]]))
    assert.deepEqual(getPipPresence(), DEFAULT_PIP_PRESENCE, junk)
  }
})

test('what each setting stops: talk, acting alone, and how 3D PIP spends its time', () => {
  const at = patch => ({ ...DEFAULT_PIP_PRESENCE, ...patch })
  const rows = [
    [{}, true, true, 'free'],
    [{ muted: true }, false, true, 'free'],
    [{ autoMode: false }, true, false, 'stay'],
    [{ asleep: true }, false, false, 'sleep'],
    [{ visible: false }, false, false, 'away'],
    [{ visible: false, asleep: true }, false, false, 'away'],
  ]
  for (const [patch, talks, acts, routine] of rows) {
    assert.deepEqual([pipMayTalk(at(patch)), pipActsAlone(at(patch)), pipRoutine(at(patch))], [talks, acts, routine], JSON.stringify(patch))
  }
})

test('two lines at most to someone sitting still, and again two once they have moved', () => {
  assert.equal(IDLE_LINES_MAX, 2)
  const budget = new PipIdleBudget(55_000)
  // Active: no limit, nothing counted.
  assert.equal(budget.take(3, 1000, 20_000), 3)
  // Still for a minute: one line, then only one of a chain of three, then none however long it goes on.
  assert.equal(budget.take(1, 1000, 60_000), 1)
  assert.equal(budget.take(3, 1000, 120_000), 1)
  for (let t = 180_000; t < 7_200_000; t += 60_000) assert.equal(budget.take(1, 1000, t), 0)
  assert.equal(budget.left(1000, 7_200_000), 0)
  // The pointer moved.
  assert.equal(budget.take(1, 7_200_000, 7_200_100), 1)
  assert.equal(budget.take(5, 7_200_000, 7_300_000), 2)
  assert.equal(budget.take(1, 7_200_000, 7_400_000), 0)
})

/** 3D PIP on its own map, driven as the room drives it. */
function makePip(seed = 5) {
  const buddy = createDeskBuddy({
    stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
    viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
  })
  const driver = createBuddyDriver(buddy)
  let t = 0
  const run = (seconds, until = () => false, reducedMotion = false) => {
    let left = false
    for (const end = t + seconds; t < end && !until(); t += 1 / 30) {
      driver.frame(t, { running: true, revealed: true, reducedMotion })
      if (!buddy.docked()) left = true
    }
    return left
  }
  return { buddy, run, now: () => driver.now(t) }
}
const eyes = buddy => buddy.object.getObjectByName('pip-eye-l').scale.y

test('auto off: 3D PIP walks home and stays in its dock; the dock still sends it out, and a visit brings it back', () => {
  const { buddy, run, now } = makePip()
  assert.ok(run(60), 'PIP never went for a stroll while free')
  run(120, () => !buddy.docked())
  buddy.setRoutine('stay')
  run(120, () => buddy.docked())
  assert.ok(buddy.docked(), 'PIP never came home')
  assert.equal(run(300), false, 'PIP left its dock by itself')
  assert.equal(buddy.asleep(), false)
  // Asked for something: it goes, then comes home.
  assert.ok(buddy.visit(map.NAP_STOP, now()))
  run(120, () => buddy.standingAt() === map.NAP_STOP)
  assert.equal(buddy.standingAt(), map.NAP_STOP)
  run(120, () => buddy.docked())
  assert.ok(buddy.docked(), 'PIP stayed out after a visit')
  // The dock's switch: out, and it stays where it got to until called.
  assert.equal(buddy.toggleDock(now()), 'leaving')
  run(200)
  assert.equal(buddy.docked(), false)
  assert.equal(buddy.toggleDock(now()), 'returning')
  run(120, () => buddy.docked())
  assert.ok(buddy.docked())
  // Free again: off it goes.
  buddy.setRoutine('free')
  assert.ok(run(60), 'PIP never went out again')
})

test('put to sleep: 3D PIP walks home, shuts its eyes, and neither a hover nor time wakes it; woken, it strolls', () => {
  const { buddy, run, now } = makePip()
  run(120, () => buddy.standingAt() === null)
  buddy.setRoutine('sleep')
  assert.equal(buddy.asleep(), false, 'asleep on its feet')
  buddy.react('hover', now(), 0)
  run(120, () => buddy.asleep())
  assert.ok(buddy.asleep() && buddy.docked(), 'PIP never went to sleep')
  run(3)
  assert.ok(eyes(buddy) < 0.1, `eyes ${eyes(buddy)}`)
  buddy.react('hover', now(), 0)
  assert.equal(run(300), false)
  assert.ok(buddy.asleep() && eyes(buddy) < 0.1)
  buddy.setRoutine('free')
  assert.equal(buddy.asleep(), false)
  assert.ok(run(60), 'PIP never got up')
  // Asleep, and reduced motion: still in its dock with its eyes shut, open once woken.
  const still = makePip()
  still.buddy.setRoutine('sleep')
  still.run(1, undefined, true)
  assert.ok(still.buddy.asleep() && eyes(still.buddy) < 0.1)
  still.buddy.setRoutine('free')
  assert.ok(eyes(still.buddy) > 0.5)
})

test('hidden: 3D PIP is out of sight and stays home; shown again, it is in its dock', () => {
  const { buddy, run } = makePip()
  run(120, () => !buddy.docked())
  buddy.setRoutine('away')
  assert.equal(buddy.object.visible, false)
  assert.ok(buddy.docked())
  assert.equal(run(300), false)
  buddy.setRoutine('free')
  assert.equal(buddy.object.visible, true)
  assert.ok(buddy.docked())
  assert.ok(run(60), 'PIP never went out again')
})
