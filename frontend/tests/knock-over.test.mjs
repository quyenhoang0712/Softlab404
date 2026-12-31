import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as knock from './src/room3d/scene/props/knockOver';
      export { knockRig, knockRigs, KNOCK_STOPS, KNOCK_STYLES, MUG_TIP, KNOCK_HIDE, KNOCK_REACH, TAPE_ROLL } from './src/room3d/scene/props/knockables';
      export { kaptonStrip } from './src/room3d/scene/props/labGear';
      export { planMischief, STROLL_KNOCK_CHANCE, STROLL_KNOCK_COOLDOWN, COMMAND_KNOCK_WITHIN } from './src/room3d/scene/hooks/useLabMischief';
      export * as channel from './src/pip/room/labMischief';
      export { executePipCommand, PIP_SUBCOMMANDS, autocompletePipCommand } from './src/pip/commands/pipCommands';
      export { buildCoffeeMug, MUG_FALL_TURN } from './src/room3d/scene/props/deskObjects';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as map from './src/room3d/scene/buddyMap';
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
  knock, knockRig, knockRigs, KNOCK_STOPS, KNOCK_STYLES, MUG_TIP, KNOCK_HIDE, KNOCK_REACH, TAPE_ROLL, kaptonStrip, planMischief, STROLL_KNOCK_CHANCE, STROLL_KNOCK_COOLDOWN, COMMAND_KNOCK_WITHIN,
  channel, executePipCommand, PIP_SUBCOMMANDS, autocompletePipCommand, buildCoffeeMug, MUG_FALL_TURN, createDeskBuddy, layout, map, T,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const { createKnockOver, KNOCK_FALL, KNOCK_RIGHT, KNOCK_RATTLE, fallPose, rightPose } = knock

/** A knock-over that remembers every pose and phase it was given. */
function recorder() {
  const poses = { mug: [], tape: [] }, phases = []
  const k = createKnockOver({
    styles: KNOCK_STYLES,
    apply: (item, pose) => poses[item].push({ ...pose }),
    onPhase: (item, phase) => phases.push(`${item}:${phase}`),
  })
  /** Frames at 60 a second from `from` to `to` seconds. */
  const run = (from, to, still = false) => {
    let busy = false
    for (let t = from; t <= to + 1e-9; t += 1 / 60) busy = k.update(t, still)
    return busy
  }
  return { k, poses, phases, run }
}

test('knocked over, it rattles, falls, lies there until it is mended, then stands back up', () => {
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
  assert.deepEqual(poses.mug.at(-1), { tip: 1, slide: 0, spill: 1, splash: -1 }, 'down, the coffee all spilt')

  // It lies still: no frames asked for, no poses.
  const lying = poses.mug.length
  assert.equal(run(10 + KNOCK_FALL + 0.1, 130), false)
  assert.equal(poses.mug.length, lying)

  // Two minutes on it still lies there. Mended, it ends exactly where it stood.
  assert.equal(k.phase('mug'), 'down')
  assert.equal(k.mending('mug', 130), null)
  assert.ok(k.right('mug', 130))
  assert.ok(Math.abs(k.mending('mug', 130 + KNOCK_RIGHT / 2) - 0.5) < 1e-9)
  run(130, 130 + KNOCK_RIGHT + 0.1)
  assert.equal(k.mending('mug', 140), null)
  assert.equal(k.phase('mug'), 'upright')
  assert.deepEqual(poses.mug.at(-1), { tip: 0, slide: 0, spill: 0, splash: -1 })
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
  assert.deepEqual(poses.tape.at(-1), { tip: 0, slide: 1, spill: 0, splash: -1 })
  assert.ok(k.right('tape', 2))
  assert.equal(k.right('tape', 2.01), false, 'already on its way up')
  run(2, 2 + KNOCK_RIGHT + 0.05)
  assert.equal(k.phase('tape'), 'upright')
  assert.deepEqual(poses.tape.at(-1), { tip: 0, slide: 0, spill: 0, splash: -1 })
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
  assert.deepEqual(poses.mug.at(-1), { tip: 0, slide: 0, spill: 0, splash: -1 })
  assert.ok(phases.includes('mug:upright'))
})

