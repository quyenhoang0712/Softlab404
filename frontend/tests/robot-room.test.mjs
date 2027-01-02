import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { makeRoom } from './src/room3d/scene/room';
      export { createRoomMotion } from './src/room3d/scene/roomMotion';
      export * as arch from './src/room3d/scene/architecture';
      export { mountGlbProps, PROP_SPECS } from './src/room3d/scene/props/hybridProps';
      export { glbSource } from './src/room3d/scene/props/loadGlbProp';
      export * from './src/room3d/scene/props/robotWorkshop';
      export { ROBOT_DRAWER_TRAVEL } from './src/room3d/scene/props/robotDrawers';
      export { ROBOT_SLOTS } from './src/shared/robot/robotParts';
      export { newRobot } from './src/shared/robot/robotData';
      export { ASSEMBLY_ORDER, ROBOT_DRAWERS } from './src/room3d/lab/robot/workshop';
      export { findInteractiveTarget, shown } from './src/room3d/scene/hitbox';
      export { INTERACTIVE_REGISTRY } from './src/room3d/lab/interactions';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const { T, arch } = m
// What the .glb loader asks of a browser.
globalThis.self ??= globalThis
const MAT = arch.labBenchSize.height + arch.labBenchMat.thickness
const CHOSEN = { head: 'goggles', body: 'toolbox', wheels: 'duo', arms: 'claw' }
const nothing = { version: 3, chosen: {}, robot: null }

/** A robot whose brain is in. */
const awakeOne = (other = {}) => ({ ...m.newRobot({ ...CHOSEN, ...other }, 1), brain: true })

function makeLab() {
  const ctx = new Proxy(function () {}, {
    get: (_, key) => (key === 'canvas' ? { width: 4, height: 4 } : key === 'measureText' ? () => ({ width: 10 }) : ctx),
    apply: () => ctx,
    set: () => true,
  })
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }
  try {
    const lab = m.makeRoom({ accentLights: false })
    lab.room.updateMatrixWorld(true)
    return lab
  } finally {
    delete globalThis.document
  }
}
/** Runs the workshop for `seconds`, `look` after every step; the last step's report. */
function run(lab, from, seconds, look = () => {}, calm = false) {
  let step
  for (let i = 0; i <= Math.round(seconds * 60); i++) {
    lab.motion?.update(from + i / 60, { live: false, still: true })
    step = lab.workshop.step(from + i / 60, calm)
    look(step, i / 60)
    if (step.finished) break
  }
  return step
}

test('a click on a labelled front is that drawer’s; it slides out with its three parts, and the one before it goes in', () => {
  const lab = makeLab()
  lab.workshop.show(nothing)
  for (const slot of m.ROBOT_SLOTS) {
    const id = m.ROBOT_DRAWERS[slot]
    const { group } = lab.workshop.drawerOf(slot)
    const anchor = new T.Vector3(...m.INTERACTIVE_REGISTRY[id].anchor)
    const hits = new T.Raycaster(anchor.clone().add(new T.Vector3(0.4, 0, 0)), new T.Vector3(-1, 0, 0), 0, 0.6).intersectObject(lab.room, true).filter(hit => m.shown(hit.object))
    assert.equal(m.findInteractiveTarget(hits.find(hit => m.findInteractiveTarget(hit.object).id)?.object ?? null).id, id)
    assert.ok(lab.workshop.partsOf(slot).every(part => !part.object.visible), 'parts drawn in a shut drawer')
    lab.workshop.open(slot)
    run(lab, 10 * (1 + m.ROBOT_SLOTS.indexOf(slot)), 1)
    assert.ok(Math.abs(group.position.x - m.ROBOT_DRAWER_TRAVEL) < 1e-9)
    assert.equal(lab.workshop.partsOf(slot).filter(part => part.object.visible).length, 3)
    for (const other of m.ROBOT_SLOTS) if (other !== slot) assert.equal(lab.workshop.drawerOf(other).group.position.x, 0, `${other} stays out`)
    // Looked at from above, each part is there to be clicked, and is itself.
    lab.room.updateMatrixWorld(true)
    for (const { id: part, object } of lab.workshop.partsOf(slot)) {
      const box = new T.Box3().setFromObject(object), at = box.getCenter(new T.Vector3())
      const ray = new T.Raycaster(at.clone().add(new T.Vector3(1.4, 2.1, 0)), new T.Vector3(-1.4, -2.1, 0).normalize())
      assert.deepEqual(lab.workshop.partHit(ray.intersectObject(lab.room, true)), { slot, id: part })
    }
  }
})

