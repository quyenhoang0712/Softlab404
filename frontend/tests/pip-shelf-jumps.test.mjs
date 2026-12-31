import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export * as map from './src/room3d/scene/buddyMap';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as arch from './src/room3d/scene/architecture';
      export { shelfLevels } from './src/room3d/scene/props/library';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})

const { createDeskBuddy, map, layout, arch, shelfLevels, T } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
)

const DT = 1 / 60
const TOL = 0.003 // 3 mm collision tolerance
const MAX_POS_STEP = 0.06 // 6 cm per frame
const MAX_YAW_STEP = 0.35 // 0.35 rad per frame

// Measured real-model geometry of the left bookcase, turntable, and Porsche
const BOOKCASE_FRONT_X = -3.301
const BOOKCASE_BACK_X = -3.64
const WALL_Z0 = 1.201
const WALL_Z1 = 1.839
const LOWER_BOARD = new T.Box3(new T.Vector3(BOOKCASE_BACK_X, 0.485, WALL_Z0), new T.Vector3(BOOKCASE_FRONT_X, 0.523, WALL_Z1))
const UPPER_BOARD = new T.Box3(new T.Vector3(BOOKCASE_BACK_X, 1.129, WALL_Z0), new T.Vector3(BOOKCASE_FRONT_X, 1.168, WALL_Z1))
const CEILING_BOARD = new T.Box3(new T.Vector3(BOOKCASE_BACK_X, 1.448, WALL_Z0), new T.Vector3(BOOKCASE_FRONT_X, 1.487, WALL_Z1))
const RECORD_TOP_Y = 0.589
const BONNET_Y = 1.242
const DUST_X0 = -3.62
const DUST_Y0 = 0.647
const DUST_X1 = -3.44
const DUST_Y1 = 0.821
const DUST_Z0 = 1.35
const DUST_Z1 = 1.69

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

const shortestAngle = a => Math.atan2(Math.sin(a), Math.cos(a))

/** Visible body Box3, excluding invisible hitbox, contact shadow, and zap glow. */
function visibleBox(root, { excludeArms = false } = {}) {
  root.updateMatrixWorld(true)
  const box = new T.Box3()
  root.traverse(o => {
    if (!o.isMesh || !o.visible) return
    const n = o.name || ''
    const pn = o.parent?.name || ''
    if (/hitbox|shadow|zap-glow/.test(n) || /hitbox|shadow|zap-glow/.test(pn)) return
    if (excludeArms && (/pip-arm-/.test(n) || /pip-arm-/.test(pn))) return
    box.expandByObject(o)
  })
  return box
}

/** Feet Box3 (pip-foot-l and pip-foot-r). */
function feetBox(root) {
  root.updateMatrixWorld(true)
  const box = new T.Box3()
  for (const name of ['pip-foot-l', 'pip-foot-r']) {
    const part = root.getObjectByName(name)
    if (part) box.expandByObject(part)
  }
  return box
}

/** Torso shell Box3 (pip-torso shell without antenna/arms). */
function torsoBox(root) {
  root.updateMatrixWorld(true)
  const torso = root.getObjectByName('pip-torso')
  const box = new T.Box3()
  if (torso) {
    for (const child of torso.children) {
      if (child.isMesh && child.visible && !/hitbox|shadow|zap-glow/.test(child.name)) box.expandByObject(child)
    }
  }
  return box
}

function overlapDepth(a, b) {
  const ox = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x)
  const oy = Math.min(a.max.y, b.max.y) - Math.max(a.min.y, b.min.y)
  const oz = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z)
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0
}

/** Checks whether AABB `b` intersects the inclined dust cover sheet with `tol` tolerance. */
function hitsDustCover(b, tol = TOL) {
  if (b.max.z <= DUST_Z0 + tol || b.min.z >= DUST_Z1 - tol) return false
  const xa = Math.max(b.min.x + tol, DUST_X0)
  const xb = Math.min(b.max.x - tol, DUST_X1)
  if (xa >= xb) return false
  const yAt = x => DUST_Y0 + ((DUST_Y1 - DUST_Y0) * (x - DUST_X0)) / (DUST_X1 - DUST_X0)
  const sheetLo = yAt(xa)
  const sheetHi = yAt(xb)
  return b.max.y - tol > sheetLo && b.min.y + tol < sheetHi
}

