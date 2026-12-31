import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as channel from './src/pip/room/labMischief';
      export { propsToPlay } from './src/room3d/scene/hooks/useLabMischief';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const { createDeskBuddy, map, layout, channel, propsToPlay } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
)

const make = (seed = 23) => createDeskBuddy({
  stops: map.buddyStops,
  paths: map.buddyPaths,
  surfaceBelow: map.surfaceBelow,
  isWalkClear: map.isWalkClear,
  viewYaw: map.buddyViewYaw,
  height: layout.buddyHeight,
  dock: { reach: layout.buddyDockReach },
  seed,
})

test('all 6 room props have dedicated reactions with distinct 3D animations and clean completion', () => {
  assert.deepEqual([...map.BUDDY_PROP_KINDS], ['turntable', 'speakers', 'lamp', 'plant', 'porsche', 'guitar'])

  // 1. Turntable: hops onto platter and spins around continuously, then dismounts cleanly
  {
    const b = make(1)
    let started = false
    assert.equal(b.interactProp('turntable', 0, { onStart: () => { started = true } }), true)
    assert.equal(b.propActivity(), 'turntable')
    let t = 0
    let yawDelta = 0
    let prevYaw = b.object.rotation.y
    let onPerch = false
    const perch = map.BUDDY_PROPS.turntable.perch
    for (; t < 110 && b.propActivity() === 'turntable'; t += 1 / 30) {
      b.update(t)
      if (Math.hypot(b.object.position.x - perch[0], b.object.position.z - perch[2]) < 0.02) {
        onPerch = true
        yawDelta += Math.abs(Math.atan2(Math.sin(b.object.rotation.y - prevYaw), Math.cos(b.object.rotation.y - prevYaw)))
      }
      prevYaw = b.object.rotation.y
    }
    assert.equal(started, true, 'turntable onStart should fire')
    assert.equal(onPerch, true, 'PIP should sit on the turntable platter')
    assert.ok(yawDelta > 4, `PIP should spin on the turntable (yawDelta=${yawDelta.toFixed(2)})`)
    assert.equal(b.propActivity(), null, 'turntable interaction should finish cleanly')
    assert.equal(b.standingAt(), map.BUDDY_PROPS.turntable.stop)
  }

  // 2. Speakers: bounces rhythmically to the beat with swinging arms
  {
    const b = make(2)
    let started = false
    assert.equal(b.interactProp('speakers', 0, { onStart: () => { started = true } }), true)
    let t = 0
    let maxBounce = 0
    let maxRoll = 0
    const torso = b.object.getObjectByName('pip-torso')
    for (; t < 60 && b.propActivity() === 'speakers'; t += 1 / 30) {
      b.update(t)
      if (started) {
        maxBounce = Math.max(maxBounce, b.object.position.y - map.buddyStops[map.BUDDY_PROPS.speakers.stop].at[1])
        maxRoll = Math.max(maxRoll, Math.abs(torso.rotation.z))
      }
    }
    assert.equal(started, true)
    assert.ok(maxBounce > 0.01, `PIP should bounce to speakers (maxBounce=${maxBounce.toFixed(4)})`)
    assert.ok(maxRoll > 0.14, `PIP should sway to speakers (maxRoll=${maxRoll.toFixed(3)})`)
    assert.equal(b.propActivity(), null)
  }

  // 3. Lamp: nods off warmly beside the lamp with sleepy drooping eyes and Zzz
  {
    const b = make(3)
    let started = false
    assert.equal(b.interactProp('lamp', 0, { onStart: () => { started = true } }), true)
    let t = 0
    let maxPitch = 0
    let minEye = 1
    let sawZzz = false
    const torso = b.object.getObjectByName('pip-torso')
    const eyeL = b.object.getObjectByName('pip-eye-l')
    for (; t < 80 && b.propActivity() === 'lamp'; t += 1 / 30) {
      b.update(t)
      if (started) {
        maxPitch = Math.max(maxPitch, torso.rotation.x)
        minEye = Math.min(minEye, eyeL.scale.y)
        b.fx.traverse(o => { if (o.name.startsWith('pip-zzz') && o.visible) sawZzz = true })
      }
    }
    assert.equal(started, true)
    assert.ok(maxPitch > 0.3, `PIP should nod head forward when dozing by lamp (maxPitch=${maxPitch.toFixed(2)})`)
    assert.ok(minEye < 0.2, `PIP eyes should droop while nodding off (minEye=${minEye.toFixed(2)})`)
    assert.equal(sawZzz, true, 'Zzz particles should appear while dozing by the lamp')
    assert.equal(b.propActivity(), null)
  }

  // 4. Plant: ducks behind the snake plant and peeks out
  {
    const b = make(4)
    let started = false
    assert.equal(b.interactProp('plant', 0, { onStart: () => { started = true } }), true)
    let t = 0
    for (; t < 60 && b.mood() !== 'hiding'; t += 1 / 30) b.update(t)
    assert.equal(started, true)
    assert.equal(b.mood(), 'hiding')
    assert.equal(b.hidingSpot(), 'plant')
    assert.equal(b.propActivity(), 'plant')
    b.unhide(t)
    for (let s = 0; s < 15 && b.mood() !== null; s += 1 / 30) {
      t += 1 / 30
      b.update(t)
    }
    assert.equal(b.mood(), null)
  }

  // 5. Porsche: hops onto the Porsche 911 and steers side-to-side in racing lean
  {
    const b = make(5)
    let started = false
    assert.equal(b.interactProp('porsche', 0, { onStart: () => { started = true } }), true)
    let t = 0
    let onCar = false
    let steerSpan = 0
    let minRoll = Infinity
    let maxRoll = -Infinity
    const torso = b.object.getObjectByName('pip-torso')
    const perch = map.BUDDY_PROPS.porsche.perch
    for (; t < 120 && b.propActivity() === 'porsche'; t += 1 / 30) {
      b.update(t)
      if (Math.hypot(b.object.position.x - perch[0], b.object.position.z - perch[2]) < 0.02) {
        onCar = true
        minRoll = Math.min(minRoll, torso.rotation.z)
        maxRoll = Math.max(maxRoll, torso.rotation.z)
        steerSpan = maxRoll - minRoll
      }
    }
    assert.equal(started, true)
    assert.equal(onCar, true, 'PIP should perch on the Porsche 911')
    assert.ok(steerSpan > 0.3, `PIP should steer side to side (span=${steerSpan.toFixed(2)})`)
    assert.equal(b.propActivity(), null)
    assert.equal(b.standingAt(), map.BUDDY_PROPS.porsche.stop)
  }

  // 6. Guitar: immediate startle hop + wide eyes from anywhere in the room
  {
    const b = make(6)
    b.visit(2, 0)
    for (let t = 0; t <= 6; t += 1 / 30) b.update(t)
    const baseY = b.object.position.y
    let started = false
    assert.equal(b.interactProp('guitar', 6.1, { onStart: () => { started = true } }), true)
    const eyeL = b.object.getObjectByName('pip-eye-l')
    let maxLift = 0
    let maxWide = 0
    for (let t = 6.1; t <= 7.8; t += 1 / 30) {
      b.update(t)
      maxLift = Math.max(maxLift, b.object.position.y - baseY)
      maxWide = Math.max(maxWide, eyeL.scale.x)
    }
    assert.equal(started, true)
    assert.ok(maxLift > 0.025, `PIP should jump startled when guitar is strummed (maxLift=${maxLift.toFixed(3)})`)
    assert.ok(maxWide > 1.3, `PIP eyes should go wide when startled (maxWide=${maxWide.toFixed(2)})`)
  }
})

test('requestProp honours prefers-reduced-motion', () => {
  const seen = []
  const detach = channel.attachRoom({
    knock: () => {},
    right: () => {},
    antic: () => {},
    wake: () => {},
    prop: (kind, source) => seen.push([kind, source]),
  })
  try {
    assert.equal(channel.requestProp('porsche', 'trigger'), 'queued')
    assert.deepEqual(seen, [['porsche', 'trigger']])
    globalThis.window = { matchMedia: q => ({ matches: q.includes('reduce') }) }
    assert.equal(channel.requestProp('guitar', 'trigger'), 'still')
  } finally {
    delete globalThis.window
    detach()
  }
})

test('of the clicks that waited, PIP reacts to the latest only, and to no music that is not playing', () => {
  const click = kind => ({ kind, source: 'trigger' }), command = { kind: 'lamp', source: 'command' }
  assert.deepEqual(propsToPlay([click('porsche'), command, click('speakers')], true), [command, click('speakers')])
  assert.deepEqual(propsToPlay([click('speakers')], false), [])
  assert.deepEqual(propsToPlay([click('turntable')], false), [])
  assert.deepEqual(propsToPlay([click('porsche')], false), [click('porsche')])
})