test('a part that is chosen stands out of the foam, and goes back when it is not', () => {
  const lab = makeLab()
  lab.workshop.show(nothing)
  lab.workshop.open('head')
  run(lab, 1, 1)
  const head = lab.workshop.partsOf('head').find(part => part.id === 'screen').object
  const low = head.position.y
  lab.workshop.show({ ...nothing, chosen: { head: 'screen' } })
  run(lab, 3, 1)
  assert.ok(head.position.y > low + 0.02)
  lab.workshop.show(nothing)
  run(lab, 5, 1)
  assert.ok(Math.abs(head.position.y - low) < 1e-9)
})

/** The arm’s boom and what is at its far end, in the world: the meshes that the nod moves. */
function gripperOf(arm) {
  const points = []
  const v = new T.Vector3()
  arm.updateWorldMatrix(true, true)
  arm.traverseVisible(o => {
    if (!o.isMesh || o.userData.hitbox) return
    const at = o.geometry.attributes.position
    for (let i = 0; i < at.count; i += 2) points.push(v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).clone())
  })
  return points
}

async function buildsIt(lab, arm) {
  lab.motion = m.createRoomMotion(lab.rig, 0)
  lab.workshop.show({ ...nothing, chosen: CHOSEN })
  run(lab, 1, 0.1)
  const tray = lab.room.getObjectByName('bench-parts-tray')
  assert.ok(lab.workshop.assemble())
  const seen = [], far = []
  let closed = 0
  const last = run(lab, 1.1, m.ASSEMBLY_S + 1, (step, t) => {
    if (step.part && seen.at(-1) !== step.part) seen.push(step.part)
    const pose = m.assemblyPose(t)
    const index = Math.floor((t - m.INTRO_S) / m.PART_S), s = t - m.INTRO_S - index * m.PART_S
    // As it closes on a part, and as it lets go of it.
    if (index >= 0 && index < 4 && ([0.6, 1.42].some(at => Math.abs(s - at) < 1 / 120))) {
      closed += 1
      lab.room.updateMatrixWorld(true)
      const object = lab.workshop.robot.getObjectByName(`robot-${pose.part}-${CHOSEN[pose.part]}`)
      const box = new T.Box3().setFromObject(object)
      const reach = gripperOf(arm)
      const near = Math.min(...reach.map(point => box.distanceToPoint(point)))
      if (near > 0.035) far.push(`${pose.part} at ${s.toFixed(2)}: ${near.toFixed(3)} m`)
      const lowest = Math.min(...reach.map(point => point.y))
      assert.ok(lowest > MAT - 0.012, `the arm goes ${((MAT - lowest) * 1000).toFixed(0)} mm into the mat at the ${pose.part}`)
    }
  })
  assert.equal(closed, 8)
  assert.deepEqual(far, [], 'the gripper is not at the part')
  assert.deepEqual(seen, [...m.ASSEMBLY_ORDER])
  assert.ok(last.finished)
  // It stands on the mat, upright, in its place; the tray has made room.
  const { robot } = lab.workshop
  assert.deepEqual([robot.position.x, robot.position.z], [arch.ROBOT_BENCH_SPOT.x, arch.ROBOT_BENCH_SPOT.z])
  lab.room.updateMatrixWorld(true)
  const own = new T.Box3()
  robot.traverseVisible(o => { if (o.isMesh && !o.userData.hitbox) own.expandByObject(o) })
  assert.ok(Math.abs(own.min.y - MAT) < 0.003 && own.max.y - own.min.y > 0.24, 'it does not stand on the mat')
  assert.ok(!own.intersectsBox(new T.Box3().setFromObject(tray)), 'it stands in the parts tray')
  // And it takes a click.
  const ray = new T.Raycaster(own.getCenter(new T.Vector3()).add(new T.Vector3(1, 1, 1)), new T.Vector3(-1, -1, -1).normalize())
  assert.equal(m.findInteractiveTarget(ray.intersectObject(lab.room, true).find(hit => m.shown(hit.object) && m.findInteractiveTarget(hit.object).id).object).id, 'my-robot')
}

