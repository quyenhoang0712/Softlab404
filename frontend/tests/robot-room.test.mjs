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
const CHOSEN = { head: 'goggles', body: 'pear', wheels: 'duo', arms: 'claw' }
const nothing = { version: 1, chosen: {}, robot: null }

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
  const head = lab.workshop.partsOf('head').find(part => part.id === 'bell').object
  const low = head.position.y
  lab.workshop.show({ ...nothing, chosen: { head: 'bell' } })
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
    if (index >= 0 && index < 5 && ([0.6, 1.42].some(at => Math.abs(s - at) < 1 / 120))) {
      closed += 1
      lab.room.updateMatrixWorld(true)
      const object = pose.part === 'brain' ? lab.workshop.robot.getObjectByName('robot-brain') : lab.workshop.robot.getObjectByName(`robot-${pose.part}-${CHOSEN[pose.part]}`)
      const box = new T.Box3().setFromObject(object)
      const reach = gripperOf(arm)
      const near = Math.min(...reach.map(point => box.distanceToPoint(point)))
      if (near > 0.035) far.push(`${pose.part} at ${s.toFixed(2)}: ${near.toFixed(3)} m`)
      const lowest = Math.min(...reach.map(point => point.y))
      assert.ok(lowest > MAT - 0.012, `the arm goes ${((MAT - lowest) * 1000).toFixed(0)} mm into the mat at the ${pose.part}`)
    }
  })
  assert.equal(closed, 10)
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
  const robot = m.newRobot(CHOSEN, 1)
  lab.workshop.show({ ...nothing, robot })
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
