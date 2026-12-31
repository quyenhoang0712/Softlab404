import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { planAntic, NAP_CHANCE, ZAP_CHANCE, ANTIC_COOLDOWN, MISCHIEF_GAP, NAP_LENGTH } from './src/room3d/scene/hooks/useLabMischief';
      export { CHAIR_POSES } from './src/room3d/scene/roomMotion';
      export * as channel from './src/pip/room/labMischief';
      export { executePipCommand, PIP_SUBCOMMANDS, autocompletePipCommand } from './src/pip/commands/pipCommands';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as map from './src/room3d/scene/buddyMap';
      export * as arch from './src/room3d/scene/architecture';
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
  createDeskBuddy, planAntic, NAP_CHANCE, ZAP_CHANCE, ANTIC_COOLDOWN, MISCHIEF_GAP, NAP_LENGTH, CHAIR_POSES,
  channel, executePipCommand, PIP_SUBCOMMANDS, autocompletePipCommand, layout, map, arch, T,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

/** PIP, on its own, at a stop: run `seconds` of frames at 30 a second, calling `each` with the time (false stops). */
function pipAt(stop, seed = 5) {
  const buddy = createDeskBuddy({
    stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
    viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
  })
  let t = 0
  const run = (seconds, each = () => {}) => {
    for (const end = t + seconds; t < end; t += 1 / 30) {
      buddy.update(t)
      if (each(t) === false) break
    }
    return t
  }
  buddy.visit(stop, 0)
  run(120, () => buddy.standingAt() !== stop)
  assert.equal(buddy.standingAt(), stop, `PIP never got to ${map.buddyStops[stop].name}`)
  return { buddy, run }
}

const part = (buddy, name) => buddy.object.getObjectByName(`pip-${name}`)
const fxPart = (buddy, name) => buddy.fx.getObjectByName(name)
const shown = buddy => {
  const on = []
  buddy.fx.traverse(o => { if (o !== buddy.fx && o.visible) on.push(o.name) })
  return on
}
/** A chair that can be moved, as the room moves it: its seat follows. */
function chair(pose = CHAIR_POSES[0]) {
  const at = { ...pose }
  return { at, seat: () => map.chairSeatAt(at.x, at.z, at.yaw) }
}
const near = (a, b, eps) => Math.abs(a - b) < eps

test('a nap: up beside the chair (never over its back), onto the seat, a yawn, asleep on its back with Zzz; then a stretch, down and back to its stop', () => {
  const { buddy, run } = pipAt(map.NAP_STOP)
  const home = buddy.object.position.clone()
  const c = chair()
  const slept = []
  assert.ok(buddy.nap({ seat: c.seat, spot: map.napSpot, length: 6, onSleep: t => slept.push(t) }, run(0)))
  assert.equal(buddy.mood(), 'napping')
  assert.equal(buddy.asleep(), false, 'asleep on its feet')
  assert.equal(buddy.standingAt(), null, 'off its stop')
  const seat = c.seat()
  const forward = new T.Vector3(Math.sin(seat.yaw), 0, Math.cos(seat.yaw))
  const frame = part(buddy, 'body'), eye = part(buddy, 'eye-l')
  let takeoff = null, onSeat = 0, lowest = Infinity, asleep = 0, zzz = false, yawned = false
  run(40, t => {
    const p = buddy.object.position
    const fromChair = Math.hypot(p.x - c.at.x, p.z - c.at.z)
    if (p.y < 0.05) {
      // On the floor it keeps off the chair's base.
      lowest = Math.min(lowest, fromChair)
      if (!onSeat) takeoff = p.clone()
    }
    if (near(p.y, seat.at[1], 1e-6) && near(p.x, seat.at[0], 1e-6) && near(p.z, seat.at[2], 1e-6)) onSeat += 1 / 30
    if (part(buddy, 'arm-r').rotation.x < -2.3 && !slept.length) yawned = true
    if (slept.length && t < slept[0] + 5.9 && frame.rotation.x < -1.5) {
      asleep += 1 / 30
      assert.equal(buddy.asleep(), true)
      assert.ok(eye.scale.y < 0.1, 'asleep with its eyes open')
      zzz ||= shown(buddy).some(n => n.startsWith('pip-zzz'))
    }
    return buddy.mood() === 'napping'
  })
  assert.ok(lowest > 0.38, `walked into the chair's base: ${lowest.toFixed(3)} m from its middle`)
  assert.equal(buddy.asleep(), false, 'still asleep back on its feet')
  // It jumped from beside the seat (the side nearer its stop is open floor here), never over the back.
  const side = new T.Vector3(takeoff.x - seat.at[0], 0, takeoff.z - seat.at[2])
  assert.ok(Math.abs(side.dot(forward)) < 0.05, `jumped from ${side.dot(forward).toFixed(3)} m ahead of the seat`)
  assert.ok(Math.abs(side.length() - map.NAP_REACH) < 0.01)
  assert.equal(slept.length, 1, 'fell asleep once')
  assert.ok(onSeat > 6, `on the seat ${onSeat.toFixed(1)} s`)
  assert.ok(asleep > 5, `asleep on its back ${asleep.toFixed(1)} s`)
  assert.ok(yawned, 'no yawn')
  assert.ok(zzz, 'no Zzz')
  // Back where it set out from, standing as ever, nothing left showing; on about its day.
  assert.equal(buddy.mood(), null)
  assert.equal(buddy.standingAt(), map.NAP_STOP)
  assert.ok(buddy.object.position.distanceTo(home) < 1e-9)
  assert.ok(frame.rotation.x === 0 && frame.rotation.z === 0 && frame.position.length() === 0)
  assert.deepEqual(shown(buddy), [])
  let moved = false
  run(20, () => { moved = buddy.standingAt() !== map.NAP_STOP; return !moved })
  assert.ok(moved, 'PIP stays put after its nap')
})