const armSlot = lab => lab.propSlots.find(slot => slot.id === 'robotArm')

test('the built-in arm puts the robot together: it holds each part where it fits, and the robot stands', async () => {
  const lab = makeLab()
  await buildsIt(lab, armSlot(lab).fallback[0])
})

test('so does the bought arm, whose gripper reaches another way', async () => {
  const lab = makeLab(), slot = armSlot(lab)
  const source = m.glbSource(async url => new Response(await readFile(new URL(`../public${url}`, import.meta.url))))
  // No picture can be decoded here; the shapes are all this asks for.
  const { warn, error } = console
  console.warn = console.error = () => {}
  await new Promise(resolve => {
    m.mountGlbProps([slot], { skipHeavy: false, delay: 0, source, onChange: () => {}, onProgress: p => { if (p.settled === p.total) resolve() } })
  })
  Object.assign(console, { warn, error })
  const model = slot.parent.children.find(o => o.name === m.PROP_SPECS.robotArm.url)
  assert.ok(model, `the arm did not load: ${slot.parent.children.map(o => o.name)} ${m.PROP_SPECS.robotArm.url}`)
  await buildsIt(lab, model)
})

test('a robot that was built before stands there from the start, awake, and is gone once it is taken apart', () => {
  const lab = makeLab()
  const robot = awakeOne()
  lab.workshop.show({ ...nothing, robot })
  assert.ok(lab.workshop.robot.getObjectByName('robot-brain').visible)
  const tray = lab.room.getObjectByName('bench-parts-tray')
  assert.ok(lab.workshop.robot.visible && Math.abs(tray.position.x - (arch.TRAY_ASIDE.x - arch.ROBOT_BENCH_SPOT.x)) < 1e-9)
  assert.equal(lab.workshop.assemble(), false)
  lab.workshop.show(nothing)
  run(lab, 1, 2)
  assert.equal(lab.workshop.robot.visible, false)
  assert.ok(Math.hypot(tray.position.x, tray.position.z) < 1e-9, 'the tray did not come back')
  for (const slot of m.ROBOT_SLOTS) for (const { object } of lab.workshop.partsOf(slot)) assert.equal(object.parent, lab.workshop.drawerOf(slot).group)
})

test('with reduced motion, and when hurried, the robot is there at once', () => {
  for (const calm of [true, false]) {
    const lab = makeLab()
    lab.workshop.show({ ...nothing, chosen: CHOSEN })
    lab.workshop.assemble()
    if (!calm) lab.workshop.hurry()
    let steps = 0
    assert.ok(run(lab, 1, 1, () => { steps += 1 }, calm).finished)
    assert.ok(steps <= 2, `${steps} steps`)
    assert.equal(lab.workshop.robot.position.y, MAT)
  }
})

/** The glowing glass material on a robot head or body. */
const lampOf = part => part.children.find(o => o.isMesh && !o.material.vertexColors).material

