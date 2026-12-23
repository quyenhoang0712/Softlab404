import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as knock from './src/scene/knockOver';
      export { knockRig, knockRigs, KNOCK_STOPS, KNOCK_STYLES, MUG_TIP } from './src/scene/knockables';
      export { planMischief, STROLL_KNOCK_CHANCE, STROLL_KNOCK_COOLDOWN, COMMAND_KNOCK_WITHIN } from './src/scene/useLabMischief';
      export * as channel from './src/pip/labMischief';
      export { executePipCommand, PIP_SUBCOMMANDS, autocompletePipCommand } from './src/pip/commands/pipCommands';
      export { buildCoffeeMug } from './src/scene/deskObjects';
      export { createDeskBuddy } from './src/scene/deskBuddy';
      export * as layout from './src/scene/workstationLayout';
      export * as map from './src/scene/buddyMap';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const {
  knock, knockRig, knockRigs, KNOCK_STOPS, KNOCK_STYLES, MUG_TIP, planMischief, STROLL_KNOCK_CHANCE, STROLL_KNOCK_COOLDOWN, COMMAND_KNOCK_WITHIN,
  channel, executePipCommand, PIP_SUBCOMMANDS, autocompletePipCommand, buildCoffeeMug, createDeskBuddy, layout, map, T,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const { createKnockOver, KNOCK_FALL, KNOCK_HOLD, KNOCK_RIGHT, KNOCK_RATTLE, fallPose, rightPose } = knock

/** A knock-over that remembers every pose and phase it was given. */
function recorder(hold) {
  const poses = { mug: [], tape: [] }, phases = []
  const k = createKnockOver({
    styles: KNOCK_STYLES,
    apply: (item, pose) => poses[item].push({ ...pose }),
    onPhase: (item, phase) => phases.push(`${item}:${phase}`),
    hold,
  })
  /** Frames at 60 a second from `from` to `to` seconds. */
  const run = (from, to, still = false) => {
    let busy = false
    for (let t = from; t <= to + 1e-9; t += 1 / 60) busy = k.update(t, still)
    return busy
  }
  return { k, poses, phases, run }
}

test('knocked over, it rattles, falls, lies there, then stands itself back up', () => {
  const { k, poses, phases, run } = recorder()
  assert.equal(k.phase('mug'), 'upright')
  assert.equal(k.update(0), false, 'nothing moves while everything stands')
  assert.ok(k.knock('mug', 10))
  assert.equal(k.phase('mug'), 'falling')
  assert.equal(k.knock('mug', 10.1), false, 'a mug on its way over is not knocked again')
  assert.deepEqual(k.down(), ['mug'])

  // The rattle stays on its foot; then over it goes, landing at tip 1 with no bounce through the desk.
  assert.ok(run(10, 10 + KNOCK_RATTLE - 0.02))
  assert.ok(poses.mug.every(p => Math.abs(p.tip) < 0.05 && p.slide === 0), 'the rattle tips it over')
  run(10 + KNOCK_RATTLE, 10 + KNOCK_FALL + 0.05)
  assert.equal(k.phase('mug'), 'down')
  assert.ok(poses.mug.every(p => p.tip <= 1 + 1e-9), 'it falls through the desk')
  assert.deepEqual(poses.mug.at(-1), { tip: 1, slide: 0 })

  // It lies still: no frames asked for, no poses.
  const lying = poses.mug.length
  assert.equal(run(10 + KNOCK_FALL + 0.1, 10 + KNOCK_FALL + KNOCK_HOLD - 0.1), false)
  assert.equal(poses.mug.length, lying)

  // After the hold it stands itself back up, and ends exactly where it stood.
  run(10 + KNOCK_FALL + KNOCK_HOLD, 10 + KNOCK_FALL + KNOCK_HOLD + KNOCK_RIGHT + 0.1)
  assert.equal(k.phase('mug'), 'upright')
  assert.deepEqual(poses.mug.at(-1), { tip: 0, slide: 0 })
  assert.deepEqual(phases, ['mug:falling', 'mug:down', 'mug:righting', 'mug:upright'])
  assert.deepEqual(k.down(), [])
  // The tape never moved.
  assert.equal(poses.tape.length, 0)
})

test('a click or the toast stands it up at once; reduced motion knocks nothing and stands everything up', () => {
  const { k, poses, phases, run } = recorder()
  k.knock('tape', 0)
  run(0, KNOCK_FALL + 0.05)
  assert.equal(k.phase('tape'), 'down')
  // Shoved: it lies flat where it skidded to.
  assert.deepEqual(poses.tape.at(-1), { tip: 0, slide: 1 })
  assert.ok(k.right('tape', 2))
  assert.equal(k.right('tape', 2.01), false, 'already on its way up')
  run(2, 2 + KNOCK_RIGHT + 0.05)
  assert.equal(k.phase('tape'), 'upright')
  assert.deepEqual(poses.tape.at(-1), { tip: 0, slide: 0 })
  assert.equal(k.right('tape', 5), false, 'nothing to stand up')

  // Reduced motion: no knock at all.
  assert.equal(k.knock('mug', 6, true), false)
  assert.equal(k.phase('mug'), 'upright')
  // Turned on while the mug lies there: it stands up in the next frame, without a tween.
  k.knock('mug', 7)
  run(7, 7.8)
  const before = poses.mug.length
  assert.ok(k.update(7.9, true))
  assert.equal(k.phase('mug'), 'upright')
  assert.equal(poses.mug.length, before + 1)
  assert.deepEqual(poses.mug.at(-1), { tip: 0, slide: 0 })
  assert.ok(phases.includes('mug:upright'))
})

test('the poses: continuous, bounded, upright at both ends', () => {
  for (const style of ['topple', 'shove']) {
    let last = fallPose(style, 0)
    assert.deepEqual(last, { tip: 0, slide: 0 })
    for (let s = 0.005; s < KNOCK_FALL; s += 0.005) {
      const p = fallPose(style, s)
      assert.ok(Math.abs(p.tip - last.tip) < 0.12 && Math.abs(p.slide - last.slide) < 0.06, `${style} jumps at ${s.toFixed(3)} s`)
      assert.ok(p.tip >= -0.05 && p.tip <= 1 && p.slide >= 0 && p.slide <= 1)
      last = p
    }
  }
  const from = { tip: 1, slide: 0.4 }
  assert.deepEqual(rightPose(from, 0), from)
  assert.deepEqual(rightPose(from, KNOCK_RIGHT), { tip: 0, slide: 0 })
})

test('the mug tips over its foot onto its side, lip down on the desk, steam hidden; then back exactly as built', () => {
  const { cupGroup, mugGroup, steamHolder } = buildCoffeeMug([0, 0, 0], -0.35)
  cupGroup.updateMatrixWorld(true)
  const home = { p: mugGroup.position.clone(), q: mugGroup.quaternion.clone() }
  const apply = knockRigs({ mug: { cup: cupGroup, mug: mugGroup, steam: steamHolder }, tape: null })
  // Mug and coffee in a group of their own, the coaster stays put; the coffee is the mug's second mesh.
  assert.equal(mugGroup.parent, cupGroup)
  assert.equal(mugGroup.getObjectByName('coffee-surface')?.isMesh, true)

  apply('mug', { tip: 1, slide: 0 })
  cupGroup.updateMatrixWorld(true)
  // Bounds in the coaster's frame (the cup group's: yaw and all).
  const toCup = cupGroup.matrixWorld.clone().invert()
  const box = new T.Box3(), v = new T.Vector3()
  mugGroup.traverse(o => {
    if (!o.isMesh) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(toCup))
  })
  // Down on its side: the lip just touches the desk (y 0), nothing under it, lying along -z.
  assert.ok(box.min.y > -0.003 && box.min.y < 0.003, `lowest ${box.min.y.toFixed(4)}`)
  assert.ok(box.max.y < 0.15, 'it is not lying down')
  assert.ok(box.min.z < -0.15 && box.max.z < 0.07, `z ${box.min.z.toFixed(3)}..${box.max.z.toFixed(3)}`)
  // The handle lies level to the side: nothing of it digs below the desk.
  assert.ok(MUG_TIP > Math.PI / 2 && MUG_TIP < Math.PI / 2 + 0.1)
  assert.equal(steamHolder.visible, false)

  apply('mug', { tip: 0.03, slide: 0 })
  assert.equal(steamHolder.visible, true, 'a rattle hides the steam')
  apply('mug', { tip: 0, slide: 0 })
  assert.ok(mugGroup.position.distanceTo(home.p) < 1e-9 && mugGroup.quaternion.angleTo(home.q) < 1e-6)
})

