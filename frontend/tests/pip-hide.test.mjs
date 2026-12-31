import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { CHAIR_POSES } from './src/room3d/scene/roomMotion';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as channel from './src/pip/room/labMischief';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const { createDeskBuddy, CHAIR_POSES, map, layout, channel } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
)

const make = (seed = 17) => createDeskBuddy({
  stops: map.buddyStops,
  paths: map.buddyPaths,
  surfaceBelow: map.surfaceBelow,
  isWalkClear: map.isWalkClear,
  viewYaw: map.buddyViewYaw,
  height: layout.buddyHeight,
  dock: { reach: layout.buddyDockReach },
  seed,
})

test('all hiding spots (shelf, chair, plant) are behind furniture, on surfaces, and never in the room centre', () => {
  assert.deepEqual([...map.HIDE_KINDS], ['shelf', 'chair', 'plant'])
  for (const kind of map.HIDE_KINDS) {
    const poses = kind === 'chair' ? CHAIR_POSES : [CHAIR_POSES[0]]
    for (const pose of poses) {
      const seat = map.chairSeatAt(pose.x, pose.z, pose.yaw)
      const spot = map.hideSpotFor(kind, seat)
      assert.equal(spot.kind, kind)
      assert.equal(map.isInRoomCenter(spot.at), false, `${kind} must never hide in the centre of the room`)
      // Stands on a valid surface (no floating)
      const ground = map.surfaceBelow(spot.at[0], spot.at[2], spot.at[1] + 0.05)
      assert.ok(Math.abs(spot.at[1] - ground) < 0.01, `${kind} floating: y=${spot.at[1]} vs ground=${ground}`)
      // Clear of what stands there, where it crouches and where it leans out to (the chair moves about, and is checked where it is chosen)
      const around = [...map.topObstacles, ...map.floorObstacles].filter(f => map.surfaceBelow(spot.at[0], spot.at[2]) < 0.3 ? map.floorObstacles.includes(f) : map.topObstacles.includes(f))
      for (const f of around.filter(f => f.name !== 'chair')) {
        assert.ok(map.gapTo(f, spot.at[0], spot.at[2]) >= 0.1, `${kind} stands in ${f.name}: ${map.gapTo(f, spot.at[0], spot.at[2]).toFixed(3)}`)
      }
      // Has a non-zero head peek offset
      assert.ok(Math.hypot(spot.peekOffset[0], spot.peekOffset[2]) > 0.03, `${kind} needs a visible peek offset`)
      // Approach stop is valid
      assert.ok(spot.stop >= 0 && spot.stop < map.buddyStops.length)
    }
  }
  // Centre of the room is rejected by isInRoomCenter
  const rugMiddle = map.buddyStops.find(s => s.name === 'rug-middle')
  assert.equal(map.isInRoomCenter([-1.4, 0.006, -0.5]), true)
  assert.ok(rugMiddle)
})

test('PIP runs behind each object (shelf, chair, plant), crouches low, peeks its head out, and cleanly unhides', () => {
  for (const kind of map.HIDE_KINDS) {
    const buddy = make(31)
    const seat = map.chairSeatAt(CHAIR_POSES[0].x, CHAIR_POSES[0].z, CHAIR_POSES[0].yaw)
    const spot = map.hideSpotFor(kind, seat)
    let hidden = 0
    assert.equal(buddy.hideBehind(spot, 0, () => { hidden++ }), true, `hideBehind(${kind}) should start`)
    assert.equal(buddy.hidingSpot(), kind)
    assert.equal(buddy.mood(), 'fleeing')
    assert.equal(hidden, 0, 'it does not claim to hide while it still walks')

    let t = 0
    for (; t < 60 && buddy.mood() !== 'hiding'; t += 1 / 30) buddy.update(t)
    assert.equal(buddy.mood(), 'hiding', `PIP should arrive and hide behind ${kind}`)
    assert.equal(hidden, 1)

    const torso = buddy.object.getObjectByName('pip-torso')
    const eyeL = buddy.object.getObjectByName('pip-eye-l')
    let minTorsoY = Infinity
    let maxRoll = 0
    let maxWide = 0
    let maxShift = 0
    for (let s = 0; s < 6; s += 1 / 30) {
      t += 1 / 30
      buddy.update(t)
      minTorsoY = Math.min(minTorsoY, torso.position.y)
      maxRoll = Math.max(maxRoll, Math.abs(torso.rotation.z))
      maxWide = Math.max(maxWide, eyeL.scale.x)
      maxShift = Math.max(maxShift, Math.hypot(buddy.object.position.x - spot.at[0], buddy.object.position.z - spot.at[2]))
      assert.equal(map.isInRoomCenter(buddy.object.position.toArray()), false, `never peeks in room centre (${kind})`)
    }
    assert.ok(minTorsoY < 5.5, `${kind}: PIP should crouch low behind cover (minTorsoY=${minTorsoY.toFixed(2)})`)
    assert.ok(maxRoll > 0.12, `${kind}: PIP should tilt head while peeking (maxRoll=${maxRoll.toFixed(2)})`)
    assert.ok(maxWide > 1.1, `${kind}: PIP should widen eyes while peeking (maxWide=${maxWide.toFixed(2)})`)
    assert.ok(maxShift > 0.03, `${kind}: PIP should lean out to peek (maxShift=${maxShift.toFixed(3)})`)

    // Unhide: PIP steps cleanly back out to its stop and resumes normal state
    buddy.unhide(t)
    for (let s = 0; s < 15 && buddy.mood() !== null; s += 1 / 30) {
      t += 1 / 30
      buddy.update(t)
    }
    assert.equal(buddy.mood(), null, `${kind}: PIP should finish unhiding`)
    assert.equal(buddy.hidingSpot(), null)
    assert.equal(buddy.standingAt(), spot.stop)
  }
})

test('requestHide honours prefers-reduced-motion and pickHideSpot avoids repeating the same cover', () => {
  let last = null
  for (let i = 0; i < 12; i++) {
    const picked = map.pickHideSpot(() => (i * 0.37) % 1, null, last)
    assert.notEqual(picked.kind, last)
    assert.equal(map.isInRoomCenter(picked.at), false)
    last = picked.kind
  }

  const asked = []
  const detach = channel.attachRoom({
    knock: () => {},
    right: () => {},
    antic: () => {},
    wake: () => {},
    hide: spot => asked.push(spot),
  })
  try {
    assert.equal(channel.requestHide('plant'), 'queued')
    assert.deepEqual(asked, ['plant'])
    globalThis.window = { matchMedia: q => ({ matches: q.includes('reduce') }) }
    assert.equal(channel.requestHide('shelf'), 'still')
  } finally {
    delete globalThis.window
    detach()
  }
})