test('asleep on the chair as it is moved: PIP rides it, wakes with a start, and gets down once it stands still', () => {
  const { buddy, run } = pipAt(map.NAP_STOP)
  const c = chair()
  let asleep = false
  buddy.nap({ seat: c.seat, spot: map.napSpot, length: 60, onSleep: () => { asleep = true } }, run(0))
  run(30, () => !asleep)
  assert.ok(asleep)
  run(1)
  // The chair turns round to the bench over 0.9 s, as a click on it does.
  const from = { ...c.at }, to = CHAIR_POSES[2]
  let rode = 0, slid = 0, startled = false
  const t0 = run(0)
  run(2, t => {
    // Where the seat was as PIP took its frame: PIP on it (or, once it has jumped, well off it).
    const seat = c.seat().at, p = buddy.object.position
    const off = Math.hypot(p.x - seat[0], p.y - seat[1], p.z - seat[2])
    if (off < 1e-6) rode++
    else if (p.y > 0.3) slid++
    startled ||= part(buddy, 'eye-l').scale.x > 1.3
    const k = Math.min(1, (t - t0) / 0.9)
    c.at.x = from.x + (to.x - from.x) * k
    c.at.z = from.z + (to.z - from.z) * k
    c.at.yaw = from.yaw + (to.yaw - from.yaw) * k
  })
  // On the seat all the while it moved (a startled hop apart); down only once it stood still.
  assert.ok(rode >= 12 && slid < 40, `on the seat ${rode} frames`)
  assert.ok(startled, 'no start')
  run(20, () => buddy.mood() === 'napping')
  assert.equal(buddy.mood(), null)
  assert.equal(buddy.standingAt(), map.NAP_STOP)
})

test('a hover lets PIP sleep; a click, or the toast, wakes it; the dock calls it home once it is down', () => {
  const { buddy, run } = pipAt(map.NAP_STOP)
  const c = chair()
  let asleep = false
  buddy.nap({ seat: c.seat, spot: map.napSpot, length: 60, onSleep: () => { asleep = true } }, run(0))
  run(30, () => !asleep)
  run(0.5)
  buddy.react('hover', run(0), 0)
  buddy.attend(run(0), 0)
  run(2)
  assert.ok(part(buddy, 'body').rotation.x < -1.5, 'a hover woke it')
  buddy.react('click', run(0))
  run(1)
  assert.ok(part(buddy, 'body').rotation.x > -0.2, 'a click did not wake it')
  run(20, () => buddy.mood() === 'napping')
  assert.equal(buddy.standingAt(), map.NAP_STOP)

  // Asleep again, the dock's switch: awake, down, and home.
  asleep = false
  buddy.nap({ seat: c.seat, spot: map.napSpot, length: 60, onSleep: () => { asleep = true } }, run(0))
  run(30, () => !asleep)
  assert.equal(buddy.toggleDock(run(0)), 'returning')
  assert.equal(buddy.status(), 'returning')
  run(120, () => !buddy.docked())
  assert.ok(buddy.docked(), 'never got home')

  // Rest (reduced motion, the reconstruction): home at once, lying down no more, nothing showing.
  const { buddy: other, run: go } = pipAt(map.NAP_STOP, 9)
  let down = false
  other.nap({ seat: c.seat, spot: map.napSpot, length: 60, onSleep: () => { down = true } }, go(0))
  go(30, () => !down)
  other.rest()
  assert.ok(other.docked() && other.mood() === null)
  assert.equal(part(other, 'body').rotation.x, 0)
  assert.deepEqual(shown(other), [])
})