test('the poses: continuous, bounded, upright at both ends', () => {
  for (const style of ['topple', 'roll']) {
    let last = fallPose(style, 0)
    assert.deepEqual(last, { tip: 0, slide: 0, spill: 0, splash: -1 })
    let onEdge = 0
    for (let s = 0.005; s < KNOCK_FALL; s += 0.005) {
      const p = fallPose(style, s)
      assert.ok(Math.abs(p.tip - last.tip) < 0.12 && Math.abs(p.slide - last.slide) < 0.06, `${style} jumps at ${s.toFixed(3)} s`)
      // A roll pops up a touch past its edge and wobbles on it.
      assert.ok(p.tip >= -0.05 && p.tip <= (style === 'roll' ? 1.15 : 1) && p.slide >= 0 && p.slide <= 1 && p.spill >= 0 && p.spill <= 1 && p.splash <= 1)
      assert.ok(Math.abs(p.spill - last.spill) < 0.06, `${style}: the puddle jumps at ${s.toFixed(3)} s`)
      if (style === 'roll') {
        assert.ok(p.spill === 0 && p.splash === -1, 'tape does not spill')
        if (p.tip > 0.9) onEdge += 0.005
      }
      last = p
    }
    // The roll rolls on its edge most of the way, then lies flat where it stopped.
    if (style === 'roll') {
      assert.ok(onEdge > 0.8, `on its edge for ${onEdge.toFixed(2)} s`)
      assert.ok(last.tip < 0.02 && last.slide === 1, 'not flat at the end of the fall')
    }
  }
  const from = { tip: 1, slide: 0.4, spill: 1, splash: -1 }
  assert.deepEqual(rightPose(from, 0), from)
  assert.ok(rightPose(from, KNOCK_RIGHT / 2).spill > 0 && rightPose(from, KNOCK_RIGHT / 2).spill < 1, 'the puddle dries as it stands up')
  assert.deepEqual(rightPose(from, KNOCK_RIGHT), { tip: 0, slide: 0, spill: 0, splash: -1 })
})

test('the mug tips over its foot onto its side, lip down on the desk, steam hidden; then back exactly as built', () => {
  const { cupGroup, mugGroup, steamHolder } = buildCoffeeMug([0, 0, 0], -0.35)
  cupGroup.updateMatrixWorld(true)
  const home = { p: mugGroup.position.clone(), q: mugGroup.quaternion.clone() }
  const apply = knockRigs({ mug: { cup: cupGroup, mug: mugGroup, steam: steamHolder }, tape: null })
  // Mug and coffee in a group of their own, the coaster stays put; the coffee is the mug's second mesh.
  assert.equal(mugGroup.parent, cupGroup)
  assert.equal(mugGroup.getObjectByName('coffee-surface')?.isMesh, true)

  apply('mug', { tip: 1, slide: 0, spill: 0, splash: -1 })
  cupGroup.updateMatrixWorld(true)
  // Bounds in the coaster's frame (the cup group's: yaw and all).
  const toCup = cupGroup.matrixWorld.clone().invert()
  const box = new T.Box3(), v = new T.Vector3()
  mugGroup.traverse(o => {
    if (!o.isMesh) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(toCup))
  })
  // Down on its side: the lip just touches the desk (y 0), nothing under it, lying the way it falls.
  assert.ok(box.min.y > -0.003 && box.min.y < 0.003, `lowest ${box.min.y.toFixed(4)}`)
  assert.ok(box.max.y < 0.15, 'it is not lying down')
  const falls = new T.Vector3(-Math.sin(MUG_FALL_TURN), 0, -Math.cos(MUG_FALL_TURN))
  let reach = -Infinity, back = Infinity
  mugGroup.traverse(o => {
    if (!o.isMesh) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const along = v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(toCup).setY(0).dot(falls)
      reach = Math.max(reach, along)
      back = Math.min(back, along)
    }
  })
  assert.ok(reach > 0.15 && back > -0.07, `along its fall ${back.toFixed(3)}..${reach.toFixed(3)}`)
  // The handle lies level to the side: nothing of it digs below the desk.
  assert.ok(MUG_TIP > Math.PI / 2 && MUG_TIP < Math.PI / 2 + 0.1)
  assert.equal(steamHolder.visible, false)

  apply('mug', { tip: 0.03, slide: 0, spill: 0, splash: -1 })
  assert.equal(steamHolder.visible, true, 'a rattle hides the steam')
  apply('mug', { tip: 0, slide: 0, spill: 0, splash: -1 })
  assert.ok(mugGroup.position.distanceTo(home.p) < 1e-9 && mugGroup.quaternion.angleTo(home.q) < 1e-6)
})

