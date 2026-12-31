import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/pip/body/deskBuddy'
      export * from './src/pip/host/macStudio'
      export * from './src/pip/room/macStudioLines'
      export * as map from './src/room3d/scene/buddyMap'
      export * as layout from './src/room3d/scene/workstationLayout'
      export { CHAIR_POSES } from './src/room3d/scene/roomMotion'
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true, write: false, format: 'esm',
})
const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const { createDeskBuddy, map, layout, CHAIR_POSES } = pip

/** PIP and its clock: `run` goes on for `seconds`, or until `until` says so. */
function make(seed) {
  const buddy = createDeskBuddy({
    stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow, isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
  })
  let t = 0
  const run = (seconds, until = () => false) => {
    for (const end = t + seconds; t < end; t += 1 / 20) {
      buddy.update(t)
      if (until(t)) return true
    }
    return false
  }
  return { buddy, run, now: () => t }
}
const inBed = buddy => buddy.asleep() && buddy.docked()
const chair = CHAIR_POSES[0]

/** Everything PIP can be in the middle of. Each gets it going; PIP may refuse, and is then just where it is. */
const BUSY = {
  'on its stroll': () => true,
  'on the turntable': (b, t) => b.interactProp('turntable', t),
  'on the speakers': (b, t) => b.interactProp('speakers', t),
  'on the car': (b, t) => b.interactProp('porsche', t),
  'at the lamp': (b, t) => b.interactProp('lamp', t),
  hiding: (b, t) => b.hideBehind(map.hideSpotFor('plant'), t),
  'on its way out': (b, t) => b.visit(4, t),
  // Only from a stand: it waits for one.
  'in the middle of a move': (b, t, run, now) => run(60, () => b.perform('big_stretch', now())),
  'napping on the chair': (b, t) => b.nap({ seat: () => map.chairSeatAt(chair.x, chair.z, chair.yaw), spot: map.napSpot, length: 60, onSleep: () => {} }, t),
}

for (const [name, start] of Object.entries(BUSY)) {
  test(`${name}, PIP goes to its dock when the room sleeps, stays there, and is up again after`, () => {
    let begun = 0
    for (let i = 0; i < 6; i++) {
      const { buddy, run, now } = make(11 + 97 * i)
      run(4 + i * 7.3)
      if (name.startsWith('napping')) {
        buddy.visit(map.NAP_STOP, now())
        run(120, () => buddy.standingAt() === map.NAP_STOP)
      }
      if (start(buddy, now(), run, now)) begun++
      run([0.05, 0.4, 1.1, 2.6, 5.2, 9][i])
      buddy.setRoomAsleep(true, now())
      const from = `seed ${i}, stop ${buddy.standingAt()}, ${buddy.mood()}, ${buddy.propActivity()}`
      assert.ok(run(120, () => inBed(buddy)), `never got to bed: ${from}`)
      const bed = buddy.object.position.clone()
      // Nothing gets it out.
      assert.equal(buddy.interactProp('speakers', now()), false)
      assert.equal(buddy.visit(4, now()), false)
      buddy.setMusicPlaying(true)
      run(60)
      assert.ok(inBed(buddy), `out of bed by itself: ${from}`)
      assert.ok(buddy.object.position.distanceTo(bed) < 0.01)
      buddy.setMusicPlaying(false)
      buddy.setRoomAsleep(false, now())
      run(4)
      assert.equal(buddy.asleep(), false)
      assert.ok(run(240, () => !buddy.docked()), `never went out again: ${from}`)
      assert.equal(buddy.routine(), 'free')
    }
    assert.ok(begun >= 3, `${name}: only ${begun} of 6 times`)
  })
}

test('from the farthest corner, and as slow as sleepiness makes it, PIP is in bed within the minute', () => {
  for (let stop = 1; stop < map.buddyStops.length; stop++) {
    const { buddy, run, now } = make(stop * 7)
    buddy.visit(stop, now())
    if (!run(120, () => buddy.standingAt() === stop)) continue
    buddy.setRoomAsleep(true, now())
    assert.ok(run(45, () => inBed(buddy)), `${map.buddyStops[stop].name}: not in bed after 45 s`)
  }
})