/** Asserts that PIP's visible body stays clear of left bookcase boards, inner walls, dust cover, and ceiling. */
function assertBookcaseClearance(buddy, label, { allowHandsOnUpperEdge = false } = {}) {
  const full = visibleBox(buddy.object)
  const noArms = visibleBox(buddy.object, { excludeArms: true })

  // Lower shelf board
  const dLower = overlapDepth(full, LOWER_BOARD)
  assert.ok(dLower <= TOL, `${label}: inside lower board by ${(dLower * 1000).toFixed(1)} mm (box=${JSON.stringify(full.min.toArray().map(v => +v.toFixed(3)))}..${JSON.stringify(full.max.toArray().map(v => +v.toFixed(3)))})`)

  // Upper shelf board: only hands may touch the front edge while hanging
  const upperCheckBox = allowHandsOnUpperEdge ? noArms : full
  const dUpper = overlapDepth(upperCheckBox, UPPER_BOARD)
  assert.ok(dUpper <= TOL, `${label}: body inside upper board by ${(dUpper * 1000).toFixed(1)} mm (box=${JSON.stringify(upperCheckBox.min.toArray().map(v => +v.toFixed(3)))}..${JSON.stringify(upperCheckBox.max.toArray().map(v => +v.toFixed(3)))})`)
  if (allowHandsOnUpperEdge) {
    // Even arms may only touch the front edge (never penetrate deeper than 1.5 cm into the board thickness).
    assert.ok(full.min.x >= BOOKCASE_FRONT_X - 0.015, `${label}: hands too deep past upper edge: min.x=${full.min.x.toFixed(4)}`)
  }

  // Board above Porsche (underside y 1.448): antenna included
  const dCeil = overlapDepth(full, CEILING_BOARD)
  assert.ok(dCeil <= TOL, `${label}: inside ceiling board above Porsche by ${(dCeil * 1000).toFixed(1)} mm (max.y=${full.max.y.toFixed(4)}, min.x=${full.min.x.toFixed(4)})`)

  // Inner side walls of bookcase whenever body enters behind front edge
  if (full.min.x < BOOKCASE_FRONT_X - TOL && full.max.y > 0.45) {
    assert.ok(full.min.z >= WALL_Z0 - TOL, `${label}: inside low-z bookcase wall (min.z=${full.min.z.toFixed(4)} < ${WALL_Z0})`)
    assert.ok(full.max.z <= WALL_Z1 + TOL, `${label}: inside high-z bookcase wall (max.z=${full.max.z.toFixed(4)} > ${WALL_Z1})`)
  }

  // Dust cover inclined sheet
  assert.equal(hitsDustCover(full, TOL), false, `${label}: hit open dust cover sheet (box=${JSON.stringify(full.min.toArray().map(v => +v.toFixed(4)))}..${JSON.stringify(full.max.toArray().map(v => +v.toFixed(4)))})`)
}

/** Moves buddy to stop index `stopIdx` cleanly and returns current time. */
function moveToStop(buddy, stopIdx, t0 = 0) {
  let t = t0
  buddy.setRoutine('stay')
  buddy.update(t)
  if (buddy.standingAt() === stopIdx) return t
  assert.equal(buddy.visit(stopIdx, t), true, `could not visit stop ${map.buddyStops[stopIdx].name}`)
  for (let i = 0; i < 60 * 120 && buddy.standingAt() !== stopIdx; i++) {
    t += DT
    buddy.update(t)
  }
  assert.equal(buddy.standingAt(), stopIdx, `never arrived at stop ${map.buddyStops[stopIdx].name}`)
  // Let facing settle while holding PIP at the stop
  for (let i = 0; i < 45; i++) {
    t += DT
    buddy.attend(t)
    buddy.update(t)
  }
  assert.equal(buddy.standingAt(), stopIdx, `drifted off stop ${map.buddyStops[stopIdx].name}`)
  return t
}