test('the tape flips onto its edge and rolls off along the walnut, unspooling a strip from where it lay; flat where it stops; the strip winds back up', () => {
  const parent = new T.Group()
  const tape = new T.Mesh(new T.CylinderGeometry(TAPE_ROLL.radius, TAPE_ROLL.radius, 2 * TAPE_ROLL.half, 12))
  tape.position.set(-0.79, 0.75 + TAPE_ROLL.half, 0)
  const strip = new T.Mesh(kaptonStrip(2 * TAPE_ROLL.half))
  strip.name = 'bench-kapton-strip'
  strip.visible = false
  strip.position.set(-0.79, 0.7504, 0)
  parent.add(tape, strip)
  const apply = knockRigs({ mug: { cup: new T.Group(), mug: new T.Group(), steam: new T.Group() }, tape })
  const bounds = () => {
    parent.updateMatrixWorld(true)
    return new T.Box3().setFromObject(tape, true)
  }
  // Up on its edge, partway: standing on the bench, a roll's height tall, its axis across the way it rolls.
  apply('tape', { tip: 1, slide: 0.5, spill: 0, splash: -1 })
  let box = bounds()
  assert.ok(Math.abs(box.min.y - 0.75) < 2e-3, `on its edge at ${box.min.y.toFixed(4)}`)
  assert.ok(box.max.y - box.min.y > 2 * TAPE_ROLL.radius - 2e-3, 'not up on its edge')
  assert.ok(box.max.x - box.min.x > 2 * TAPE_ROLL.radius - 4e-3 && box.max.z - box.min.z < 2 * TAPE_ROLL.half + 2e-3, 'it rolls the wrong way round')
  assert.ok(Math.abs(tape.position.x - (-0.79 - 0.5 * TAPE_ROLL.distance)) < 1e-9 && Math.abs(tape.position.z) < 1e-9, 'not along the walnut')
  // The strip, from where the tape lay to where the roll touches the bench.
  strip.updateMatrixWorld(true)
  const lay = new T.Box3().setFromObject(strip, true)
  assert.ok(strip.visible && Math.abs(lay.max.x + 0.79) < 2e-3 && Math.abs(lay.min.x - tape.position.x) < 2e-3, `strip ${lay.min.x.toFixed(3)}..${lay.max.x.toFixed(3)}`)
  assert.ok(lay.max.y < 0.752 && lay.min.y >= 0.75, 'the strip is not flat on the bench')
  // Rolled, not slid: its turn about its own axis is what the distance takes.
  const turned = new T.Vector3(1, 0, 0).applyQuaternion(tape.quaternion)
  assert.ok(Math.abs(Math.atan2(turned.y, turned.x)) > 0.5, 'it slid rather than rolled')
  // Flat at the end, all the way along, the strip behind it.
  apply('tape', { tip: 0, slide: 1, spill: 0, splash: -1 })
  box = bounds()
  assert.ok(Math.abs(box.min.y - 0.75) < 1e-3 && box.max.y - box.min.y < 2 * TAPE_ROLL.half + 1e-3, 'not flat where it stopped')
  assert.ok(Math.abs(tape.position.x - (-0.79 - TAPE_ROLL.distance)) < 1e-9)
  assert.ok(Math.abs(strip.scale.x - TAPE_ROLL.distance) < 1e-9)
  // Put back: home as built, the strip wound up out of sight.
  apply('tape', { tip: 0, slide: 0, spill: 0, splash: -1 })
  assert.ok(Math.abs(tape.position.x + 0.79) < 1e-9 && Math.abs(tape.position.y - 0.75 - TAPE_ROLL.half) < 1e-9 && tape.quaternion.angleTo(new T.Quaternion()) < 1e-9)
  assert.equal(strip.visible, false)
})