test('switched on and off again and again, PIP ends as the last press says', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const { buddy, run, now } = make(seed * 31)
    run(seed * 5)
    for (let i = 0; i < 9; i++) {
      buddy.setRoomAsleep(i % 2 === 0, now())
      run(((seed * 7 + i * 13) % 23) / 10)
    }
    assert.ok(run(120, () => inBed(buddy)), `seed ${seed}: not in bed`)
    buddy.setRoomAsleep(false, now())
    buddy.setRoomAsleep(true, now())
    buddy.setRoomAsleep(false, now())
    run(4)
    assert.equal(buddy.asleep(), false, `seed ${seed}`)
    assert.ok(run(240, () => !buddy.docked()), `seed ${seed}: stuck`)
  }
})

test('the visitor’s own wish stands: put to sleep it sleeps on, told to stay it stays, sent away it stays away', () => {
  for (const routine of ['sleep', 'stay', 'away']) {
    const { buddy, run, now } = make(77)
    run(20)
    buddy.setRoutine(routine)
    run(90)
    const seen = buddy.object.visible
    buddy.setRoomAsleep(true, now())
    run(90)
    assert.equal(buddy.object.visible, seen, routine)
    buddy.setRoomAsleep(false, now())
    run(60)
    assert.equal(buddy.routine(), routine)
    assert.equal(buddy.object.visible, seen, routine)
    if (routine !== 'away') assert.ok(buddy.docked(), `${routine}: left its dock`)
    assert.equal(buddy.asleep(), routine === 'sleep', routine)
  }
})

test('with motion reduced it is simply asleep in its dock, and awake again', () => {
  const { buddy, run, now } = make(5)
  run(30)
  buddy.setReducedMotion(true)
  buddy.setRoomAsleep(true, now())
  buddy.update(now() + 0.05)
  assert.ok(inBed(buddy))
  buddy.setRoomAsleep(false, now())
  buddy.update(now() + 0.1)
  assert.equal(buddy.asleep(), false)
})

const EVENTS = [
  { kind: 'out' }, { kind: 'turned', side: 'front' }, { kind: 'turned', side: 'back' }, { kind: 'cv', ready: true }, { kind: 'cv', ready: false },
  ...['hdmi', 'ethernet', 'usb'].flatMap(port => [true, false].map(ready => ({ kind: 'plugged', port, ready }))),
  { kind: 'power', on: true }, { kind: 'power', on: false }, { kind: 'noPower' },
  { kind: 'screen', on: true }, { kind: 'screen', on: false }, { kind: 'room', asleep: true }, { kind: 'room', asleep: false },
]

test('PIP has several short things to say to every event, never one twice in a row, and says when a link or the CV is missing', () => {
  for (const lang of ['vi', 'en']) for (const event of EVENTS) {
    const say = pip.createMacStudioLines()
    const said = Array.from({ length: 12 }, () => say(event, lang, 'warm'))
    assert.ok(new Set(said).size >= 3, JSON.stringify(event))
    said.forEach((line, i) => {
      assert.ok(line.length <= 80, `${line.length}: ${line}`)
      assert.ok(!line.includes('{'), line)
      assert.notEqual(line, said[i - 1])
      if (event.ready === false) assert.match(line, /casablanca\./)
    })
    assert.equal(say(event, lang, null), null, 'muted')
  }
  assert.equal(pip.macStudioLine({ kind: 'back' }, 'vi', 'warm'), null)
})

test('the room’s events reach whoever watches, and whether it sleeps is remembered', () => {
  const heard = []
  const stop = pip.watchMacStudio(event => heard.push(event.kind))
  pip.reportMacStudio({ kind: 'room', asleep: true })
  assert.equal(pip.isRoomAsleep(), true)
  pip.reportMacStudio({ kind: 'back' })
  assert.equal(pip.isRoomAsleep(), true)
  stop()
  pip.reportMacStudio({ kind: 'room', asleep: false })
  assert.equal(pip.isRoomAsleep(), false)
  assert.deepEqual(heard, ['room', 'back'])
})
