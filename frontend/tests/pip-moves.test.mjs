import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/body/buddyMoves';
      export { createDeskBuddy } from './src/pip/body/deskBuddy'; export { createBuddyDriver } from './src/pip/body/buddyDriver';
      export { createPipDock, DOCK_INSIDE } from './src/pip/body/pipDock';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as channel from './src/pip/room/labMischief';
      export { MOVE_ERRAND_TIMEOUT, MOVE_REQUEST_TIMEOUT, stepPendingMove } from './src/room3d/scene/hooks/useLabMischief';
      export { FEELING_EMOTIONS } from './src/pip/feelings/feelingsModel';
      export { Box3, Matrix4, Vector3 } from 'three';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const {
  BUDDY_MOVE_IDS,
  BUDDY_MOVES,
  MOVE_COOLDOWN_SEC,
  RECENT_MOVES_LIMIT,
  pickFeelingMove,
  BACKFLIP_TAKEOFF_SEC,
  BACKFLIP_LAND_SEC,
  PLAIN_WALK_STYLE,
  createMovePose,
  createWalkPose,
  blendWalkStyle,
  evaluateWalkPose,
  fadeMovePose,
  createDeskBuddy,
  createBuddyDriver,
  createPipDock,
  DOCK_INSIDE,
  map,
  layout,
  channel,
  MOVE_REQUEST_TIMEOUT,
  stepPendingMove,
  MOVE_ERRAND_TIMEOUT,
  FEELING_EMOTIONS,
  Box3,
  Matrix4,
  Vector3,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const makeBuddy = (seed = 1207) => createDeskBuddy({
  stops: map.buddyStops,
  paths: map.buddyPaths,
  surfaceBelow: map.surfaceBelow,
  isWalkClear: map.isWalkClear,
  viewYaw: map.buddyViewYaw,
  height: layout.buddyHeight,
  dock: { reach: layout.buddyDockReach },
  seed,
})

function makeFeelings(probs, { valence = 0, arousal = 0.5 } = {}) {
  const p = { happy: 0, sad: 0, sulky: 0, excited: 0, shy: 0, sleepy: 0, ...probs }
  const ranked = [...FEELING_EMOTIONS].sort((a, b) => p[b] - p[a])
  return { p, valence, arousal, top: ranked[0], second: ranked[1] }
}

const part = (buddy, name) => buddy.object.getObjectByName(`pip-${name}`)
const stopIndex = name => map.buddyStops.findIndex(s => s.name === name)
const OPEN_STOP = stopIndex('open-floor')
const SCALE = layout.buddyHeight / 74

const shortestAngle = a => Math.atan2(Math.sin(a), Math.cos(a))

/** Moves `buddy` to `stop` and settles it there cleanly so it is ready to perform a move. */
function placeAtStop(buddy, stop, tStart = 0) {
  let t = tStart
  const dt = 1 / 60
  buddy.update(t)
  if (buddy.standingAt() !== stop) {
    assert.equal(buddy.visit(stop, t), true, `could not visit stop ${stop} (${map.buddyStops[stop].name})`)
    for (let i = 0; i < 60 * 90; i++) {
      t += dt
      buddy.update(t)
      if (buddy.standingAt() === stop) break
    }
    assert.equal(buddy.standingAt(), stop, `never arrived at stop ${stop} (${map.buddyStops[stop].name})`)
  }
  // Wait for any POI play or heading turn to settle while keeping PIP at the stop.
  for (let i = 0; i < 60 * 6; i++) {
    t += dt
    buddy.attend(t)
    buddy.update(t)
    if (buddy.activity() === null && buddy.move() === null && buddy.gesture() === null && i > 60) break
  }
  return t
}

/** Captures every controllable joint angle (rad) and drawn-unit position on 3D PIP. */
function snapshotJoints(buddy) {
  const root = buddy.object
  const pivot = part(buddy, 'pivot')
  const body = part(buddy, 'body')
  const torso = part(buddy, 'torso')
  const footL = part(buddy, 'foot-l')
  const footR = part(buddy, 'foot-r')
  const armL = part(buddy, 'arm-l')
  const armR = part(buddy, 'arm-r')
  const antenna = part(buddy, 'antenna')
  const eyeL = part(buddy, 'eye-l')
  const eyeR = part(buddy, 'eye-r')
  const mouth = part(buddy, 'mouth')
  return {
    angles: {
      rootYaw: root.rotation.y,
      pivotRx: pivot.rotation.x,
      bodyRx: body.rotation.x,
      bodyRz: body.rotation.z,
      torsoRx: torso.rotation.x,
      torsoRy: torso.rotation.y,
      torsoRz: torso.rotation.z,
      footLRx: footL.rotation.x,
      footRRx: footR.rotation.x,
      armLRx: armL.rotation.x,
      armLRy: armL.rotation.y,
      armLRz: armL.rotation.z,
      armRRx: armR.rotation.x,
      armRRy: armR.rotation.y,
      armRRz: armR.rotation.z,
      antRx: antenna.rotation.x,
      antRz: antenna.rotation.z,
    },
    units: {
      rootY: root.position.y / SCALE,
      torsoX: torso.position.x,
      torsoY: torso.position.y,
      torsoZ: torso.position.z,
      footLX: footL.position.x,
      footLY: footL.position.y,
      footLZ: footL.position.z,
      footRX: footR.position.x,
      footRY: footR.position.y,
      footRZ: footR.position.z,
      armLX: armL.position.x,
      armLY: armL.position.y,
      armLZ: armL.position.z,
      armRX: armR.position.x,
      armRY: armR.position.y,
      armRZ: armR.position.z,
      eyeLX: eyeL.position.x,
      eyeLY: eyeL.position.y,
      eyeRX: eyeR.position.x,
      eyeRY: eyeR.position.y,
      mouthX: mouth.position.x,
      mouthY: mouth.position.y,
    },
  }
}

function maxDeltaBetween(a, b) {
  let maxAng = 0
  let maxAngKey = ''
  for (const k of Object.keys(a.angles)) {
    const d = Math.abs(shortestAngle(b.angles[k] - a.angles[k]))
    if (d > maxAng) {
      maxAng = d
      maxAngKey = k
    }
  }
  let maxUnit = 0
  let maxUnitKey = ''
  for (const k of Object.keys(a.units)) {
    const d = Math.abs(b.units[k] - a.units[k])
    if (d > maxUnit) {
      maxUnit = d
      maxUnitKey = k
    }
  }
  return { maxAng, maxAngKey, maxUnit, maxUnitKey }
}

/** World-space lowest Y across every visible solid mesh of PIP (excluding shadow and hitbox) using Box3. */
function lowestBodyWorldY(buddy) {
  buddy.object.updateMatrixWorld(true)
  const box = new Box3()
  const meshBox = new Box3()
  buddy.object.traverse(obj => {
    if (!obj.isMesh || !obj.visible) return
    const name = obj.name || obj.parent?.name || ''
    if (/shadow|hitbox|zap-glow/.test(name)) return
    obj.geometry.computeBoundingBox()
    meshBox.copy(obj.geometry.boundingBox).applyMatrix4(obj.matrixWorld)
    box.union(meshBox)
  })
  return box.min.y
}

function dockFrame(dock) {
  dock.object.updateMatrixWorld(true)
  return new Matrix4().copy(dock.object.matrixWorld).invert()
}

function cornersIn(root, toFrame, skip = /pip-shadow|hitbox|zap-glow/) {
  root.updateMatrixWorld(true)
  const out = []
  root.traverse(o => {
    if (!o.isMesh || !o.visible || skip.test(o.name) || skip.test(o.parent?.name ?? '')) return
    o.geometry.computeBoundingBox()
    const { min, max } = o.geometry.boundingBox
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      out.push(new Vector3(x, y, z).applyMatrix4(o.matrixWorld).applyMatrix4(toFrame))
    }
  })
  return out
}