/** Runs one hello() show and records every part's motion, order, and final pose. */
function watchShow(lab, from, seconds, calm = false) {
  const { robot } = lab.workshop
  const head = robot.getObjectByName(`robot-head-${CHOSEN.head}`)
  const body = robot.getObjectByName(`robot-body-${CHOSEN.body}`)
  const arms = robot.getObjectByName(`robot-arms-${CHOSEN.arms}`)
  const wheels = robot.getObjectByName(`robot-wheels-${CHOSEN.wheels}`)
  const brain = robot.getObjectByName('robot-brain')
  const rightArm = arms.getObjectByName('robot-right-limb')
  const wheelGroups = wheels.children.filter(o => o.name === 'robot-wheel')
  const eyeLamp = lampOf(head)
  const chestLamp = lampOf(body)

  lab.workshop.step(from, calm)
  const start = {
    x: robot.position.x,
    y: robot.position.y,
    z: robot.position.z,
    headYaw: head.rotation.y,
    rightArmX: rightArm.rotation.x,
    wheels: wheelGroups.map(w => w.rotation.x),
    eye: eyeLamp.emissiveIntensity,
    chest: chestLamp.emissiveIntensity,
  }

  lab.workshop.hello()
  let maxHop = 0, maxRoll = 0, maxWheel = 0, maxWave = 0, maxHeadYaw = 0, minHeadYaw = 0
  let maxBrainDrift = 0, eyeMin = Infinity, eyeMax = -Infinity, chestMin = Infinity, chestMax = -Infinity
  let blinks = 0, eyeWasDark = false, beats = 0, chestWasHigh = false
  const beatSides = []
  let busyFrames = 0, lastBusy = false, busyAfterStop = false, stopped = false
  const first = { hop: null, eyes: null, wheels: null, arms: null, sense: null }

  run(lab, from + 1 / 60, seconds, (step, t) => {
    if (step.busy) {
      busyFrames += 1
      if (stopped) busyAfterStop = true
    } else if (busyFrames > 0) {
      stopped = true
    }
    lastBusy = step.busy

    const hop = robot.position.y - MAT
    const roll = Math.hypot(robot.position.x - arch.ROBOT_BENCH_SPOT.x, robot.position.z - arch.ROBOT_BENCH_SPOT.z)
    const wheel = Math.max(0, ...wheelGroups.map(w => Math.abs(w.rotation.x)))
    const wave = Math.abs(rightArm.rotation.x)
    const yaw = head.rotation.y
    const eye = eyeLamp.emissiveIntensity
    const chest = chestLamp.emissiveIntensity

    maxHop = Math.max(maxHop, hop)
    maxRoll = Math.max(maxRoll, roll)
    maxWheel = Math.max(maxWheel, wheel)
    maxWave = Math.max(maxWave, wave)
    maxHeadYaw = Math.max(maxHeadYaw, yaw)
    minHeadYaw = Math.min(minHeadYaw, yaw)
    maxBrainDrift = Math.max(maxBrainDrift, brain.quaternion.angleTo(head.quaternion))
    eyeMin = Math.min(eyeMin, eye)
    eyeMax = Math.max(eyeMax, eye)
    chestMin = Math.min(chestMin, chest)
    chestMax = Math.max(chestMax, chest)

    const dark = eye < 0.5
    if (dark && !eyeWasDark) blinks += 1
    eyeWasDark = dark

    const high = chest > 2.5
    if (high && !chestWasHigh) {
      beats += 1
      beatSides.push(Math.sign(yaw))
    }
    chestWasHigh = high

    if (first.hop === null && hop > 0.005) first.hop = t
    if (first.eyes === null && eye < start.eye - 0.3) first.eyes = t
    if (first.wheels === null && roll > 0.002) first.wheels = t
    if (first.arms === null && wave > 0.2) first.arms = t
    if (first.sense === null && Math.abs(yaw) > 0.05) first.sense = t
  }, calm)

  const end = {
    x: robot.position.x,
    y: robot.position.y,
    z: robot.position.z,
    headYaw: head.rotation.y,
    rightArmX: rightArm.rotation.x,
    wheels: wheelGroups.map(w => w.rotation.x),
    eye: eyeLamp.emissiveIntensity,
    chest: chestLamp.emissiveIntensity,
    brainAngle: brain.quaternion.angleTo(new T.Quaternion()),
  }

  return {
    start, end, maxHop, maxRoll, maxWheel, maxWave, maxHeadYaw, minHeadYaw,
    maxBrainDrift, eyeMin, eyeMax, chestMin, chestMax, blinks, beats, beatSides,
    busyFrames, lastBusy, busyAfterStop, first,
  }
}