test('the shock: up at the scope, a leap to the shelf, a jolt (lit up, arcs, sparks), flung off onto its back on the desk, smoking; up, and back', () => {
  const zap = map.BUDDY_ZAP
  const { buddy, run } = pipAt(zap.stop)
  const zaps = []
  assert.ok(buddy.zap({ ...zap, onZap: t => zaps.push(t) }, run(0)))
  assert.equal(buddy.mood(), 'zapped')
  const frame = part(buddy, 'body'), glow = part(buddy, 'zap-glow')
  let hung = false, glowed = false, arcs = false, sparks = false, flat = 0, smoke = false, lowest = Infinity, looked = false
  let landedAt = null
  run(30, () => {
    const p = buddy.object.position
    if (near(p.x, zap.grab[0], 0.006) && near(p.y, zap.grab[1], 0.006) && near(p.z, zap.grab[2], 0.006)) hung = true
    looked ||= part(buddy, 'torso').rotation.x < -0.3
    if (zaps.length) {
      glowed ||= glow.visible
      arcs ||= fxPart(buddy, 'pip-arcs').visible
      sparks ||= fxPart(buddy, 'pip-sparks').visible
    }
    if (frame.rotation.x < -1.5 && p.y < layout.deskHeight + 0.005) {
      flat += 1 / 30
      landedAt ??= p.clone()
      smoke ||= shown(buddy).some(n => n.startsWith('pip-smoke'))
    }
    // From its stop to the shelf and back it is on the desk, or in the air above it: never off it.
    lowest = Math.min(lowest, p.y)
    return buddy.mood() === 'zapped'
  })
  assert.ok(looked, 'it never looked up at the scope')
  assert.ok(hung, 'it never caught the shelf')
  assert.equal(zaps.length, 1, 'shocked once')
  assert.ok(glowed && arcs && sparks, `no shock to see: glow ${glowed}, arcs ${arcs}, sparks ${sparks}`)
  assert.ok(flat > 2, `on its back ${flat.toFixed(1)} s`)
  assert.ok(landedAt && Math.hypot(landedAt.x - zap.land[0], landedAt.z - zap.land[2]) < 0.01 && near(landedAt.y, zap.land[1], 0.01), 'it came down somewhere else')
  assert.ok(smoke, 'no smoke')
  assert.ok(lowest > layout.deskHeight - 1e-3, `it fell off the desk: ${lowest.toFixed(3)}`)
  assert.equal(buddy.mood(), null)
  assert.equal(buddy.standingAt(), zap.stop)
  assert.equal(frame.rotation.x, 0)
  assert.equal(glow.visible, false)
  assert.deepEqual(shown(buddy), [])
})

test('the shock is laid out true: from the desk, clear of the dock, hands on the shelf edge by the live jack, its front off the shelf', () => {
  const zap = map.BUDDY_ZAP
  const { buddy, run } = pipAt(zap.stop)
  // Spot and landing: on the CV desk's top, clear of everything on it (PIP's middle a body's half-depth off).
  for (const at of [zap.spot, zap.land]) {
    assert.equal(map.surfaceBelow(at[0], at[2], 1), layout.deskHeight)
    for (const f of map.topObstacles) {
      if (f.circle) assert.ok(Math.hypot(at[0] - f.circle.x, at[2] - f.circle.z) > f.circle.r + 0.07, `${f.name} in the way`)
      else if (f.rect) assert.ok(at[0] < f.rect.x0 - 0.07 || at[0] > f.rect.x1 + 0.07 || at[2] < f.rect.z0 - 0.07 || at[2] > f.rect.z1 + 0.07, `${f.name} in the way`)
      else {
        const [u, v] = map.inBox(f.box, at[0], at[2])
        assert.ok(Math.abs(u) > f.box.hw + 0.07 || Math.abs(v) > f.box.hd + 0.07, `${f.name} in the way`)
      }
    }
  }
  // Hanging on: hands at the shelf's top, by its front edge, a few centimetres from the jack; its
  // body in front of the shelf, not in it.
  const edge = arch.wallRack.face + arch.wallRack.shelf.depth
  let checked = false
  buddy.zap(zap, run(0))
  run(20, () => {
    const p = buddy.object.position
    if (!(near(p.x, zap.grab[0], 1e-6) && near(p.z, zap.grab[2], 1e-6))) return
    buddy.object.updateWorldMatrix(true, true)
    for (const name of ['arm-l', 'arm-r']) {
      const hand = part(buddy, name).localToWorld(new T.Vector3(0, -15, 0))
      assert.ok(Math.abs(hand.y - arch.wallRack.shelf.top) < 0.03, `${name} at ${hand.y.toFixed(3)}`)
      assert.ok(Math.abs(hand.z - edge) < 0.06, `${name} ${(hand.z - edge).toFixed(3)} m off the edge`)
      assert.ok(hand.distanceTo(new T.Vector3(...zap.contact)) < 0.15, `${name} far from the jack`)
    }
    // The shell itself (its arms reach over the edge, as they should).
    const box = new T.Box3()
    for (const o of part(buddy, 'torso').children) if (o.isMesh && o.name !== 'pip-zap-glow') box.expandByObject(o, true)
    assert.ok(!box.isEmpty() && box.min.z > edge - 0.002, `into the shelf by ${(edge - box.min.z).toFixed(3)} m`)
    checked = true
    return false
  })
  assert.ok(checked, 'never hung on the shelf')
  // The jack it touches is the blue probe's, on the scope's face.
  assert.ok(near(zap.contact[1], arch.wallRack.shelf.top + arch.wallRack.scope.jackY, 1e-9))
  assert.ok(near(zap.contact[0], arch.wallRack.x + arch.wallRack.scope.x + arch.wallRack.scope.jacks[1], 1e-9))
})