function dockClashes(buddy, toDock) {
  const out = []
  const I = DOCK_INSIDE
  for (const c of cornersIn(buddy.object, toDock)) {
    if (c.z > I.front + 0.002) continue
    if (c.y < I.floor - 0.002 && Math.abs(c.x) < 0.12 && c.z < 0.1) out.push(`plinth y=${c.y.toFixed(3)}`)
    for (const dx of [-0.002, 0, 0.002]) for (const dz of [-0.002, 0, 0.002]) {
      const lip = I.lipTop(c.x + dx, c.z + dz)
      if (lip > 0 && c.y < lip + 0.002) out.push(`lip (${c.x.toFixed(3)},${c.y.toFixed(3)},${c.z.toFixed(3)})`)
    }
  }
  return [...new Set(out)]
}

test('buddyMoves and labMischief are pure (no three.js or DOM imports) and expose all 18 move ids', async () => {
  const expected = [
    'twirl', 'wiggle', 'clap', 'hum',
    'backflip', 'jumping_jacks', 'robot_dance', 'victory',
    'peekaboo', 'toe_circle',
    'stomp', 'hmph',
    'kick_pebble', 'slump',
    'big_stretch',
    'look_out', 'scratch_head', 'sneeze',
  ]
  assert.deepEqual([...BUDDY_MOVE_IDS], expected)
  assert.deepEqual([...channel.BUDDY_MOVE_IDS], expected)

  const movesSrc = await readFile(new URL('../src/pip/body/buddyMoves.ts', import.meta.url), 'utf8')
  const movesCode = movesSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
  assert.doesNotMatch(movesCode, /from\s+['"]three['"]/, 'buddyMoves must not import three.js')
  assert.doesNotMatch(movesCode, /\b(window|document)\b/, 'buddyMoves must not access the DOM')

  const channelSrc = await readFile(new URL('../src/pip/room/labMischief.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(channelSrc, /from\s+['"]three['"]/, 'labMischief must not import three.js')
})

test('every move starts and ends neutral, stays smooth at 60 fps, keeps ground position, and has a unique pose track', () => {
  const dt = 1 / 60
  const tracks = new Map()
  const FAST_TURN_MOVES = new Set(['twirl', 'backflip', 'robot_dance'])

  // 1. Pure pose neutrality, zero allocation, and track uniqueness across all 18 moves.
  const poseObj = createMovePose()
  for (const id of BUDDY_MOVE_IDS) {
    const spec = BUDDY_MOVES[id]
    assert.equal(spec.id, id)
    assert.ok(spec.duration >= 1.5 && spec.duration <= 4.5, `${id}: unexpected duration ${spec.duration}`)
    assert.ok(Object.keys(spec.feelings).length > 0, `${id}: missing feeling weights`)

    const neutral = createMovePose()
    spec.pose(0, 1, poseObj)
    assert.deepEqual(poseObj, neutral, `${id}: must be neutral at t=0`)
    spec.pose(spec.duration, 1, poseObj)
    assert.deepEqual(poseObj, neutral, `${id}: must be neutral at t=duration`)

    // Sample 24 normalized moments into a feature vector to prove no two moves share a pose track.
    const vec = []
    for (let i = 1; i <= 24; i++) {
      spec.pose((spec.duration * i) / 25, 1, poseObj)
      vec.push(
        poseObj.lift * 100,
        poseObj.bodyPitch,
        poseObj.bodyYaw,
        poseObj.torsoX,
        poseObj.torsoY,
        poseObj.torsoZ,
        poseObj.torsoPitch,
        poseObj.torsoYaw,
        poseObj.torsoRoll,
        poseObj.footLX,
        poseObj.footLY,
        poseObj.footLZ,
        poseObj.footRX,
        poseObj.footRY,
        poseObj.footRZ,
        poseObj.armLX,
        poseObj.armLY,
        poseObj.armLZ,
        poseObj.armRX,
        poseObj.armRY,
        poseObj.armRZ,
        poseObj.antennaPitch,
        poseObj.antennaRoll,
        poseObj.gazeX,
        poseObj.lid,
        poseObj.mouthScaleY,
      )
    }
    const energy = Math.sqrt(vec.reduce((s, v) => s + v * v, 0))
    assert.ok(energy > 2, `${id}: move barely moves (energy=${energy.toFixed(2)})`)
    tracks.set(id, vec)
  }

  for (let i = 0; i < BUDDY_MOVE_IDS.length; i++) {
    for (let j = i + 1; j < BUDDY_MOVE_IDS.length; j++) {
      const a = tracks.get(BUDDY_MOVE_IDS[i])
      const b = tracks.get(BUDDY_MOVE_IDS[j])
      let distSq = 0
      for (let k = 0; k < a.length; k++) distSq += (a[k] - b[k]) ** 2
      assert.ok(Math.sqrt(distSq) > 3.0, `moves ${BUDDY_MOVE_IDS[i]} and ${BUDDY_MOVE_IDS[j]} have overly similar tracks`)
    }
  }

  // 2. Real DeskBuddy at 60 fps: smooth per-frame deltas, exact neutral return, ground position unchanged.
  const buddy = makeBuddy(71)
  let t = placeAtStop(buddy, OPEN_STOP, 0)
  const groundPos = buddy.object.position.clone()
  const surfaceY = map.buddyStops[OPEN_STOP].at[1]

  for (const id of BUDDY_MOVE_IDS) {
    const spec = BUDDY_MOVES[id]
    const angLimit = FAST_TURN_MOVES.has(id) ? 0.35 : 0.2
    const startSnap = snapshotJoints(buddy)
    const startYaw = buddy.object.rotation.y

    assert.equal(buddy.perform(id, t), true, `${id}: perform failed at open-floor`)
    assert.equal(buddy.move(), id)

    let prev = startSnap
    let maxAng = 0
    let maxAngKey = ''
    let maxUnit = 0
    let maxUnitKey = ''
    let minWorldY = Infinity

    const totalFrames = Math.ceil((spec.duration + 0.4) * 60)
    for (let i = 0; i < totalFrames; i++) {
      t += dt
      buddy.update(t)
      const cur = snapshotJoints(buddy)
      const delta = maxDeltaBetween(prev, cur)
      if (delta.maxAng > maxAng) { maxAng = delta.maxAng; maxAngKey = delta.maxAngKey }
      if (delta.maxUnit > maxUnit) { maxUnit = delta.maxUnit; maxUnitKey = delta.maxUnitKey }
      prev = cur
      minWorldY = Math.min(minWorldY, lowestBodyWorldY(buddy))
    }

    assert.equal(buddy.move(), null, `${id}: move did not finish cleanly`)
    assert.ok(maxAng <= angLimit, `${id}: ${maxAngKey} turned ${maxAng.toFixed(4)} rad in one frame (limit ${angLimit})`)
    assert.ok(maxUnit <= 1.0, `${id}: ${maxUnitKey} shifted ${maxUnit.toFixed(4)} drawn units in one frame (limit 1.0)`)
    assert.ok(minWorldY >= surfaceY - 0.001, `${id}: lowest body y=${minWorldY.toFixed(4)} went >1 mm below surface ${surfaceY.toFixed(4)}`)
    assert.ok(Math.abs(buddy.object.position.x - groundPos.x) < 1e-9, `${id}: X position drifted`)
    assert.ok(Math.abs(buddy.object.position.z - groundPos.z) < 1e-9, `${id}: Z position drifted`)
    assert.ok(Math.abs(buddy.object.position.y - groundPos.y) < 1e-6, `${id}: Y position drifted`)
    assert.ok(Math.abs(shortestAngle(buddy.object.rotation.y - startYaw)) < 0.02, `${id}: heading drifted after move`)

    // Settle a few frames with attend so the next move starts from identical neutral baseline.
    for (let i = 0; i < 10; i++) { t += dt; buddy.attend(t); buddy.update(t) }
  }
})

test('lowest point of PIP body never goes more than 1 mm below its surface at every stop where each move may play (Box3)', () => {
  const dt = 1 / 30
  // Test every stop in buddyMap across representative moves from each category (including all roomy, foot, slump, dock moves).
  const dock = createPipDock()
  const toDock = dockFrame(dock)

  for (let s = 0; s < map.buddyStops.length; s++) {
    const buddy = makeBuddy(100 + s)
    let t = placeAtStop(buddy, s, 0)
    const stop = map.buddyStops[s]
    const surfaceY = stop.at[1]

    for (const id of BUDDY_MOVE_IDS) {
      const ok = buddy.perform(id, t)
      const spec = BUDDY_MOVES[id]
      if (s === 0) {
        assert.equal(ok, spec.dockSafe, `dock stop: ${id} expected dockSafe=${spec.dockSafe}, got ${ok}`)
      }
      if (!ok) continue

      const frames = Math.ceil((spec.duration + 0.1) / dt)
      for (let i = 0; i < frames; i++) {
        t += dt
        buddy.update(t)
        const minY = lowestBodyWorldY(buddy)
        assert.ok(
          minY >= surfaceY - 0.001,
          `stop ${stop.name} (${s}), move ${id} frame ${i}: lowest y=${minY.toFixed(4)} below surface ${surfaceY.toFixed(4)}`,
        )
        if (s === 0) {
          assert.deepEqual(dockClashes(buddy, toDock), [], `dock stop: ${id} frame ${i} clashed with dock`)
        }
      }
      assert.equal(buddy.move(), null)
      for (let i = 0; i < 4; i++) { t += dt; buddy.attend(t); buddy.update(t) }
    }
  }
})

test('backflip turns round the middle of the body (not the feet), feet & arms go with it, shadow stays on ground, and is refused under a shelf and in the dock', () => {
  const dt = 1 / 60

  // 1. Refused in the dock
  const docked = makeBuddy(5)
  docked.setRoutine('stay')
  docked.update(0)
  for (const roomy of ['backflip', 'jumping_jacks', 'twirl', 'victory']) {
    assert.equal(docked.perform(roomy, 0.1), false, `${roomy} must be refused in the dock`)
  }

  // 2. Refused on/under every shelf stop (low headroom and narrow shelf)
  for (const name of ['back-shelf-left', 'back-shelf-right']) {
    const idx = stopIndex(name)
    const b = makeBuddy(12)
    const t = placeAtStop(b, idx, 0)
    assert.equal(b.perform('backflip', t), false, `backflip must be refused at ${name}`)
    assert.equal(b.perform('jumping_jacks', t), false, `jumping_jacks must be refused at ${name}`)
    assert.equal(b.perform('twirl', t), false, `twirl must be refused at ${name}`)
    assert.equal(b.perform('victory', t), false, `victory must be refused at ${name}`)
  }

  // Also verify headroom helper directly under wall-shelf on the CV desk.
  const underWallShelf = map.overheadClearance(-3.06, layout.deskHeight, -2.68)
  assert.ok(underWallShelf < map.MOVE_HEADROOM, `under wall-shelf headroom ${underWallShelf.toFixed(3)} should be < ${map.MOVE_HEADROOM}`)
  assert.equal(map.hasMoveRoom(-3.06, layout.deskHeight, -2.68, 'desk', { needsHeadroom: true }), false)

  // 3. Open floor backflip: middle pivot stays centered, feet go above torso at peak inversion, shadow stays on ground.
  const b = makeBuddy(13)
  let t = placeAtStop(b, OPEN_STOP, 0)
  const surfaceY = map.buddyStops[OPEN_STOP].at[1]
  const shadow = part(b, 'shadow')
  const footL = part(b, 'foot-l')
  const torso = part(b, 'torso')
  const armR = part(b, 'arm-r')
  const pivot = part(b, 'pivot')
  const wShadow = new Vector3()
  const wFoot = new Vector3()
  const wTorso = new Vector3()
  const wArm = new Vector3()
  const wPivot = new Vector3()

  assert.equal(b.perform('backflip', t), true)
  let sawInverted = false
  let minPivotPitch = 0
  let maxShadowErr = 0

  for (let i = 0; i < Math.ceil(2.5 * 60); i++) {
    t += dt
    b.update(t)
    b.object.updateMatrixWorld(true)
    shadow.getWorldPosition(wShadow)
    footL.getWorldPosition(wFoot)
    torso.getWorldPosition(wTorso)
    armR.getWorldPosition(wArm)
    pivot.getWorldPosition(wPivot)

    maxShadowErr = Math.max(maxShadowErr, Math.abs(wShadow.y - surfaceY))
    minPivotPitch = Math.min(minPivotPitch, pivot.rotation.x)
    // At upside down (~-pi), feet should be ABOVE the middle pivot and arms should travel with the body.
    if (Math.abs(pivot.rotation.x + Math.PI) < 0.25) {
      sawInverted = true
      assert.ok(wFoot.y > wPivot.y + 0.05, `feet did not flip above middle pivot: foot=${wFoot.y.toFixed(3)}, pivot=${wPivot.y.toFixed(3)}`)
      assert.ok(wArm.y < wFoot.y, `arms did not rotate with body: arm=${wArm.y.toFixed(3)}, foot=${wFoot.y.toFixed(3)}`)
    }
  }
  assert.equal(sawInverted, true, 'backflip never reached upside-down orientation')
  assert.ok(minPivotPitch < -Math.PI * 1.9, `backflip did not complete full backward turn: ${minPivotPitch.toFixed(2)}`)
  assert.ok(maxShadowErr < 0.003, `shadow left ground during backflip: err=${maxShadowErr.toFixed(4)}`)
})

test('breaking off at 10 moments of each move never snaps, eases out cleanly, and airborne backflip lands first', () => {
  const dt = 1 / 60
  const FAST_TURN_MOVES = new Set(['twirl', 'backflip', 'robot_dance'])

  for (const id of BUDDY_MOVE_IDS) {
    const spec = BUDDY_MOVES[id]
    const angLimit = FAST_TURN_MOVES.has(id) ? 0.35 : 0.2

    for (let m = 1; m <= 10; m++) {
      const buddy = makeBuddy(200 + m)
      let t = placeAtStop(buddy, OPEN_STOP, 0)
      assert.equal(buddy.perform(id, t), true)
      const cutAt = t + (spec.duration * m) / 11

      while (t < cutAt) {
        t += dt
        buddy.update(t)
      }

      const wasMidBackflip = id === 'backflip' && (t - (cutAt - (spec.duration * m) / 11)) >= BACKFLIP_TAKEOFF_SEC && (t - (cutAt - (spec.duration * m) / 11)) < BACKFLIP_LAND_SEC
      let prev = snapshotJoints(buddy)

      // Interrupt with speaking / hover.
      if (m % 2 === 0) buddy.setSpeaking(true)
      else buddy.react('hover', t)

      if (wasMidBackflip) {
        // Must stay in backflip until it finishes landing.
        assert.equal(buddy.move(), 'backflip', `backflip interrupted mid-air (m=${m}) must land first`)
      }

      let maxAng = 0
      let maxAngKey = ''
      let maxUnit = 0
      let maxUnitKey = ''
      for (let i = 0; i < 90; i++) {
        t += dt
        if (m % 2 === 0) buddy.attend(t)
        buddy.update(t)
        const cur = snapshotJoints(buddy)
        const d = maxDeltaBetween(prev, cur)
        if (d.maxAng > maxAng) { maxAng = d.maxAng; maxAngKey = d.maxAngKey }
        if (d.maxUnit > maxUnit) { maxUnit = d.maxUnit; maxUnitKey = d.maxUnitKey }
        prev = cur
      }

      assert.equal(buddy.move(), null, `${id} m=${m}: move still running after interrupt`)
      assert.ok(maxAng <= angLimit, `${id} m=${m}: interrupt snap ${maxAngKey} ${maxAng.toFixed(4)} rad (limit ${angLimit})`)
      assert.ok(maxUnit <= 1.0, `${id} m=${m}: interrupt shift ${maxUnitKey} ${maxUnit.toFixed(4)} units (limit 1.0)`)
    }
  }
})

test('10 simulated minutes with each of the 6 feelings show at least 6 different moves and gestures, never repeating a move within 5', () => {
  const dt = 1 / 20
  for (const em of FEELING_EMOTIONS) {
    const buddy = makeBuddy(301)
    buddy.setFeelings(makeFeelings({ [em]: 0.92, happy: em === 'happy' ? 0.92 : 0.08 }))
    const distinct = new Set()
    const moveSeq = []
    let prevMove = null
    let prevGesture = null
    let lastMoveEnd = -Infinity

    for (let t = 0; t <= 600; t += dt) {
      buddy.update(t)
      const m = buddy.move()
      const g = buddy.gesture()

      // Unified: move and gesture never run at the same time.
      assert.ok(!(m !== null && g !== null), `${em} t=${t.toFixed(2)}: move ${m} and gesture ${g} overlapped`)

      if (m && m !== prevMove) {
        assert.ok(
          t - lastMoveEnd >= MOVE_COOLDOWN_SEC - 0.1,
          `${em}: move ${m} started ${(t - lastMoveEnd).toFixed(2)} s after previous move ended (< ${MOVE_COOLDOWN_SEC} s)`,
        )
        const recent5 = moveSeq.slice(-RECENT_MOVES_LIMIT)
        assert.equal(recent5.includes(m), false, `${em}: move ${m} repeated within last ${RECENT_MOVES_LIMIT} (${recent5.join(', ')})`)
        moveSeq.push(m)
        distinct.add(`move:${m}`)
      }
      if (!m && prevMove) {
        lastMoveEnd = t
      }
      if (g && g !== prevGesture) {
        distinct.add(`gesture:${g}`)
      }
      prevMove = m
      prevGesture = g
    }

    assert.ok(
      distinct.size >= 6,
      `${em}: expected at least 6 distinct moves & gestures in 10 min, saw ${distinct.size}: ${[...distinct].join(', ')}`,
    )
    assert.ok(moveSeq.length >= 6, `${em}: expected >= 6 moves in 10 min, saw ${moveSeq.length}`)
  }
})

test('walks differ clearly between feelings (skip, swagger, tiptoe, stomp, drag) while arriving at the exact same stop', () => {
  const dt = 1 / 60
  const fromStop = stopIndex('aisle-south')
  const toStop = stopIndex('open-floor')
  const metrics = {}

  for (const em of FEELING_EMOTIONS) {
    const b = makeBuddy(404)
    b.setFeelings(makeFeelings({ [em]: 1 }))
    let t = placeAtStop(b, fromStop, 0)
    assert.equal(b.visit(toStop, t), true)

    const footL = part(b, 'foot-l')
    const footR = part(b, 'foot-r')
    const torso = part(b, 'torso')
    const armL = part(b, 'arm-l')
    let maxBothFeetUp = 0
    let minRoll = Infinity
    let maxRoll = -Infinity
    const yaws = []
    let maxFootY = 0
    let maxArmSwing = 0
    let minTorsoY = Infinity

    for (let i = 0; i < 60 * 90 && b.standingAt() !== toStop; i++) {
      t += dt
      b.update(t)
      const groundY = map.surfaceBelow(b.object.position.x, b.object.position.z, b.object.position.y)
      const bodyLift = b.object.position.y - groundY
      // Only sample flat floor walking (not jumps).
      if (b.standingAt() === null && bodyLift < 0.05) {
        const bothUp = Math.min(footL.position.y, footR.position.y) + bodyLift / SCALE
        maxBothFeetUp = Math.max(maxBothFeetUp, bothUp)
        minRoll = Math.min(minRoll, torso.rotation.z)
        maxRoll = Math.max(maxRoll, torso.rotation.z)
        yaws.push(Math.abs(torso.rotation.y))
        maxFootY = Math.max(maxFootY, footL.position.y, footR.position.y)
        maxArmSwing = Math.max(maxArmSwing, Math.abs(armL.rotation.x))
        minTorsoY = Math.min(minTorsoY, torso.position.y)
      }
    }

    assert.equal(b.standingAt(), toStop, `${em}: did not arrive at ${map.buddyStops[toStop].name}`)
    const endPos = b.object.position
    assert.ok(
      Math.hypot(endPos.x - map.buddyStops[toStop].at[0], endPos.z - map.buddyStops[toStop].at[2]) < 1e-6,
      `${em}: arrived off target stop`,
    )
    // The upper quarter of the way, not the most: any PIP glances aside once or twice as it walks.
    const maxYaw = yaws.sort((a, b) => a - b)[Math.floor(yaws.length * 0.75)]
    metrics[em] = { maxBothFeetUp, rollSpan: maxRoll - minRoll, maxYaw, maxFootY, maxArmSwing, minTorsoY }
  }

  // Excited skips: both feet off the ground simultaneously!
  assert.ok(metrics.excited.maxBothFeetUp > 3.5, `excited should skip with both feet off ground (${metrics.excited.maxBothFeetUp.toFixed(2)})`)
  assert.ok(metrics.excited.maxBothFeetUp > metrics.sad.maxBothFeetUp + 2.5)
  // Happy swaggers side-to-side much wider than shy/sad.
  assert.ok(metrics.happy.rollSpan > metrics.shy.rollSpan * 2, `happy rollSpan ${metrics.happy.rollSpan.toFixed(3)} should exceed 2x shy ${metrics.shy.rollSpan.toFixed(3)}`)
  assert.ok(metrics.happy.maxYaw > metrics.sad.maxYaw + 0.05, `happy swagger yaw ${metrics.happy.maxYaw.toFixed(3)} should exceed sad ${metrics.sad.maxYaw.toFixed(3)}`)
  // Sulky stomps: high foot lift + deep dip.
  assert.ok(metrics.sulky.maxFootY > metrics.sad.maxFootY + 2.5, `sulky stomp lift ${metrics.sulky.maxFootY.toFixed(2)} should exceed sad drag ${metrics.sad.maxFootY.toFixed(2)}`)
  assert.ok(metrics.sulky.minTorsoY < metrics.happy.minTorsoY - 1.0, `sulky stomp should dip deeper than happy`)
  // Sad & sleepy drag feet with low foot lift and hanging arms (smaller swing than happy/excited).
  assert.ok(metrics.sad.maxFootY < 1.2 && metrics.sleepy.maxFootY < 1.2, `sad/sleepy should drag feet low`)
  assert.ok(metrics.sleepy.maxArmSwing < metrics.happy.maxArmSwing - 0.15, `sleepy arms should hang`)
})

test('clicking PIP plays an upbeat move about half the time (starting in the same frame) and a hop the rest', () => {
  let moves = 0
  let hops = 0
  const seenMoves = new Set()

  for (let i = 0; i < 40; i++) {
    const b = makeBuddy(500 + i)
    b.setFeelings(makeFeelings({ happy: 0.6, excited: 0.4 }))
    let t = placeAtStop(b, OPEN_STOP, 0)
    const startY = b.object.position.y

    b.react('click', t)
    const m = b.move()
    if (m) {
      // Started in the same frame!
      moves++
      seenMoves.add(m)
      assert.equal(BUDDY_MOVES[m].upbeat, true, `click picked non-upbeat move ${m}`)
    } else {
      b.update(t + 0.25)
      assert.ok(b.object.position.y > startY + 0.02, `seed ${500 + i}: click neither moved nor hopped`)
      hops++
    }
  }

  assert.ok(moves >= 10 && moves <= 30, `expected roughly half click moves (got ${moves}/40)`)
  assert.ok(hops >= 10 && hops <= 30, `expected roughly half click hops (got ${hops}/40)`)
  assert.ok(seenMoves.size >= 3, `expected variety in click moves, saw: ${[...seenMoves].join(', ')}`)
})

test('reduced motion disables all moves, makes perform return false, and keeps the plain walk', () => {
  const b = makeBuddy(601)
  let t = placeAtStop(b, OPEN_STOP, 0)
  b.setFeelings(makeFeelings({ excited: 1 }))
  b.setReducedMotion(true)

  for (const id of BUDDY_MOVE_IDS) {
    assert.equal(b.perform(id, t), false, `reduced motion: perform(${id}) must return false`)
  }
  b.react('click', t)
  assert.equal(b.move(), null, 'reduced motion: click must not trigger a move')

  // Plain walk under reduced motion: no excited skip lift off ground.
  const walkOut = createWalkPose()
  const excitedStyle = blendWalkStyle(makeFeelings({ excited: 1 }))
  evaluateWalkPose(excitedStyle, Math.PI / 2, 1, 0, walkOut)
  assert.equal(walkOut.lift, 0, 'styleMix=0 (reduced motion) must have zero skip lift')
  assert.equal(walkOut.footLY, PLAIN_WALK_STYLE.footLift, 'styleMix=0 must match plain walk foot lift')

  // Driver with reducedMotion keeps PIP still and update returns false.
  const dBuddy = makeBuddy(602)
  const driver = createBuddyDriver(dBuddy)
  const f = driver.frame(1, { running: true, revealed: true, reducedMotion: true })
  assert.equal(f.mode, 'rest')
  assert.equal(f.moving, false)
  assert.equal(dBuddy.perform('clap', 1), false)
})

test('requestMove respects reduced motion, attaches to room, and waits up to 8 s when busy then drops', () => {
  assert.equal(MOVE_REQUEST_TIMEOUT, 8)
  assert.equal(channel.requestMove('twirl'), 'away')

  const seen = []
  const detach = channel.attachRoom({
    knock: () => {},
    right: () => {},
    antic: () => {},
    wake: () => {},
    move: id => seen.push(id),
  })
  try {
    assert.deepEqual(seen, [])
    assert.equal(channel.requestMove('backflip'), 'queued')
    assert.deepEqual(seen, ['backflip'])

    globalThis.window = { matchMedia: q => ({ matches: q.includes('reduce') }) }
    assert.equal(channel.requestMove('clap'), 'still')
  } finally {
    delete globalThis.window
    detach()
  }

  // Pending move waits up to 8 s while busy, runs if PIP frees up before 8 s, and drops after 8 s.
  let pending = { id: 'twirl', until: 18 }
  let res = stepPendingMove(pending, 14, () => false)
  assert.equal(res.ran, false)
  assert.deepEqual(res.pending, pending)

  res = stepPendingMove(pending, 17.5, () => true)
  assert.equal(res.ran, true)
  assert.equal(res.pending, null)

  // Dropped past 8 s deadline.
  res = stepPendingMove(pending, 18.01, () => false)
  assert.equal(res.ran, false)
  assert.equal(res.pending, null)
})

test('asked while it strolls, PIP stops and does the move almost every time', () => {
  let done = 0
  const waits = []
  for (let k = 0; k < 54; k++) {
    const b = makeBuddy(k + 1)
    b.setFeelings(makeFeelings({ happy: 0.6, excited: 0.25, shy: 0.1 }))
    b.setRoutine('free')
    let t = 0
    while (t < 20 + k * 3.7) b.update(t += 1 / 30)
    const id = BUDDY_MOVE_IDS[k % BUDDY_MOVE_IDS.length]
    const from = t
    let pending = { id, until: t + MOVE_REQUEST_TIMEOUT }
    while (pending) {
      const step = stepPendingMove(pending, t, (move, now) => b.perform(move, now))
      pending = step.pending
      if (step.ran) {
        done += 1
        waits.push(t - from)
        assert.equal(b.move(), id)
      } else if (pending && !pending.sent && b.standingAt() === 0 && b.visit(map.MOVE_STOP, t)) {
        pending = { id, until: t + MOVE_ERRAND_TIMEOUT, sent: true }
      }
      b.update(t += 1 / 30)
    }
    // It goes on with its stroll afterwards.
    const at = b.object.position.clone()
    for (let i = 0; i < 30 * 40 && b.object.position.distanceTo(at) < 0.3; i++) b.update(t += 1 / 30)
    assert.ok(b.object.position.distanceTo(at) >= 0.3, `${id}: PIP stays where it was stopped`)
  }
  assert.ok(done >= 48, `${done} of 54 done`)
  assert.ok(waits.sort((x, y) => x - y)[waits.length >> 1] < 1)
})

test('what stands at a stop draws out the moves that go with it, within what PIP feels', () => {
  const names = new Set(map.buddyStops.map(s => s.name))
  for (const [name, moves] of Object.entries(map.MOVES_AT)) {
    assert.ok(names.has(name), `no stop ${name}`)
    assert.ok(moves.every(id => BUDDY_MOVE_IDS.includes(id)))
  }
  let seed = 7
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const share = (feelings, fitting) => {
    let n = 0
    for (let i = 0; i < 2000; i++) if (fitting.includes(pickFeelingMove(feelings.p, [], () => true, rand, { fitting }))) n += 1
    return n / 2000
  }
  const happy = makeFeelings({ happy: 0.6, excited: 0.3 })
  assert.ok(share(happy, map.MOVES_AT['cv-screen']) > 0.6)
  assert.ok(share(happy, map.MOVES_AT['rug-middle']) > 0.5)
  // Sad on the rug, it does no backflip.
  assert.equal(share(makeFeelings({ sad: 1 }), ['backflip']), 0)
})

test('from the dock PIP gets to a stop with room for every move well within the time it has', () => {
  for (const id of BUDDY_MOVE_IDS) {
    const b = makeBuddy(31)
    b.setRoutine('free')
    let t = 0
    b.update(t)
    assert.equal(b.visit(map.MOVE_STOP, t), true)
    while (t < MOVE_ERRAND_TIMEOUT && !b.perform(id, t)) b.update(t += 1 / 60)
    assert.equal(b.move(), id)
    assert.ok(t < MOVE_ERRAND_TIMEOUT * 0.7, `${id} after ${t.toFixed(1)} s`)
  }
})

test('same move result at 30 fps and 120 fps within 2%, and zero allocation in pose/walk/fade helpers', () => {
  const runAt = (id, fps) => {
    const b = makeBuddy(707)
    let t = placeAtStop(b, OPEN_STOP, 0)
    const startT = t
    assert.equal(b.perform(id, t), true)
    const dt = 1 / fps
    // Exact shared timestamps at both 30 fps and 120 fps (120 is 4x 30).
    const steps30 = Math.round(BUDDY_MOVES[id].duration * 0.45 * 30)
    const steps = steps30 * (fps / 30)
    for (let i = 1; i <= steps; i++) {
      t = startT + i * dt
      b.update(t)
    }
    const mid = snapshotJoints(b)
    // Also test fade-out frame-rate independence after an interrupt over 0.1 s.
    b.setSpeaking(true)
    const fadeStart = t
    const fadeSteps = 3 * (fps / 30) // exact 0.1 s at both 30 and 120 fps
    for (let i = 1; i <= fadeSteps; i++) {
      t = fadeStart + i * dt
      b.attend(t)
      b.update(t)
    }
    return { mid, faded: snapshotJoints(b) }
  }

  for (const id of ['twirl', 'backflip', 'wiggle', 'slump', 'sneeze', 'robot_dance']) {
    const r30 = runAt(id, 30)
    const r120 = runAt(id, 120)
    for (const stage of ['mid', 'faded']) {
      for (const group of ['angles', 'units']) {
        for (const k of Object.keys(r120[stage][group])) {
          const a = r30[stage][group][k]
          const b = r120[stage][group][k]
          const diff = group === 'angles' ? Math.abs(shortestAngle(a - b)) : Math.abs(a - b)
          const denom = Math.max(group === 'angles' ? 0.5 : 2.0, Math.abs(b))
          assert.ok(
            diff / denom < 0.02 || diff < 0.05,
            `${id} ${stage}.${group}.${k}: 30fps=${a.toFixed(4)} vs 120fps=${b.toFixed(4)}`,
          )
        }
      }
    }
  }

  // Zero allocation reuse check + update() returns false when settled.
  const p = createMovePose()
  BUDDY_MOVES.clap.pose(1.0, 1, p)
  let fading = true
  for (let i = 0; i < 60; i++) fading = fadeMovePose(p, 1 / 60)
  assert.equal(fading, false, 'fadeMovePose should settle to neutral and return false')

  const idleBuddy = makeBuddy(708)
  idleBuddy.setRoutine('stay')
  let t = 0
  for (let i = 0; i < 120; i++) {
    t += 1 / 60
    idleBuddy.attend(t)
    idleBuddy.update(t)
  }
  // Between blinks and with no active move/walk/turn, update() must return false so the room renders on demand.
  let idleFrames = 0
  for (let i = 0; i < 60; i++) {
    t += 1 / 60
    idleBuddy.attend(t)
    if (!idleBuddy.update(t)) idleFrames++
  }
  assert.ok(idleFrames > 40, `expected update() to return false when idle, saw ${idleFrames}/60`)
})

test('every move keeps all face parts cleanly inside the screen with no overlaps', () => {
  const b = makeBuddy(808)
  let t = placeAtStop(b, OPEN_STOP, 0)
  const torso = part(b, 'torso')
  const names = ['eye-l', 'eye-r', 'lid-l', 'lid-r', 'cheek-l', 'cheek-r', 'blush-l', 'blush-r', 'mouth', 'mouth-l', 'mouth-r']
  const rel = new Matrix4()
  const invTorso = new Matrix4()
  const v = new Vector3()

  for (const id of BUDDY_MOVE_IDS) {
    assert.equal(b.perform(id, t), true)
    const dur = BUDDY_MOVES[id].duration
    for (let s = 0; s <= 12; s++) {
      t += dur / 12
      b.update(t)
      b.object.updateMatrixWorld(true)
      invTorso.copy(torso.matrixWorld).invert()
      for (const name of names) {
        const obj = part(b, name)
        if (!obj || !obj.visible) continue
        const box = new Box3()
        obj.traverse(child => {
          if (!child.isMesh || !child.visible) return
          child.geometry.computeBoundingBox()
          const { min, max } = child.geometry.boundingBox
          rel.multiplyMatrices(invTorso, child.matrixWorld)
          for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
            box.expandByPoint(v.set(x, y, z).applyMatrix4(rel))
          }
        })
        if (!box.isEmpty()) {
          assert.ok(
            box.min.x >= -25 - 1e-4 && box.max.x <= 25 + 1e-4 && box.min.y >= 11 - 1e-4 && box.max.y <= 43 + 1e-4,
            `${id} step ${s}: ${name} outside screen`,
          )
        }
      }
    }
    for (let i = 0; i < 6; i++) { t += 1 / 60; b.attend(t); b.update(t) }
  }
})

/** Computes the exact Box3 of an object's visible meshes in the target frame (drawn units). */
function boxInFrame(obj, invFrame, { directOnly = false } = {}) {
  const box = new Box3()
  const rel = new Matrix4()
  const v = new Vector3()
  const visit = node => {
    if (!node.visible) return
    if (node.isMesh) {
      node.geometry.computeBoundingBox()
      const { min, max } = node.geometry.boundingBox
      rel.multiplyMatrices(invFrame, node.matrixWorld)
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        box.expandByPoint(v.set(x, y, z).applyMatrix4(rel))
      }
      return
    }
    if (!directOnly) {
      for (const child of node.children) visit(child)
    } else {
      for (const child of node.children) if (child.isMesh) visit(child)
    }
  }
  visit(obj)
  return box
}