test('the tape skids 5 cm away from PIP and spins, lifting on its edge, then lies flat where it stopped', () => {
  const parent = new T.Group()
  const tape = new T.Mesh(new T.CylinderGeometry(0.033, 0.033, 0.025, 12))
  tape.position.set(-0.79, 0.75 + 0.0125, 0)
  parent.add(tape)
  const apply = knockRigs({ mug: { cup: new T.Group(), mug: new T.Group(), steam: new T.Group() }, tape })
  apply('tape', { tip: 0.22, slide: 0.5 })
  tape.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(tape, true)
  assert.ok(box.min.y > 0.75 - 1e-3, `it dips into the bench: ${box.min.y.toFixed(4)}`)
  assert.ok(box.max.y > 0.75 + 0.03, 'its edge did not lift')
  apply('tape', { tip: 0, slide: 1 })
  assert.ok(Math.abs(tape.position.z + 0.05) < 1e-9 && Math.abs(tape.position.x + 0.79) < 1e-9 && Math.abs(tape.position.y - 0.7625) < 1e-9)
  assert.ok(Math.abs(new T.Euler().setFromQuaternion(tape.quaternion).y) > 1, 'it did not spin')
})

test('a rig is a pure function of its pose', () => {
  const o = new T.Object3D()
  o.position.set(1, 2, 3)
  const apply = knockRig({ object: o, pivot: new T.Vector3(1, 0, 3.1), axis: new T.Vector3(1, 0, 0), angle: 1.5, slide: new T.Vector3(0.1, 0, 0), spin: 2 })
  apply({ tip: 0.7, slide: 0.3 })
  const a = [o.position.clone(), o.quaternion.clone()]
  apply({ tip: 0.1, slide: 0.9 })
  apply({ tip: 0.7, slide: 0.3 })
  assert.ok(o.position.distanceTo(a[0]) < 1e-9 && o.quaternion.angleTo(a[1]) < 1e-6)
})