test('the robot’s hello show moves only what is wired, plays in order, dims eyes until wired, ends in the same pose, and stops asking for frames', () => {
  const lab = makeLab()
  lab.workshop.show({ ...nothing, robot: awakeOne() })
  const head = lab.workshop.robot.getObjectByName(`robot-head-${CHOSEN.head}`)
  const eyeLamp = lampOf(head)

  // Nothing passed: eyes stand at half light, only the small hop plays.
  lab.workshop.setWired([])
  assert.ok(Math.abs(eyeLamp.emissiveIntensity - 0.75) < 1e-6, 'eyes should be at half light before eyes circuit passes')
  const bare = watchShow(lab, 1, 2)
  assert.ok(bare.maxHop > 0.015, 'bare robot should still hop')
  assert.equal(bare.blinks, 0)
  assert.ok(Math.abs(bare.eyeMin - 0.75) < 1e-6 && Math.abs(bare.eyeMax - 0.75) < 1e-6)
  assert.equal(bare.maxRoll, 0)
  assert.equal(bare.maxWheel, 0)
  assert.equal(bare.maxWave, 0)
  assert.equal(bare.maxHeadYaw, 0)
  assert.equal(bare.minHeadYaw, 0)
  assert.equal(bare.beats, 0)
  assert.ok(bare.busyFrames > 10 && !bare.lastBusy && !bare.busyAfterStop)
  assert.deepEqual(bare.end, { ...bare.start, brainAngle: 0 })

  // Passing a circuit while the robot stands there counts at once: eyes brighten immediately and blink twice.
  lab.workshop.setWired(['eyes'])
  assert.ok(Math.abs(eyeLamp.emissiveIntensity - 1.5) < 1e-6)
  const eyesOnly = watchShow(lab, 5, 2.5)
  assert.ok(eyesOnly.maxHop > 0.015)
  assert.equal(eyesOnly.blinks, 2)
  assert.equal(eyesOnly.maxRoll, 0)
  assert.equal(eyesOnly.maxWheel, 0)
  assert.equal(eyesOnly.maxWave, 0)
  assert.equal(eyesOnly.maxHeadYaw, 0)
  assert.equal(eyesOnly.beats, 0)
  assert.ok(!eyesOnly.lastBusy && !eyesOnly.busyAfterStop)
  assert.deepEqual(eyesOnly.end, { ...eyesOnly.start, brainAngle: 0 })

  // Wheels only: rolls about 2 cm forwards and back with wheels turning; nothing else moves.
  lab.workshop.setWired(['wheels'])
  const wheelsOnly = watchShow(lab, 10, 2.5)
  assert.ok(wheelsOnly.maxHop > 0.015)
  assert.ok(wheelsOnly.maxRoll > 0.019 && wheelsOnly.maxRoll < 0.021, `rolled ${wheelsOnly.maxRoll}`)
  assert.ok(wheelsOnly.maxWheel > 0.4, `wheel turned ${wheelsOnly.maxWheel}`)
  assert.equal(wheelsOnly.blinks, 0)
  assert.equal(wheelsOnly.maxWave, 0)
  assert.equal(wheelsOnly.maxHeadYaw, 0)
  assert.equal(wheelsOnly.beats, 0)
  assert.ok(!wheelsOnly.lastBusy && !wheelsOnly.busyAfterStop)
  assert.deepEqual(wheelsOnly.end, { ...wheelsOnly.start, brainAngle: 0 })

  // Arms only: waves; nothing else moves.
  lab.workshop.setWired(['arms'])
  const armsOnly = watchShow(lab, 15, 3)
  assert.ok(armsOnly.maxHop > 0.015)
  assert.ok(armsOnly.maxWave > 1.1)
  assert.equal(armsOnly.blinks, 0)
  assert.equal(armsOnly.maxRoll, 0)
  assert.equal(armsOnly.maxWheel, 0)
  assert.equal(armsOnly.maxHeadYaw, 0)
  assert.equal(armsOnly.beats, 0)
  assert.ok(!armsOnly.lastBusy && !armsOnly.busyAfterStop)
  assert.deepEqual(armsOnly.end, { ...armsOnly.start, brainAngle: 0 })

  // Sense only: head turns both ways with brain following, chest lamp beats once at each side.
  lab.workshop.setWired(['sense'])
  const senseOnly = watchShow(lab, 20, 3)
  assert.ok(senseOnly.maxHop > 0.015)
  assert.ok(senseOnly.maxHeadYaw > 0.45 && senseOnly.minHeadYaw < -0.45)
  assert.ok(senseOnly.maxBrainDrift < 1e-6)
  assert.equal(senseOnly.beats, 2)
  assert.deepEqual(senseOnly.beatSides, [1, -1])
  assert.equal(senseOnly.blinks, 0)
  assert.equal(senseOnly.maxRoll, 0)
  assert.equal(senseOnly.maxWheel, 0)
  assert.equal(senseOnly.maxWave, 0)
  assert.ok(!senseOnly.lastBusy && !senseOnly.busyAfterStop)
  assert.deepEqual(senseOnly.end, { ...senseOnly.start, brainAngle: 0 })

  // All five wired: plays in strict order hop -> eyes -> wheels -> arms -> sense, ends in exact pose and stops asking.
  lab.workshop.setWired(['power', 'eyes', 'wheels', 'arms', 'sense'])
  const full = watchShow(lab, 25, 6)
  assert.ok(full.maxHop > 0.015 && full.blinks === 2 && full.maxRoll > 0.019 && full.maxWave > 1.1 && full.beats === 2)
  assert.ok(full.first.hop < full.first.eyes && full.first.eyes < full.first.wheels && full.first.wheels < full.first.arms && full.first.arms < full.first.sense, JSON.stringify(full.first))
  assert.ok(!full.lastBusy && !full.busyAfterStop)
  assert.deepEqual(full.end, { ...full.start, brainAngle: 0 })

  // Reduced motion: nothing moves at all and no frames are requested.
  const calm = watchShow(lab, 35, 3, true)
  assert.equal(calm.busyFrames, 0)
  assert.equal(calm.maxHop, 0)
  assert.equal(calm.blinks, 0)
  assert.equal(calm.maxRoll, 0)
  assert.equal(calm.maxWheel, 0)
  assert.equal(calm.maxWave, 0)
  assert.equal(calm.maxHeadYaw, 0)
  assert.equal(calm.minHeadYaw, 0)
  assert.equal(calm.beats, 0)
})