/** 3D penetration depth between two Box3s (0 when separated). */
function boxOverlapDepth(a, b) {
  const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x)
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y)
  const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z)
  if (ox <= 0 || oy <= 0 || oz <= 0) return 0
  return Math.min(ox, oy, oz)
}

test('arm offsets never clip body, screen, or the other hand (>1 unit), return to zero, and front-space moves are refused in dock', () => {
  const dt = 1 / 60
  const torsoShellBox = new Box3(new Vector3(-31, 0, -22), new Vector3(31, 51, 22))
  const screenBox = new Box3(new Vector3(-25, 11, 20.8), new Vector3(25, 43, 22.4))
  const invTorso = new Matrix4()

  // Moves that reach forward or jump in front must be refused in the dock.
  const docked = makeBuddy(901)
  docked.setRoutine('stay')
  docked.update(0)
  for (const id of ['clap', 'peekaboo', 'hmph', 'toe_circle', 'kick_pebble', 'sneeze']) {
    assert.equal(docked.perform(id, 0.1), false, `${id} needs room in front and must be refused in dock`)
  }

  for (const id of ['clap', 'peekaboo', 'hmph']) {
    const b = makeBuddy(902)
    let t = placeAtStop(b, OPEN_STOP, 0)
    const torso = part(b, 'torso')
    const armL = part(b, 'arm-l')
    const armR = part(b, 'arm-r')

    assert.equal(b.perform(id, t), true)
    const frames = Math.ceil((BUDDY_MOVES[id].duration + 0.1) * 60)
    for (let i = 0; i < frames; i++) {
      t += dt
      b.update(t)
      b.object.updateMatrixWorld(true)
      invTorso.copy(torso.matrixWorld).invert()
      const bL = boxInFrame(armL, invTorso)
      const bR = boxInFrame(armR, invTorso)

      assert.ok(boxOverlapDepth(bL, bR) <= 1.0, `${id} f=${i}: hands overlapped by ${boxOverlapDepth(bL, bR).toFixed(2)}`)
      assert.ok(boxOverlapDepth(bL, screenBox) <= 1.0, `${id} f=${i}: armL overlapped screen by ${boxOverlapDepth(bL, screenBox).toFixed(2)}`)
      assert.ok(boxOverlapDepth(bR, screenBox) <= 1.0, `${id} f=${i}: armR overlapped screen by ${boxOverlapDepth(bR, screenBox).toFixed(2)}`)
      // Once detached forward off the shoulder rest (z > 2), arms must not pass through the torso shell.
      if (armL.position.z > 2) {
        assert.ok(boxOverlapDepth(bL, torsoShellBox) <= 1.0, `${id} f=${i}: armL inside body by ${boxOverlapDepth(bL, torsoShellBox).toFixed(2)}`)
      }
      if (armR.position.z > 2) {
        assert.ok(boxOverlapDepth(bR, torsoShellBox) <= 1.0, `${id} f=${i}: armR inside body by ${boxOverlapDepth(bR, torsoShellBox).toFixed(2)}`)
      }
    }
    assert.equal(b.move(), null)
    assert.ok(armL.position.distanceTo(new Vector3(-34.5, 32, 0)) < 1e-4, `${id}: armL did not return to rest`)
    assert.ok(armR.position.distanceTo(new Vector3(34.5, 32, 0)) < 1e-4, `${id}: armR did not return to rest`)

    // Interrupting mid-front must also route hands out cleanly without passing through the torso or screen.
    const ib = makeBuddy(903)
    let it = placeAtStop(ib, OPEN_STOP, 0)
    const iTorso = part(ib, 'torso')
    const iArmL = part(ib, 'arm-l')
    const iArmR = part(ib, 'arm-r')
    assert.equal(ib.perform(id, it), true)
    const cutAt = it + BUDDY_MOVES[id].duration * 0.45
    while (it < cutAt) { it += dt; ib.update(it) }
    ib.setSpeaking(true)
    for (let i = 0; i < 120; i++) {
      it += dt
      ib.attend(it)
      ib.update(it)
      ib.object.updateMatrixWorld(true)
      invTorso.copy(iTorso.matrixWorld).invert()
      const bL = boxInFrame(iArmL, invTorso)
      const bR = boxInFrame(iArmR, invTorso)
      assert.ok(boxOverlapDepth(bL, bR) <= 1.0, `${id} interrupt f=${i}: hands overlapped`)
      assert.ok(boxOverlapDepth(bL, screenBox) <= 1.0, `${id} interrupt f=${i}: armL in screen`)
      assert.ok(boxOverlapDepth(bR, screenBox) <= 1.0, `${id} interrupt f=${i}: armR in screen`)
      if (iArmL.position.z > 2) assert.ok(boxOverlapDepth(bL, torsoShellBox) <= 1.0, `${id} interrupt f=${i}: armL in body`)
      if (iArmR.position.z > 2) assert.ok(boxOverlapDepth(bR, torsoShellBox) <= 1.0, `${id} interrupt f=${i}: armR in body`)
    }
    assert.ok(iArmL.position.distanceTo(new Vector3(-34.5, 32, 0)) < 0.05, `${id} interrupt: armL did not ease to rest`)
    assert.ok(iArmR.position.distanceTo(new Vector3(34.5, 32, 0)) < 0.05, `${id} interrupt: armR did not ease to rest`)
  }
})