test('the plan: a command sends PIP to the item and knocks on arrival; a stroll seldom does', () => {
  const upright = () => true
  const base = { standing: null, previous: null, pending: null, now: 100, lastStroll: -Infinity, roll: 0, upright }
  assert.ok(KNOCK_STOPS.mug >= 0 && KNOCK_STOPS.tape >= 0)
  assert.equal(map.buddyStops[KNOCK_STOPS.mug].zone, 'desk')
  assert.equal(map.buddyStops[KNOCK_STOPS.tape].zone, 'bench')

  // Asked: off to the stop; on the way, waiting; there, the knock; too long, give up.
  assert.deepEqual(planMischief({ ...base, standing: 0, pending: { item: 'mug', until: null } }), { kind: 'go', item: 'mug', stop: KNOCK_STOPS.mug })
  assert.deepEqual(planMischief({ ...base, pending: { item: 'mug', until: 130 } }), { kind: 'idle' })
  assert.deepEqual(planMischief({ ...base, standing: KNOCK_STOPS.mug, pending: { item: 'mug', until: 130 } }), { kind: 'knock', item: 'mug', source: 'command' })
  assert.deepEqual(planMischief({ ...base, standing: KNOCK_STOPS.tape, pending: { item: 'tape', until: null } }), { kind: 'knock', item: 'tape', source: 'command' })
  assert.deepEqual(planMischief({ ...base, now: 131, pending: { item: 'mug', until: 130 } }), { kind: 'give-up' })

  // A stroll: only on arriving by an item that stands, past the cool-down, on a low roll.
  const arrive = { ...base, standing: KNOCK_STOPS.tape, previous: null }
  assert.deepEqual(planMischief({ ...arrive, roll: STROLL_KNOCK_CHANCE / 2 }), { kind: 'knock', item: 'tape', source: 'stroll' })
  assert.equal(planMischief({ ...arrive, roll: STROLL_KNOCK_CHANCE }).kind, 'idle', 'too likely')
  assert.equal(planMischief({ ...arrive, previous: KNOCK_STOPS.tape }).kind, 'idle', 'standing there is no arrival')
  assert.equal(planMischief({ ...arrive, lastStroll: 100 - STROLL_KNOCK_COOLDOWN / 2 }).kind, 'idle', 'too soon after the last')
  assert.equal(planMischief({ ...arrive, upright: () => false }).kind, 'idle', 'already down')
  assert.equal(planMischief({ ...base, standing: 0 }).kind, 'idle', 'nothing to knock at home')
  assert.ok(STROLL_KNOCK_CHANCE <= 0.5 && STROLL_KNOCK_COOLDOWN >= 45, 'mischief, not a rampage')
})