test('a rig is a pure function of its pose', () => {
  const o = new T.Object3D()
  o.position.set(1, 2, 3)
  const apply = knockRig({ object: o, pivot: new T.Vector3(1, 0, 3.1), axis: new T.Vector3(1, 0, 0), angle: 1.5 })
  apply({ tip: 0.7, slide: 0.3, spill: 0, splash: -1 })
  const a = [o.position.clone(), o.quaternion.clone()]
  apply({ tip: 0.1, slide: 0.9, spill: 0, splash: -1 })
  apply({ tip: 0.7, slide: 0.3, spill: 0, splash: -1 })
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

test('the coffee splashes out as the mug lands and spreads into a puddle away from it, then dries as it stands up', () => {
  const { cupGroup, mugGroup, steamHolder, spill } = buildCoffeeMug([0, 0, 0], -0.35)
  const apply = knockRigs({ mug: { cup: cupGroup, mug: mugGroup, steam: steamHolder, spill }, tape: null })
  const surface = mugGroup.getObjectByName('coffee-surface')
  const puddle = spill.getObjectByName('coffee-puddle')
  const drops = spill.children.filter(o => o.name === 'coffee-drop')
  assert.equal(spill.visible, false, 'spilt before anything happened')
  assert.ok(drops.length >= 5)
  // The same kind of material as the tape's: no new shader when it first shows.
  assert.ok(puddle.material.transparent && puddle.material.side === T.DoubleSide && !puddle.material.map)

  // Walk the whole fall at 60 frames a second.
  let sawDrops = 0, peak = 0
  for (let s = 0; s <= knock.KNOCK_FALL; s += 1 / 60) {
    const pose = fallPose('topple', s)
    apply('mug', pose)
    if (pose.tip < 0.5) assert.equal(surface.visible, true, 'the coffee went before the mug tipped')
    if (pose.splash >= 0) {
      sawDrops++
      for (const d of drops) {
        assert.ok(d.visible && d.position.y >= 0.001, 'a drop under the desk')
        // Out ahead of the mug, the way it fell (-z), not back over the coaster.
        assert.ok(d.position.z <= -0.14, `a drop at z ${d.position.z.toFixed(3)}`)
        peak = Math.max(peak, d.position.y)
      }
    }
  }
  assert.ok(sawDrops > 10, 'no splash')
  assert.ok(peak > 0.04, 'the drops do not fly')
  assert.equal(surface.visible, false, 'the coffee is still in the mug')
  // The drops lie where they landed, flat splatter round the puddle.
  assert.ok(drops.every(d => d.visible && d.position.y < 0.002 && d.scale.y < 0.2 && d.position.z < -0.16), 'drops left in the air')
  // The puddle: spread, glossy, on the desk just above the pad, out past the coaster from the lip.
  spill.updateMatrixWorld(true)
  // In the spill's own frame: laid out along its -z, turned with the mug's fall.
  assert.ok(Math.abs(spill.rotation.y - MUG_FALL_TURN) < 1e-9, 'the spill does not lie the way the mug falls')
  const box = new T.Box3(), at = new T.Vector3(), toSpill = spill.matrixWorld.clone().invert()
  const pos = puddle.geometry.attributes.position
  for (let i = 0; i < pos.count; i++) box.expandByPoint(at.fromBufferAttribute(pos, i).applyMatrix4(puddle.matrixWorld).applyMatrix4(toSpill))
  assert.ok(box.min.y > 0 && box.max.y < 0.003, `the puddle at ${box.min.y.toFixed(4)}`)
  // Out past the lip (the mug lies from z -0.06 to about -0.18), and wider than the mug either side.
  assert.ok(box.max.z < -0.08 && box.min.z < -0.3 && box.min.z > -0.42, `the puddle z ${box.min.z.toFixed(3)}..${box.max.z.toFixed(3)}`)
  assert.ok(box.max.x - box.min.x > 0.16, `the puddle is ${(box.max.x - box.min.x).toFixed(3)} wide`)
  assert.ok(puddle.material.roughness < 0.2 && puddle.material.opacity > 0.8)

  // Standing back up, it dries; once up, the coffee is back in the mug.
  const down = knock.restPose('topple')
  apply('mug', rightPose(down, knock.KNOCK_RIGHT / 2))
  assert.ok(spill.visible && puddle.parent.scale.x < 1)
  apply('mug', rightPose(down, knock.KNOCK_RIGHT))
  assert.equal(spill.visible, false)
  assert.ok(drops.every(d => !d.visible) || !spill.visible)
  assert.equal(surface.visible, true)
})

/** PIP, on its own, at a stop: run `seconds` of frames at 30 a second, calling `each` with the time. */
function pipAt(stopName, seed = 3) {
  const buddy = createDeskBuddy({
    stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
    viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
  })
  const stop = map.buddyStops.findIndex(s => s.name === stopName)
  let t = 0
  const run = (seconds, each = () => {}) => {
    for (const end = t + seconds; t < end; t += 1 / 30) {
      buddy.update(t)
      if (each(t) === false) break
    }
    return t
  }
  buddy.visit(stop, 0)
  run(90, () => buddy.standingAt() !== stop)
  assert.equal(buddy.standingAt(), stop)
  return { buddy, run, stop, now: () => t }
}

test('PIP steps up and swipes the mug over, jumps back, hides its face, glances at you, then runs off and hides until it is safe', () => {
  const { buddy, run, stop } = pipAt('macbook')
  const mugAt = [-3.04, 0.75 + 0.0137, -0.365]
  const start = buddy.object.position.clone()
  const bumps = []
  const moods = new Set()
  assert.ok(buddy.mischief({ target: mugAt, radius: KNOCK_REACH.mug, hide: KNOCK_HIDE, onBump: t => bumps.push(t) }, run(0)))
  assert.equal(buddy.mood(), 'oops')
  const arm = buddy.object.getObjectByName('pip-arm-r'), eye = buddy.object.getObjectByName('pip-eye-l')
  let swung = 0, wide = 1, closest = Infinity, back = 0
  run(8, () => {
    moods.add(buddy.mood())
    const p = buddy.object.position
    const d = Math.hypot(p.x - mugAt[0], p.z - mugAt[2])
    closest = Math.min(closest, d)
    if (bumps.length) back = Math.max(back, d - closest)
    swung = Math.min(swung, arm.rotation.x)
    wide = Math.max(wide, eye.scale.x)
    return buddy.mood() !== 'fleeing'
  })
  // It knocked it once, close enough to touch it, swinging its arm, and jumped back wide-eyed.
  assert.equal(bumps.length, 1)
  assert.ok(closest < KNOCK_REACH.mug + 0.1 && closest > KNOCK_REACH.mug + 0.05, `it touched from ${closest.toFixed(3)} m`)
  assert.ok(Math.hypot(start.x - mugAt[0], start.z - mugAt[2]) - closest > 0.05, 'it did not step up to it')
  assert.ok(swung < -1, 'no swipe')
  assert.ok(back > 0.04, 'it did not jump back')
  assert.ok(wide > 1.3, 'not startled')
  assert.equal(buddy.mood(), 'fleeing')

  // Running (faster than it walks) to its hiding place behind the cart.
  const hide = map.buddyStops[KNOCK_HIDE]
  assert.equal(hide.name, 'behind-cart')
  const ran = run(60, () => buddy.mood() !== 'hiding')
  assert.equal(buddy.mood(), 'hiding')
  assert.equal(buddy.standingAt(), KNOCK_HIDE)
  // Crouched there, peeking, for as long as nobody makes it safe; no stroll meanwhile.
  run(10)
  assert.equal(buddy.mood(), 'hiding')
  assert.equal(buddy.standingAt(), KNOCK_HIDE)
  // Safe again: out it comes and carries on with its day.
  buddy.unhide(run(0))
  assert.equal(buddy.mood(), null)
  let moved = false
  run(15, () => { moved = buddy.standingAt() !== KNOCK_HIDE; return !moved })
  assert.ok(moved, 'PIP stays put after hiding')
  assert.ok(stop >= 0 && ran > 0)
})

test('PIP hurries: running off to hide beats its walking pace', () => {
  const { buddy, run } = pipAt('bench-solder')
  const tapeAt = [-1.29, 0.7625, 0.17]
  let bumpedAt = null, fled = null
  buddy.mischief({ target: tapeAt, radius: KNOCK_REACH.tape, hide: KNOCK_HIDE, onBump: t => { bumpedAt = t } }, run(0))
  run(10, t => { if (buddy.mood() === 'fleeing') { fled = t; return false } })
  assert.ok(bumpedAt !== null && fled !== null)
  const hidden = run(60, () => buddy.mood() !== 'hiding')
  const running = hidden - fled
  // The same trip walked.
  const { buddy: walker, run: walk } = pipAt('bench-solder', 4)
  walker.visit(KNOCK_HIDE, walk(0))
  const w0 = walk(0)
  const walked = walk(90, () => walker.standingAt() !== KNOCK_HIDE) - w0
  assert.ok(running < walked * 0.7, `ran ${running.toFixed(1)} s, walks ${walked.toFixed(1)} s`)
})

test('a hover before the swipe calls the mischief off; the dock, a visit or reduced motion drop it; PIP never gets stuck', () => {
  for (const interrupt of ['hover', 'dock', 'visit', 'rest']) {
    const { buddy, run } = pipAt('macbook')
    const bumps = []
    buddy.mischief({ target: [-3.04, 0.7637, -0.365], radius: KNOCK_REACH.mug, hide: KNOCK_HIDE, onBump: t => bumps.push(t) }, run(0))
    const t = run(0.1)
    if (interrupt === 'hover') buddy.react('hover', t)
    if (interrupt === 'dock') buddy.toggleDock(t)
    if (interrupt === 'visit') buddy.visit(KNOCK_STOPS.tape, t)
    if (interrupt === 'rest') buddy.rest()
    assert.equal(buddy.mood(), null, interrupt)
    run(5)
    assert.equal(bumps.length, 0, `${interrupt}: it knocked it anyway`)
    // And it gets on with its day.
    const was = buddy.standingAt()
    let moved = false
    run(40, () => { moved = buddy.standingAt() !== was; return !moved })
    assert.ok(moved, `${interrupt}: PIP stands there for good`)
  }
})