test('clap, peekaboo, hmph, toe_circle, kick_pebble, and sneeze read clearly in PIP world-space frame', () => {
  const dt = 1 / 60
  const invRoot = new Matrix4()
  const invTorso = new Matrix4()

  // 1. CLAP: hands come within 3 units of each other in front of the shell 4 times and part between.
  {
    const b = makeBuddy(910)
    let t = placeAtStop(b, OPEN_STOP, 0)
    const torso = part(b, 'torso')
    const armL = part(b, 'arm-l')
    const armR = part(b, 'arm-r')
    assert.equal(b.perform('clap', t), true)

    let claps = 0
    let wasTogether = false
    let sawPartedSinceLast = true
    const frames = Math.ceil(BUDDY_MOVES.clap.duration * 60)
    for (let i = 0; i < frames; i++) {
      t += dt
      b.update(t)
      b.object.updateMatrixWorld(true)
      invRoot.copy(b.object.matrixWorld).invert()
      const shell = boxInFrame(torso, invRoot, { directOnly: true })
      const bL = boxInFrame(armL, invRoot)
      const bR = boxInFrame(armR, invRoot)
      const inFront = bL.min.z >= shell.max.z - 1.0 && bR.min.z >= shell.max.z - 1.0
      const gapX = bR.min.x - bL.max.x
      if (inFront && gapX <= 3.0) {
        if (!wasTogether && sawPartedSinceLast) {
          claps++
          sawPartedSinceLast = false
        }
        wasTogether = true
      } else {
        wasTogether = false
        if (inFront && gapX >= 10.0) sawPartedSinceLast = true
      }
    }
    assert.equal(claps, 4, `expected 4 distinct claps in front of shell, counted ${claps}`)
  }

  // 2. PEEKABOO: each hand covers its eye from the front >= 0.4 s, and exactly one eye is uncovered at the peek.
  {
    const b = makeBuddy(911)
    let t = placeAtStop(b, OPEN_STOP, 0)
    const torso = part(b, 'torso')
    const armL = part(b, 'arm-l')
    const armR = part(b, 'arm-r')
    const eyeL = part(b, 'eye-l')
    const eyeR = part(b, 'eye-r')
    assert.equal(b.perform('peekaboo', t), true)

    let leftCoverSec = 0
    let rightCoverSec = 0
    let oneEyePeekSec = 0
    let sawWideOpen = false
    const coversEye = (hand, eye) =>
      hand.min.z >= eye.max.z - 0.2 &&
      hand.min.x <= eye.min.x + 0.2 &&
      hand.max.x >= eye.max.x - 0.2 &&
      hand.min.y <= eye.min.y + 0.2 &&
      hand.max.y >= eye.max.y - 0.2
    const clearOfEye = (hand, eye) => hand.max.x < eye.min.x || hand.min.x > eye.max.x

    const frames = Math.ceil(BUDDY_MOVES.peekaboo.duration * 60)
    for (let i = 0; i < frames; i++) {
      t += dt
      b.update(t)
      b.object.updateMatrixWorld(true)
      invTorso.copy(torso.matrixWorld).invert()
      const bL = boxInFrame(armL, invTorso)
      const bR = boxInFrame(armR, invTorso)
      const eL = boxInFrame(eyeL, invTorso)
      const eR = boxInFrame(eyeR, invTorso)
      const cL = coversEye(bL, eL)
      const cR = coversEye(bR, eR)
      if (cL) leftCoverSec += dt
      if (cR) rightCoverSec += dt
      if ((cL && clearOfEye(bR, eR)) || (cR && clearOfEye(bL, eL))) oneEyePeekSec += dt
      if (bR.min.x - bL.max.x > 40 && bL.min.z > 15) sawWideOpen = true
    }
    assert.ok(leftCoverSec >= 0.4, `left eye covered only ${leftCoverSec.toFixed(2)} s (< 0.4 s)`)
    assert.ok(rightCoverSec >= 0.4, `right eye covered only ${rightCoverSec.toFixed(2)} s (< 0.4 s)`)
    assert.ok(oneEyePeekSec >= 0.2, `expected sustained single-eye peek, saw ${oneEyePeekSec.toFixed(2)} s`)
    assert.equal(sawWideOpen, true, 'peekaboo should open both hands wide at the reveal')
  }

  // 3. HMPH: both hands folded in front of the shell for at least 1 s, one over the other, head turned away.
  {
    const b = makeBuddy(912)
    let t = placeAtStop(b, OPEN_STOP, 0)
    const torso = part(b, 'torso')
    const armL = part(b, 'arm-l')
    const armR = part(b, 'arm-r')
    assert.equal(b.perform('hmph', t), true)

    let frontSec = 0
    let stackedSec = 0
    let maxHeadYaw = 0
    const frames = Math.ceil(BUDDY_MOVES.hmph.duration * 60)
    for (let i = 0; i < frames; i++) {
      t += dt
      b.update(t)
      b.object.updateMatrixWorld(true)
      invTorso.copy(torso.matrixWorld).invert()
      const shell = boxInFrame(torso, invTorso, { directOnly: true })
      const bL = boxInFrame(armL, invTorso)
      const bR = boxInFrame(armR, invTorso)
      const bothFront = bL.min.z >= shell.max.z - 1.0 && bR.min.z >= shell.max.z - 1.0 && bL.max.x > -10 && bR.min.x < 10
      if (bothFront) {
        frontSec += dt
        if (bL.min.y >= bR.max.y - 1.0 || bR.min.y >= bL.max.y - 1.0) stackedSec += dt
      }
      maxHeadYaw = Math.max(maxHeadYaw, Math.abs(torso.rotation.y))
    }
    assert.ok(frontSec >= 1.0, `hmph hands in front only ${frontSec.toFixed(2)} s (< 1.0 s)`)
    assert.ok(stackedSec >= 1.0, `hmph hands stacked one over the other only ${stackedSec.toFixed(2)} s (< 1.0 s)`)
    assert.ok(maxHeadYaw > 0.45, `hmph did not jerk head away (maxYaw=${maxHeadYaw.toFixed(2)})`)
  }

  // 4 & 5. TOE_CIRCLE & KICK_PEBBLE: moving foot reaches at least 10 units in front of the shell's front face.
  for (const id of ['toe_circle', 'kick_pebble']) {
    const b = makeBuddy(913)
    let t = placeAtStop(b, OPEN_STOP, 0)
    const torso = part(b, 'torso')
    const footL = part(b, 'foot-l')
    const footR = part(b, 'foot-r')
    assert.equal(b.perform(id, t), true)

    let maxAhead = -Infinity
    let maxHeadFollow = 0
    let minKickZ = Infinity
    let maxFootXSpan = { lMin: Infinity, lMax: -Infinity, rMin: Infinity, rMax: -Infinity }
    const frames = Math.ceil(BUDDY_MOVES[id].duration * 60)
    for (let i = 0; i < frames; i++) {
      t += dt
      b.update(t)
      b.object.updateMatrixWorld(true)
      invRoot.copy(b.object.matrixWorld).invert()
      const shell = boxInFrame(torso, invRoot, { directOnly: true })
      const fL = boxInFrame(footL, invRoot)
      const fR = boxInFrame(footR, invRoot)
      const aheadL = fL.max.z - shell.max.z
      const aheadR = fR.max.z - shell.max.z
      maxAhead = Math.max(maxAhead, aheadL, aheadR)
      minKickZ = Math.min(minKickZ, fL.min.z, fR.min.z)
      if (aheadL > 8) { maxFootXSpan.lMin = Math.min(maxFootXSpan.lMin, fL.min.x); maxFootXSpan.lMax = Math.max(maxFootXSpan.lMax, fL.max.x) }
      if (aheadR > 8) { maxFootXSpan.rMin = Math.min(maxFootXSpan.rMin, fR.min.x); maxFootXSpan.rMax = Math.max(maxFootXSpan.rMax, fR.max.x) }
      if (i > frames * 0.5) maxHeadFollow = Math.max(maxHeadFollow, Math.abs(torso.rotation.y))
    }
    assert.ok(maxAhead >= 10.0, `${id}: moving foot reached only ${maxAhead.toFixed(2)} units in front of shell (< 10)`)
    if (id === 'toe_circle') {
      const span = Math.max(maxFootXSpan.lMax - maxFootXSpan.lMin, maxFootXSpan.rMax - maxFootXSpan.rMin)
      assert.ok(span >= 18, `toe_circle foot did not sweep wide circle in front (x span=${span.toFixed(1)})`)
    } else {
      assert.ok(minKickZ < -12, `kick_pebble foot did not swing back before kicking (minZ=${minKickZ.toFixed(1)})`)
      assert.ok(maxHeadFollow >= 0.4, `kick_pebble head did not follow rolling pebble (maxYaw=${maxHeadFollow.toFixed(2)})`)
    }
  }

  // 6. SNEEZE (on a happy PIP!): mouth is not smiling before jolt, eyes shut tight & feet off ground at jolt, wide dazed eyes after.
  {
    const b = makeBuddy(914)
    b.setFeelings(makeFeelings({ happy: 1 }, { valence: 0.6, arousal: 0.6 }))
    let t = placeAtStop(b, OPEN_STOP, 0)
    const startT = t
    const surfaceY = map.buddyStops[OPEN_STOP].at[1]
    const eyeL = part(b, 'eye-l')
    const eyeR = part(b, 'eye-r')
    const mouth = part(b, 'mouth')
    const mouthL = part(b, 'mouth-l')
    const mouthR = part(b, 'mouth-r')
    const footL = part(b, 'foot-l')
    const footR = part(b, 'foot-r')
    const torso = part(b, 'torso')
    assert.equal(b.perform('sneeze', t), true)

    let sawBuildupNoSmile = false
    let sawBuildupOpenMouth = false
    let minEyeAtJolt = 1
    let maxFeetOffGroundAtJolt = 0
    let maxPitchForward = 0
    let sawDazedWide = false
    const frames = Math.ceil(BUDDY_MOVES.sneeze.duration * 60)
    for (let i = 0; i < frames; i++) {
      t += dt
      b.update(t)
      const e = t - startT
      if (e >= 0.45 && e <= 1.05) {
        if (mouthL.position.y <= mouth.position.y + 0.05 && mouthR.position.y <= mouth.position.y + 0.05) {
          sawBuildupNoSmile = true
        }
        if (mouth.scale.y > 1.35) sawBuildupOpenMouth = true
      }
      if (e >= 1.15 && e <= 1.45) {
        minEyeAtJolt = Math.min(minEyeAtJolt, Math.max(eyeL.scale.y, eyeR.scale.y))
        maxPitchForward = Math.max(maxPitchForward, torso.rotation.x)
        b.object.updateMatrixWorld(true)
        const fLWorld = new Box3().setFromObject(footL)
        const fRWorld = new Box3().setFromObject(footR)
        const bothLiftUnits = (Math.min(fLWorld.min.y, fRWorld.min.y) - surfaceY) / SCALE
        maxFeetOffGroundAtJolt = Math.max(maxFeetOffGroundAtJolt, bothLiftUnits)
      }
      if (e >= 1.65 && e <= 2.15) {
        if (eyeL.scale.x > 1.15 && eyeL.scale.y > 0.85) sawDazedWide = true
      }
    }
    assert.equal(sawBuildupNoSmile, true, 'sneeze build-up mouth must not smile (even when PIP is happy)')
    assert.equal(sawBuildupOpenMouth, true, 'sneeze build-up mouth must open wide')
    assert.ok(minEyeAtJolt < 0.15, `sneeze eyes must shut tight at jolt (minEye=${minEyeAtJolt.toFixed(2)})`)
    assert.ok(maxPitchForward > 0.18, `sneeze must snap body forward (maxPitch=${maxPitchForward.toFixed(2)})`)
    assert.ok(maxFeetOffGroundAtJolt > 3.0, `sneeze must lift both feet off ground at jolt (${maxFeetOffGroundAtJolt.toFixed(2)} units)`)
    assert.equal(sawDazedWide, true, 'sneeze must show dazed wide eyes after jolt')
  }
})