test('without its brain it stands dark and still, whatever is wired and however often it is looked at', () => {
  const lab = makeLab()
  lab.workshop.show({ ...nothing, robot: m.newRobot(CHOSEN, 1) })
  lab.workshop.setWired(['power', 'eyes', 'wheels', 'arms', 'sense'])
  const seen = watchShow(lab, 1, 4)
  assert.deepEqual([seen.busyFrames, seen.maxHop, seen.maxRoll, seen.maxWave, seen.maxHeadYaw, seen.eyeMax, seen.chestMax], [0, 0, 0, 0, 0, 0, 0])
  assert.equal(lab.workshop.robot.getObjectByName('robot-brain').visible, false)
})

test('the arm fits the brain: it is carried into the slot, the robot wakes, shows all it can, and stands as one that was loaded awake', () => {
  const lab = makeLab()
  lab.motion = m.createRoomMotion(lab.rig, 0)
  const dark = m.newRobot(CHOSEN, 1)
  lab.workshop.show({ ...nothing, robot: dark })
  lab.workshop.setWired(['power', 'eyes', 'wheels', 'arms', 'sense'])
  run(lab, 1, 0.1)
  const { robot } = lab.workshop
  const brain = robot.getObjectByName('robot-brain'), head = robot.getObjectByName(`robot-head-${CHOSEN.head}`), eyes = lampOf(head)
  assert.ok(lab.workshop.fitBrain())
  assert.equal(lab.workshop.fitBrain(), false, 'twice at once')
  const inAt = m.BRAIN_INTRO_S + m.PART_S
  let hopped = 0, waved = 0
  const last = run(lab, 1.2, m.BRAIN_S + 1, (step, t) => {
    if (!step.finished) assert.equal(step.part, 'brain')
    if (t < inAt) assert.equal(eyes.emissiveIntensity, 0, `awake at ${t.toFixed(2)} s, without a brain`)
    // From the moment the gripper lets go it is where it belongs, and turns with the head.
    if (t > inAt) assert.ok(brain.visible && Math.abs(brain.position.y - 0.2065) < 1e-9 && brain.quaternion.angleTo(head.quaternion) < 1e-6)
    hopped = Math.max(hopped, robot.position.y - MAT)
    waved = Math.max(waved, Math.abs(robot.getObjectByName('robot-right-limb').rotation.x))
  })
  assert.ok(last.finished && hopped > 0.015 && waved > 1.1)
  lab.workshop.show({ ...nothing, robot: { ...dark, brain: true } })
  assert.equal(lab.workshop.fitBrain(), false, 'a second one')

  const other = makeLab()
  other.workshop.show({ ...nothing, robot: { ...dark, brain: true } })
  other.workshop.setWired(['power', 'eyes', 'wheels', 'arms', 'sense'])
  other.workshop.step(1, false)
  const poseOf = ({ workshop }) => {
    const pose = []
    workshop.robot.traverse(o => pose.push([o.name, o.visible, ...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray(), o.material?.emissiveIntensity ?? 0]))
    return pose
  }
  assert.deepEqual(poseOf(lab), poseOf(other))
})