test('turntable scene at 60 fps (music ON and OFF): clear of dust cover, boards, walls & tonearm, feet within 4 mm of record, smooth motion', () => {
  for (const musicOn of [true, false]) {
    const b = make(musicOn ? 31 : 32)
    b.setMusicPlaying(musicOn)
    let t = moveToStop(b, map.BUDDY_PROPS.turntable.stop, 0)
    b.setRoutine('free')
    let started = false
    assert.equal(b.interactProp('turntable', t, { onStart: () => { started = true } }), true)

    let prevPos = b.object.position.clone()
    let prevYaw = b.object.rotation.y
    let maxStep = 0
    let maxYawStep = 0
    let onRecordFrames = 0
    let maxFootErr = 0
    let totalYawSpin = 0
    let maxBowPitch = 0
    let sawWhirl = false
    const torso = b.object.getObjectByName('pip-torso')
    const armL = b.object.getObjectByName('pip-arm-l')
    const armR = b.object.getObjectByName('pip-arm-r')
    const perch = map.BUDDY_PROPS.turntable.perch

    for (let i = 0; i < 60 * 25 && b.propActivity() === 'turntable'; i++) {
      t += DT
      b.update(t)
      const p = b.object.position
      const step = p.distanceTo(prevPos)
      const dYaw = Math.abs(shortestAngle(b.object.rotation.y - prevYaw))
      maxStep = Math.max(maxStep, step)
      maxYawStep = Math.max(maxYawStep, dYaw)
      assert.ok(step <= MAX_POS_STEP, `turntable(music=${musicOn}) frame ${i}: pos step ${(step * 100).toFixed(2)} cm > 6 cm`)
      assert.ok(dYaw <= MAX_YAW_STEP, `turntable(music=${musicOn}) frame ${i}: yaw step ${dYaw.toFixed(3)} rad > 0.35 rad`)
      prevPos.copy(p)
      prevYaw = b.object.rotation.y

      assertBookcaseClearance(b, `turntable(music=${musicOn}) frame ${i}`)

      const onRec = started && Math.hypot(p.x - perch[0], p.z - perch[2]) < 0.005 && Math.abs(p.y - RECORD_TOP_Y) < 0.002
      if (onRec) {
        onRecordFrames++
        const fb = feetBox(b.object)
        // Lowest planted foot stays within 4 mm of the record's top (0.589)
        const footErr = Math.abs(fb.min.y - RECORD_TOP_Y)
        maxFootErr = Math.max(maxFootErr, footErr)
        assert.ok(footErr <= 0.004, `turntable(music=${musicOn}) frame ${i}: feet ${(footErr * 1000).toFixed(1)} mm from record top ${RECORD_TOP_Y}`)
        // Clear of tonearm on the low-z side (tonearm reaches at most z=1.50 at x=-3.355)
        assert.ok(fb.min.z >= 1.505, `turntable(music=${musicOn}) frame ${i}: feet encroached on tonearm zone (min.z=${fb.min.z.toFixed(4)})`)
        totalYawSpin += dYaw
        maxBowPitch = Math.max(maxBowPitch, torso.rotation.x)
        if (Math.abs(armL.rotation.z) > 0.6 && Math.abs(armR.rotation.z) > 0.6 && Math.abs(armL.rotation.x - armR.rotation.x) > 0.8) sawWhirl = true
      }
    }

    assert.equal(b.propActivity(), null, `turntable(music=${musicOn}) did not finish`)
    assert.equal(b.standingAt(), map.BUDDY_PROPS.turntable.stop, `turntable(music=${musicOn}) did not end on floor stop`)
    assert.equal(started, true, `turntable(music=${musicOn}) onStart never fired`)
    assert.ok(onRecordFrames > 300, `turntable(music=${musicOn}) spent too few frames on record (${onRecordFrames})`)
    if (musicOn) {
      assert.ok(totalYawSpin > Math.PI * 2, `music ON should include full pirouette (totalYawSpin=${totalYawSpin.toFixed(2)})`)
      assert.ok(sawWhirl, 'music ON should include arms whirling balance recovery')
      assert.ok(maxBowPitch > 0.3, `music ON should include proud bow (maxBowPitch=${maxBowPitch.toFixed(2)})`)
    } else {
      assert.ok(totalYawSpin < Math.PI * 1.5, `music OFF should only stand and groove, no pirouette (totalYawSpin=${totalYawSpin.toFixed(2)})`)
    }
    assert.ok(maxFootErr <= 0.004)
    assert.ok(maxStep <= MAX_POS_STEP)
    assert.ok(maxYawStep <= MAX_YAW_STEP)
  }
})