test('where PIP jumps onto the chair, wherever it stands and whichever stop PIP comes from: open floor, never behind the back, a straight walk', () => {
  for (const pose of CHAIR_POSES) {
    const seat = map.chairSeatAt(pose.x, pose.z, pose.yaw)
    const forward = [Math.sin(seat.yaw), Math.cos(seat.yaw)]
    // The seat: on the cushion, ahead of the back.
    assert.ok(near(seat.at[1], 0.4425, 1e-9))
    // From where 'pip nap' sends it, always; from the other stops by the chair, mostly (where there
    // is no clear way, PIP does not nap from there).
    assert.ok(map.napSpot(seat, map.buddyStops[map.NAP_STOP].at), `'pip nap' cannot get up, the chair at ${pose.x}, ${pose.z}`)
    assert.ok(map.NAP_STOPS.filter(stop => map.napSpot(seat, map.buddyStops[stop].at)).length >= 3)
    for (const stop of map.NAP_STOPS) {
      const from = map.buddyStops[stop].at
      const spot = map.napSpot(seat, from)
      if (!spot) continue
      const [x, y, z] = spot
      const where = `${map.buddyStops[stop].name} → ${x.toFixed(2)}, ${z.toFixed(2)} (chair at ${pose.x}, ${pose.z})`
      // On the open floor (under nothing: not the desk, not the bench), off the chair's base.
      assert.ok(y < 0.05 && map.surfaceBelow(x, z) < 0.05, `not open floor: ${where}`)
      assert.ok(Math.hypot(x - pose.x, z - pose.z) > 0.38, `on the base: ${where}`)
      // Beside or ahead of the seat, never behind it.
      assert.ok((x - seat.at[0]) * forward[0] + (z - seat.at[2]) * forward[1] > -0.01, `behind the chair: ${where}`)
      assert.ok(Math.abs(Math.hypot(x - seat.at[0], z - seat.at[2]) - map.NAP_REACH) < 1e-9)
      // The walk there from the stop: clear of the base and of what stands on the floor.
      for (let i = 0; i <= 50; i++) {
        const px = from[0] + ((x - from[0]) * i) / 50, pz = from[2] + ((z - from[2]) * i) / 50
        assert.ok(Math.hypot(px - pose.x, pz - pose.z) > 0.37, `walks over the base: ${where}`)
        for (const f of map.floorObstacles) {
          if (f.name === 'chair' || !f.rect) continue
          assert.ok(px < f.rect.x0 || px > f.rect.x1 || pz < f.rect.z0 || pz > f.rect.z1, `walks into ${f.name}: ${where}`)
        }
      }
    }
  }
})