test('tracks and rover undercarriages turn with the wheels show and return to rest', () => {
  for (const kind of ['tracks', 'rover']) {
    const lab = makeLab()
    lab.workshop.show({ ...nothing, robot: awakeOne({ wheels: kind }) })
    lab.workshop.setWired(['wheels'])
    lab.workshop.step(1, false)
    const wheels = lab.workshop.robot.getObjectByName(`robot-wheels-${kind}`)
    const initial = kind === 'tracks'
      ? [...wheels.getObjectByName('robot-track-links').instanceMatrix.array]
      : wheels.children.filter(o => o.name === 'robot-wheel').map(w => w.rotation.x)
    lab.workshop.hello()
    let maxChange = 0
    run(lab, 1 + 1 / 60, 2.5, () => {
      const now = kind === 'tracks'
        ? wheels.getObjectByName('robot-track-links').instanceMatrix.array
        : wheels.children.filter(o => o.name === 'robot-wheel').map(w => w.rotation.x)
      for (let i = 0; i < initial.length; i++) maxChange = Math.max(maxChange, Math.abs(now[i] - initial[i]))
    })
    assert.ok(maxChange > (kind === 'tracks' ? 0.01 : 0.7), `${kind}: maxChange=${maxChange}`)
    const final = kind === 'tracks'
      ? wheels.getObjectByName('robot-track-links').instanceMatrix.array
      : wheels.children.filter(o => o.name === 'robot-wheel').map(w => w.rotation.x)
    for (let i = 0; i < initial.length; i++) assert.ok(Math.abs(final[i] - initial[i]) < 1e-9, `${kind} did not return at index ${i}`)
  }
})