test('Porsche scene at 60 fps: leaps in front of boards, hangs & heaves, sits on bonnet within 1.5 cm under ceiling, drops & lands smoothly', () => {
  const b = make(41)
  let t = moveToStop(b, map.BUDDY_PROPS.porsche.stop, 0)
  b.setRoutine('free')
  let started = false
  let startedY = 0
  assert.equal(b.interactProp('porsche', t, { onStart: () => { started = true; startedY = b.object.position.y } }), true)

  let prevPos = b.object.position.clone()
  let prevYaw = b.object.rotation.y
  let sawHang = false
  let sawSitOnBonnet = false
  let maxSitErr = 0
  let maxTopYInShelf = 0
  let minRoll = Infinity
  let maxRoll = -Infinity
  let minPitch = Infinity
  let maxPitch = -Infinity
  let sawTriumphArm = false
  let sawDeepSquash = false
  let sawHeadShake = false
  const torso = b.object.getObjectByName('pip-torso')
  const armR = b.object.getObjectByName('pip-arm-r')
  const perch = map.BUDDY_PROPS.porsche.perch

  for (let i = 0; i < 60 * 30 && b.propActivity() === 'porsche'; i++) {
    t += DT
    b.update(t)
    const p = b.object.position
    const step = p.distanceTo(prevPos)
    const dYaw = Math.abs(shortestAngle(b.object.rotation.y - prevYaw))
    assert.ok(step <= MAX_POS_STEP, `porsche frame ${i}: pos step ${(step * 100).toFixed(2)} cm > 6 cm`)
    assert.ok(dYaw <= MAX_YAW_STEP, `porsche frame ${i}: yaw step ${dYaw.toFixed(3)} rad > 0.35 rad`)
    prevPos.copy(p)
    prevYaw = b.object.rotation.y

    // Hanging / heaving / lowering in front of the upper board edge (below board top y 1.168)
    const nearEdgeHang = p.x > BOOKCASE_FRONT_X && p.x < -3.18 && p.y > 0.9 && p.y < 1.17
    if (nearEdgeHang && p.y < 1.03) sawHang = true
    assertBookcaseClearance(b, `porsche frame ${i}`, { allowHandsOnUpperEdge: nearEdgeHang })

    const full = visibleBox(b.object)
    if (full.min.x < BOOKCASE_FRONT_X - TOL) {
      maxTopYInShelf = Math.max(maxTopYInShelf, full.max.y)
    }

    const onBonnet = Math.hypot(p.x - perch[0], p.z - perch[2]) < 0.01 && Math.abs(p.y - BONNET_Y) < 0.02
    if (onBonnet) {
      sawSitOnBonnet = true
      const tb = torsoBox(b.object)
      const sitErr = Math.abs(tb.min.y - BONNET_Y)
      maxSitErr = Math.max(maxSitErr, sitErr)
      assert.ok(sitErr <= 0.015, `porsche frame ${i}: seated torso bottom ${tb.min.y.toFixed(4)} is ${(sitErr * 100).toFixed(2)} cm from bonnet ${BONNET_Y}`)
      minRoll = Math.min(minRoll, torso.rotation.z)
      maxRoll = Math.max(maxRoll, torso.rotation.z)
      minPitch = Math.min(minPitch, torso.rotation.x)
      maxPitch = Math.max(maxPitch, torso.rotation.x)
      if (armR.rotation.z > 0.85 && armR.rotation.x < -1.8) sawTriumphArm = true
    }

    if (started && p.y < 0.02 && torso.scale.y < 0.85) sawDeepSquash = true
    if (started && p.y < 0.02 && Math.abs(torso.rotation.y) > 0.25) sawHeadShake = true
  }

  assert.equal(b.propActivity(), null, 'porsche scene did not finish')
  assert.equal(b.standingAt(), map.BUDDY_PROPS.porsche.stop, 'porsche scene did not end on floor stop')
  assert.equal(started, true, 'porsche onStart (lights flash) never fired')
  assert.ok(Math.abs(startedY - BONNET_Y) < 0.01, `porsche lights should flash on sit-down (y=${startedY.toFixed(3)})`)
  assert.equal(sawHang, true, 'PIP should hang from the upper shelf edge')
  assert.equal(sawSitOnBonnet, true, 'PIP should sit on the Porsche bonnet')
  assert.ok(maxSitErr <= 0.015)
  assert.ok(maxTopYInShelf <= 1.448 + TOL, `PIP exceeded ceiling inside shelf: ${maxTopYInShelf.toFixed(4)}`)
  assert.ok(maxRoll - minRoll > 0.4, `PIP should lean into left and right bends (span=${(maxRoll - minRoll).toFixed(2)})`)
  assert.ok(minPitch < -0.1, `head should throw back at pull-away (minPitch=${minPitch.toFixed(2)})`)
  assert.ok(maxPitch > 0.25, `PIP should duck under a bend (maxPitch=${maxPitch.toFixed(2)})`)
  assert.equal(sawTriumphArm, true, 'PIP should raise one hand in triumph')
  assert.equal(sawDeepSquash, true, 'PIP should land on the floor with a deep squash')
  assert.equal(sawHeadShake, true, 'PIP should shake its head after landing')
})