test('on a stroll: now and then a nap by the chair, or a go at the scope from the desk; never two bits of mischief close together', () => {
  const last = { nap: -Infinity, zap: -Infinity, any: -Infinity }
  const base = { previous: null, now: 1000, last, roll: 0 }
  assert.equal(planAntic({ ...base, standing: map.BUDDY_ZAP.stop }), 'zap')
  for (const stop of map.NAP_STOPS) assert.equal(planAntic({ ...base, standing: stop }), 'nap')
  assert.equal(planAntic({ ...base, standing: map.NAP_STOP, roll: NAP_CHANCE }), null, 'the dice said no')
  assert.equal(planAntic({ ...base, standing: map.BUDDY_ZAP.stop, roll: ZAP_CHANCE }), null)
  assert.equal(planAntic({ ...base, standing: map.NAP_STOP, previous: map.NAP_STOP }), null, 'standing there is no arrival')
  assert.equal(planAntic({ ...base, standing: null }), null)
  assert.equal(planAntic({ ...base, standing: 0 }), null, 'nothing at home')
  assert.equal(planAntic({ ...base, standing: map.NAP_STOP, last: { ...last, nap: 1000 - ANTIC_COOLDOWN / 2 } }), null, 'napped not long ago')
  assert.equal(planAntic({ ...base, standing: map.BUDDY_ZAP.stop, last: { ...last, any: 1000 - MISCHIEF_GAP / 2 } }), null, 'just knocked something')
  assert.ok(NAP_CHANCE <= 0.5 && ZAP_CHANCE <= 0.5 && ANTIC_COOLDOWN >= 120 && NAP_LENGTH >= 15)
})

test("'pip nap' and 'pip zap' are hidden: they ask the room, which may be away; reduced motion keeps PIP still", () => {
  const lines = args => executePipCommand(args, 'en', {}).map(l => l.text).join(' ')
  for (const word of ['nap', 'zap']) {
    assert.ok(!PIP_SUBCOMMANDS.some(c => c.startsWith(word)))
    assert.ok(!(autocompletePipCommand?.(word.slice(0, 2)) ?? []).some?.(c => c.includes(word)))
    assert.match(lines([word]), /join lab/)
  }
  const asked = [], long = [], woken = []
  const detach = channel.attachRoom({ knock: () => {}, right: () => {}, antic: (kind, untilWoken) => { asked.push(kind); long.push(untilWoken) }, wake: () => woken.push(1) })
  const events = []
  const unwatch = channel.watchMischief(e => events.push(e))
  try {
    assert.match(lines(['nap']), /chair/)
    assert.match(lines(['zap']), /oscilloscope/)
    assert.deepEqual(asked, ['nap', 'zap'])
    // Low on battery, PIP sleeps until it is woken (full).
    channel.requestAntic('nap', true)
    assert.deepEqual(long, [false, false, true])
    channel.requestWake()
    assert.equal(woken.length, 1)
    // What PIP got up to goes to the room's UI, and knocks nothing over.
    channel.reportMischief({ kind: 'antic', antic: 'zap', source: 'command' })
    assert.equal(events.at(-1).antic, 'zap')
    assert.equal(channel.isKnocked(), false)
    globalThis.window = { matchMedia: q => ({ matches: q.includes('reduce') }) }
    assert.equal(channel.requestAntic('nap'), 'still')
    assert.match(lines(['zap']), /Reduced motion/)
  } finally {
    delete globalThis.window
    unwatch()
    detach()
  }
})

test('Finding 5: BuddyNap fires onWake exactly once on natural nap end and on explicit wake(), and never if woken before sleeping', () => {
  // 1) Natural end
  const { buddy: b1, run: run1 } = pipAt(map.NAP_STOP)
  const c1 = chair()
  let slept1 = 0
  let woke1 = 0
  assert.ok(b1.nap({ seat: c1.seat, spot: map.napSpot, length: 3, onSleep: () => { slept1 += 1 }, onWake: () => { woke1 += 1 } }, run1(0)))
  run1(30, () => b1.mood() === 'napping')
  assert.equal(slept1, 1)
  assert.equal(woke1, 1, 'onWake must fire once when nap ends by itself')

  // 2) Explicit Wake button (indefinite nap)
  const { buddy: b2, run: run2 } = pipAt(map.NAP_STOP)
  const c2 = chair()
  let slept2 = 0
  let woke2 = 0
  assert.ok(b2.nap({ seat: c2.seat, spot: map.napSpot, length: Infinity, onSleep: () => { slept2 += 1 }, onWake: () => { woke2 += 1 } }, run2(0)))
  run2(15, () => slept2 === 0)
  assert.equal(slept2, 1)
  assert.equal(woke2, 0)
  const wakeAt = run2(0)
  b2.wake(wakeAt)
  b2.wake(wakeAt + 0.1)
  run2(20, () => b2.mood() === 'napping')
  assert.equal(woke2, 1, 'onWake must fire exactly once when woken by Wake')
})