test('PIP finds its way to the stop it is sent to, and says when it stands there', () => {
  const buddy = createDeskBuddy({
    stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
    viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed: 7,
  })
  assert.equal(buddy.standingAt(), 0)
  assert.equal(buddy.visit(-1, 0), false)
  assert.equal(buddy.visit(0, 0), false, 'already home')
  for (const [item, stop] of Object.entries(KNOCK_STOPS)) {
    buddy.rest()
    assert.ok(buddy.visit(stop, 0), item)
    let t = 0, reached = false
    for (; t < 120 && !reached; t += 1 / 30) {
      buddy.update(t)
      reached = buddy.standingAt() === stop
    }
    assert.ok(reached, `${item}: PIP never got to ${map.buddyStops[stop].name}`)
    // From the dock, well within the time 'pip knock' gives it.
    assert.ok(t < COMMAND_KNOCK_WITHIN * 0.75, `${item}: ${t.toFixed(1)} s from the dock`)
    // Its hit box goes along with it.
    assert.ok(buddy.object.getObjectByName('pip-hitbox'), 'no hit box')
  }
})

test("'pip knock' is hidden: it asks the room, which may be away; reduced motion keeps PIP still", () => {
  const lines = args => executePipCommand(args, 'en', {}).map(l => l.text).join(' ')
  // Not in the registry, the autocomplete or the help.
  assert.ok(!PIP_SUBCOMMANDS.some(c => c.startsWith('knock')))
  assert.ok(!autocompletePipCommand?.('kno')?.some?.(c => c.includes('knock')))

  // No room: away.
  assert.equal(channel.requestKnock(), 'away')
  assert.match(lines(['knock']), /join lab/)

  // A room: queued, with the item asked for.
  const asked = [], righted = []
  const detach = channel.attachRoom({ knock: item => asked.push(item), right: item => righted.push(item) })
  try {
    assert.match(lines(['knock']), /tiptoes/)
    assert.match(lines(['knock', 'mug']), /tiptoes/)
    assert.deepEqual(asked, [undefined, 'mug'])
    // Not a knock: anything else after it goes the usual way.
    assert.doesNotMatch(lines(['knock', 'porsche']), /tiptoes/)
    assert.equal(asked.length, 2)

    // What the room reports, the UI hears; the mug's click knows it is down.
    const heard = []
    const unwatch = channel.watchMischief(e => heard.push(e))
    channel.reportMischief({ kind: 'knocked', item: 'mug', source: 'command' })
    assert.ok(channel.isKnocked('mug') && channel.isKnocked() && !channel.isKnocked('tape'))
    channel.requestRight('mug')
    assert.deepEqual(righted, ['mug'])
    channel.reportMischief({ kind: 'righted', item: 'mug' })
    assert.ok(!channel.isKnocked())
    unwatch()
    assert.deepEqual(heard.map(e => e.kind), ['knocked', 'righted'])

    // Reduced motion: nothing asked of the room.
    globalThis.window = { matchMedia: q => ({ matches: q.includes('reduce') }) }
    assert.match(lines(['knock']), /Reduced motion/)
    assert.equal(asked.length, 2)
  } finally {
    delete globalThis.window
    detach()
  }
  assert.equal(channel.requestKnock(), 'away', 'the room let go')
})