test('interrupting turntable and Porsche at 20 moments always brings PIP safely to a floor stop with zero teleport', () => {
  const interrupts = [
    (b, t) => b.react('click', t),
    (b, t) => b.toggleDock(t),
    (b) => b.setBattery(0.05, false),
    (b) => b.setRoutine('sleep'),
    (b) => b.setRoutine('stay'),
    (b, t) => b.visit(map.buddyStops.findIndex(s => s.name === 'rug-middle'), t),
    (b) => b.setReducedMotion(true),
    (b, t) => b.interactProp('lamp', t),
    (b, t) => b.react('startle', t),
    (b, t) => b.react('tickle', t),
  ]

  // 10 moments across turntable + 10 moments across Porsche = 20 interrupt moments
  const cases = [
    ...Array.from({ length: 10 }, (_, k) => ({ kind: 'turntable', delay: 0.4 + k * 0.95, irq: interrupts[k] })),
    ...Array.from({ length: 10 }, (_, k) => ({ kind: 'porsche', delay: 0.4 + k * 1.15, irq: interrupts[k] })),
  ]
  assert.equal(cases.length, 20)

  for (let idx = 0; idx < cases.length; idx++) {
    const { kind, delay, irq } = cases[idx]
    const b = make(100 + idx)
    b.setMusicPlaying(true)
    const stopIdx = map.BUDDY_PROPS[kind].stop
    let t = moveToStop(b, stopIdx, 0)
    b.setRoutine('free')
    assert.equal(b.interactProp(kind, t), true)

    // Advance into the scene up to the interrupt moment
    const runFrames = Math.round(delay * 60)
    for (let i = 0; i < runFrames && b.propActivity() === kind; i++) {
      t += DT
      b.update(t)
    }

    const posBefore = b.object.position.clone()
    irq(b, t)
    // Immediate call must NEVER teleport PIP to the floor
    assert.ok(b.object.position.distanceTo(posBefore) < 0.001, `case ${idx} (${kind}@${delay.toFixed(2)}s): teleported inside interrupt call`)

    let prevPos = b.object.position.clone()
    let prevYaw = b.object.rotation.y
    let reachedFloorStop = false
    for (let i = 0; i < 60 * 60; i++) {
      t += DT
      b.update(t)
      const p = b.object.position
      const step = p.distanceTo(prevPos)
      const dYaw = Math.abs(shortestAngle(b.object.rotation.y - prevYaw))
      assert.ok(step <= MAX_POS_STEP, `case ${idx} (${kind}@${delay.toFixed(2)}s) frame ${i}: teleport/step ${(step * 100).toFixed(2)} cm`)
      assert.ok(dYaw <= MAX_YAW_STEP, `case ${idx} (${kind}@${delay.toFixed(2)}s) frame ${i}: yaw snap ${dYaw.toFixed(3)} rad`)
      prevPos.copy(p)
      prevYaw = b.object.rotation.y

      // Keep checking left bookcase clearance while near the bookcase
      if (p.x < -2.6 && p.z > 1.1) {
        const nearEdgeHang = kind === 'porsche' && p.x > BOOKCASE_FRONT_X && p.x < -3.18 && p.y > 0.9 && p.y < 1.17
        assertBookcaseClearance(b, `irq ${idx} (${kind}@${delay.toFixed(2)}s) frame ${i}`, { allowHandsOnUpperEdge: nearEdgeHang })
      }

      const st = b.standingAt()
      if (st !== null && map.buddyStops[st].zone === 'floor' && b.propActivity() !== kind) {
        reachedFloorStop = true
        break
      }
      // If routed all the way home to dock (0), PIP passed through floor stops on its way down.
      if (st === 0 && b.propActivity() !== kind) {
        reachedFloorStop = true
        break
      }
    }
    assert.equal(reachedFloorStop, true, `case ${idx} (${kind}@${delay.toFixed(2)}s): stuck on shelf or never reached a floor stop (pos=${b.object.position.toArray().map(v => +v.toFixed(3))})`)
  }

  // rest() and routine('away') put PIP cleanly home immediately
  for (const fn of [b => b.rest(), b => b.setRoutine('away')]) {
    const b = make(201)
    let t = moveToStop(b, map.BUDDY_PROPS.porsche.stop, 0)
    b.interactProp('porsche', t)
    for (let i = 0; i < 60 * 5; i++) { t += DT; b.update(t) }
    fn(b)
    assert.equal(b.docked(), true)
    assert.equal(b.propActivity(), null)
    assert.deepEqual(b.object.position.toArray(), map.buddyStops[0].at)
  }
})

test('every jump path in buddyPaths (both directions) clears all boards, tops, walls, and obstacles at 60 fps with no mid-air turning', () => {
  // Build solid boxes for every board, desk top, bench top, bookcase wall, and surface obstacle
  const deskTopBox = new T.Box3(new T.Vector3(-3.67, 0.7, -2.46), new T.Vector3(-2.89, 0.75, 0.89))
  const benchTopBox = new T.Box3(new T.Vector3(-1.74, 0.7, -1.895), new T.Vector3(-0.84, 0.75, 0.655))
  const backShelf0 = new T.Box3(new T.Vector3(0.255, (shelfLevels[0] - 0.03) * arch.bookcaseScale, -2.82), new T.Vector3(0.975, (shelfLevels[0] + 0.03) * arch.bookcaseScale, -2.396))
  const backShelf1 = new T.Box3(new T.Vector3(0.255, (shelfLevels[1] - 0.03) * arch.bookcaseScale, -2.82), new T.Vector3(0.975, (shelfLevels[1] + 0.03) * arch.bookcaseScale, -2.396))
  const backShelf2 = new T.Box3(new T.Vector3(0.255, (shelfLevels[2] - 0.03) * arch.bookcaseScale, -2.82), new T.Vector3(0.975, (shelfLevels[2] + 0.03) * arch.bookcaseScale, -2.396))
  const backWallL = new T.Box3(new T.Vector3(0.255, 0, -2.82), new T.Vector3(0.296, 2.15, -2.41))
  const backWallR = new T.Box3(new T.Vector3(0.934, 0, -2.82), new T.Vector3(0.975, 2.15, -2.41))
  const jerseyBox = new T.Box3(new T.Vector3(arch.backBookcaseX - 0.102, 0.842, -2.8), new T.Vector3(arch.backBookcaseX + 0.102, 0.842 + 0.255, -2.64))

  const solids = [
    ['cv-desk', deskTopBox],
    ['lab-bench', benchTopBox],
    ['back-shelf-0', backShelf0],
    ['back-shelf-1', backShelf1],
    ['back-shelf-2', backShelf2],
    ['back-wall-L', backWallL],
    ['back-wall-R', backWallR],
    ['jersey', jerseyBox],
  ]
  const circles = []
  for (const o of map.topObstacles) {
    if (o.rect) {
      solids.push([`top:${o.name}`, new T.Box3(new T.Vector3(o.rect.x0, 0.75, o.rect.z0), new T.Vector3(o.rect.x1, 1.15, o.rect.z1))])
    } else if (o.circle) {
      circles.push({ name: `top:${o.name}`, x: o.circle.x, z: o.circle.z, r: o.circle.r, y0: 0.75, y1: 1.15 })
    }
  }

  const jumpPaths = map.buddyPaths.filter(p => p.kind === 'jump')
  assert.ok(jumpPaths.length >= 9)

  for (const path of jumpPaths) {
    for (const [fromIdx, toIdx] of [[path.a, path.b], [path.b, path.a]]) {
      const A = map.buddyStops[fromIdx]
      const B = map.buddyStops[toIdx]
      const label = `${A.name} -> ${B.name}`
      // Isolate the two stops and their single jump edge so every jump arc is exercised directly.
      const b = createDeskBuddy({
        stops: [A, B],
        paths: [{ a: 0, b: 1, kind: 'jump' }],
        surfaceBelow: map.surfaceBelow,
        isWalkClear: map.isWalkClear,
        viewYaw: map.buddyViewYaw,
        height: layout.buddyHeight,
        seed: 55,
      })
      let t = 0
      b.update(t)
      assert.equal(b.visit(1, t), true, `${label}: visit failed`)

      let prevPos = b.object.position.clone()
      let prevYaw = b.object.rotation.y
      let airYaw = null
      let sawAir = false

      for (let i = 0; i < 60 * 6 && b.standingAt() !== 1; i++) {
        t += DT
        b.update(t)
        const p = b.object.position
        const step = p.distanceTo(prevPos)
        const dYaw = Math.abs(shortestAngle(b.object.rotation.y - prevYaw))
        assert.ok(step <= MAX_POS_STEP, `${label} frame ${i}: pos step ${(step * 100).toFixed(2)} cm`)
        assert.ok(dYaw <= MAX_YAW_STEP, `${label} frame ${i}: yaw step ${dYaw.toFixed(3)} rad`)

        // Airborne: must not turn in mid-air
        const inAir = Math.hypot(p.x - A.at[0], p.z - A.at[2]) > 0.01 && Math.hypot(p.x - B.at[0], p.z - B.at[2]) > 0.01
        if (inAir) {
          sawAir = true
          if (airYaw === null) airYaw = b.object.rotation.y
          assert.ok(Math.abs(shortestAngle(b.object.rotation.y - airYaw)) < 1e-4, `${label} frame ${i}: turned in mid-air`)
        }

        const pbox = visibleBox(b.object)
        for (const [sname, sbox] of solids) {
          const d = overlapDepth(pbox, sbox)
          assert.ok(d <= TOL, `${label} frame ${i}: penetrated ${sname} by ${(d * 1000).toFixed(1)} mm`)
        }
        for (const c of circles) {
          if (pbox.max.y <= c.y0 + TOL || pbox.min.y >= c.y1 - TOL) continue
          const cx = Math.max(pbox.min.x, Math.min(c.x, pbox.max.x))
          const cz = Math.max(pbox.min.z, Math.min(c.z, pbox.max.z))
          const pen = c.r - Math.hypot(cx - c.x, cz - c.z)
          assert.ok(pen <= TOL, `${label} frame ${i}: penetrated ${c.name} by ${(pen * 1000).toFixed(1)} mm`)
        }

        prevPos.copy(p)
        prevYaw = b.object.rotation.y
      }
      assert.equal(sawAir, true, `${label}: never became airborne`)
      assert.equal(b.standingAt(), 1, `${label}: never arrived`)
    }
  }
})
