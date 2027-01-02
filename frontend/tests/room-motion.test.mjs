import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { makeRoom } from './src/room3d/scene/room';
      export { createDeskBuddy } from './src/pip/body/deskBuddy'; export { createBuddyDriver, buddyMode } from './src/pip/body/buddyDriver';
      export { createPipDock } from './src/pip/body/pipDock';
      export { findInteractiveTarget, fitToShape } from './src/room3d/scene/hitbox';
      export { mountGlbProps, PROP_SPECS } from './src/room3d/scene/props/hybridProps';
      export { glbSource, loadGlbProp } from './src/room3d/scene/props/loadGlbProp';
      export { toneArm } from './src/room3d/scene/props/recordPlayer';
      export { speakerCones, pumpCones, releaseCones } from './src/room3d/scene/roomEffects';
      export { skipLampsOutOfReach } from './src/room3d/scene/cheaperLights';
      export { deferPaintings } from './src/room3d/scene/props/artwork';
      export { HoverHighlightController } from './src/room3d/scene/HoverHighlight';
      export * as motionModule from './src/room3d/scene/roomMotion';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as map from './src/room3d/scene/buddyMap';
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
const {
  makeRoom, createDeskBuddy, createBuddyDriver, buddyMode, createPipDock, findInteractiveTarget, fitToShape, mountGlbProps, PROP_SPECS, glbSource, loadGlbProp, HoverHighlightController,
  motionModule, layout, map, INTERACTIVE_REGISTRY, T, toneArm, speakerCones, pumpCones, releaseCones, skipLampsOutOfReach, deferPaintings,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const { createRoomMotion, BLIND_STOPS, CHAIR_POSES, DRAWER_TRAVEL, DOOR_AJAR, DOOR_OPEN, DOOR_OPEN_MS, NEEDLE_S } = motionModule

const NEW_IDS = ['window-blind', 'snake-plant', 'desk-drawer', 'office-chair']

/** A 2D canvas that draws nothing and answers every call, so the whole room builds outside a browser. */
function withFakeCanvas(run) {
  const ctx = new Proxy(function () {}, {
    get: (_, key) => (key === 'canvas' ? { width: 4, height: 4 } : key === 'measureText' ? () => ({ width: 10 }) : ctx),
    apply: () => ctx,
    set: () => true,
  })
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) }
  try {
    return run()
  } finally {
    delete globalThis.document
  }
}

const makeLab = () => {
  const lab = withFakeCanvas(() => makeRoom({ accentLights: false }))
  lab.room.updateMatrixWorld(true)
  return lab
}
const lab = makeLab()

const HOME_VIEW = new T.Vector3(8.8, 7.6, 10.8).normalize()

/** What a click at `point` lands on from the home view, as RoomScene resolves it. */
function pick(root, point, view = HOME_VIEW) {
  root.updateMatrixWorld(true)
  const raycaster = new T.Raycaster(point.clone().addScaledVector(view, 40), view.clone().negate(), 0, 80)
  for (const hit of raycaster.intersectObject(root, true)) {
    const target = findInteractiveTarget(hit.object)
    if (target.id) return target
  }
  return { id: null, pip: false }
}

/** Everything that carries `id` (itself, or through an ancestor) and shows: meshes only. */
function meshesOf(root, id) {
  const out = []
  root.traverseVisible(o => { if (o.isMesh && findInteractiveTarget(o).id === id) out.push(o) })
  return out
}

/** The world box round a list of meshes (instanced pieces included). */
function boundsOf(meshes) {
  const box = new T.Box3()
  for (const m of meshes) box.union(new T.Box3().setFromObject(m))
  return box
}

/** Points spread through a box. */
function samples(box) {
  const c = box.getCenter(new T.Vector3()), h = box.getSize(new T.Vector3()).multiplyScalar(0.3)
  const points = [c]
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) points.push(c.clone().add(new T.Vector3(x * h.x, y * h.y, z * h.z)))
  return points
}

/** Steps `motion` at 60 fps from `from` for `seconds`; returns the end time. */
function run(motion, from, seconds, env = { live: true }, each) {
  let t = from
  for (let i = 1; i <= Math.round(seconds * 60); i++) {
    t = from + i / 60
    motion.update(t, env)
    each?.(t)
  }
  return t
}

// ------------------------------------------------------------------ registry and scene

test('four new room objects: registered in both languages, 35 in all, none opening a panel of its own', () => {
  const names = Object.fromEntries(NEW_IDS.map(id => [id, INTERACTIVE_REGISTRY[id].name]))
  assert.deepEqual(names, {
    'window-blind': { en: 'Window Blind', vi: 'Rèm cửa sổ' },
    'snake-plant': { en: 'Snake Plant', vi: 'Cây lưỡi hổ' },
    'desk-drawer': { en: 'Desk Drawer', vi: 'Ngăn kéo bàn' },
    'office-chair': { en: 'Office Chair', vi: 'Ghế xoay' },
  })
  for (const id of NEW_IDS) {
    const meta = INTERACTIVE_REGISTRY[id]
    assert.equal(meta.id, id)
    for (const field of ['description', 'tooltip']) assert.ok(meta[field].en && meta[field].vi, `${id}: ${field}`)
  }
  assert.equal(Object.keys(INTERACTIVE_REGISTRY).length, 35)
  // The blind's panel is the lighting one; the plant, drawer and chair just move.
  assert.equal(INTERACTIVE_REGISTRY['window-blind'].workspace, 'lighting_panel')
  for (const id of ['snake-plant', 'desk-drawer', 'office-chair']) assert.equal(INTERACTIVE_REGISTRY[id].workspace, 'room_action')
})

test('the blind, the drawer and the chair are tagged in the room and take a click where their anchors say', () => {
  for (const id of ['window-blind', 'desk-drawer', 'office-chair']) {
    const own = meshesOf(lab.room, id)
    assert.ok(own.length > 0, `${id} is not tagged`)
    const box = boundsOf(own)
    const anchor = new T.Vector3(...INTERACTIVE_REGISTRY[id].anchor)
    assert.ok(box.distanceToPoint(anchor) < 0.15, `${id}: anchor is ${box.distanceToPoint(anchor).toFixed(2)} m off`)
    assert.ok(samples(box).some(p => pick(lab.room, p).id === id), `${id} cannot be clicked from the home view`)
  }
  // The blind's click box is the window's, not just the strip of cloth that shows when it is up.
  const blindBox = boundsOf(meshesOf(lab.room, 'window-blind'))
  assert.ok(blindBox.getSize(new T.Vector3()).y > 1.3 && blindBox.getSize(new T.Vector3()).z > 2.3)
  // The drawer's pieces take the ray themselves; the chair through an invisible box.
  assert.ok(meshesOf(lab.room, 'desk-drawer').every(m => m.isInstancedMesh))
  assert.ok(meshesOf(lab.room, 'office-chair').some(m => m.userData.hitbox))
})

test('the snake plant, chair, car, arm, station and speakers carry their tags and their motion onto the bought models', async () => {
  const room = makeLab()
  const want = {
    snakePlant: 'snake-plant', chair: 'office-chair', porsche: 'porsche-911', robotArm: 'robot-arm',
    solderingStation: 'soldering-station', speakerLeft: 'speakers',
  }
  const slots = room.propSlots.filter(slot => slot.id in want)
  assert.deepEqual(Object.fromEntries(slots.map(s => [s.id, s.interactiveId])), want)
  const saved = {}
  for (const slot of slots) {
    saved[slot.id] = PROP_SPECS[slot.id]
    PROP_SPECS[slot.id] = { url: `/models/${slot.id}.glb`, fit: { x: 0.2 } }
  }
  const fetchFile = async () => new Response(tinyGlb(), { status: 200, headers: { 'content-type': 'model/gltf-binary' } })
  let cleanup
  try {
    await withFakeCanvas(() => new Promise(resolve => {
      cleanup = mountGlbProps(slots, {
        skipHeavy: false, delay: 0, source: glbSource(fetchFile), onChange: () => {},
        onProgress: p => { if (p.settled === p.total) resolve() },
      })
    }))
    room.room.updateMatrixWorld(true)
    const model = id => slots.find(s => s.id === id).parent.children.find(o => o.name === PROP_SPECS[id].url)
    const plant = model('snakePlant')
    assert.equal(plant.userData.interactiveId, 'snake-plant')
    const proxy = plant.children.find(o => o.isMesh)
    assert.ok(samples(new T.Box3().setFromObject(proxy)).some(p => pick(room.room, p).id === 'snake-plant'), 'the plant takes no click')

    const motion = createRoomMotion(room.rig, 0)
    motion.update(0, { live: true })
    // Watering: drops fall onto the soil, the plant shivers and bounces, then all is still again.
    motion.water(1)
    let fell = 0, leaned = 0, squashed = 0
    const drops = room.room.getObjectByName('plant-drops')
    const lowest = { y: Infinity }
    run(motion, 1, 1.2, { live: true }, () => {
      const shown = drops.children.filter(d => d.visible)
      fell = Math.max(fell, shown.length)
      for (const d of shown) lowest.y = Math.min(lowest.y, d.position.y)
      leaned = Math.max(leaned, Math.abs(plant.rotation.x) + Math.abs(plant.rotation.z))
      squashed = Math.max(squashed, Math.abs(plant.scale.y - 1))
    })
    assert.ok(fell >= 3, `only ${fell} drops in the air at once`)
    assert.ok(lowest.y > 0.2 && lowest.y < 0.3, 'the drops do not reach the soil')
    assert.ok(leaned > 0.01 && leaned < 0.1, `lean ${leaned}`)
    assert.ok(squashed > 0.005 && squashed < 0.05)
    run(motion, 2.2, 1.5)
    assert.equal(plant.rotation.x, 0)
    assert.equal(plant.scale.y, 1)
    assert.ok(drops.children.every(d => !d.visible))
    // All six drops share one geometry and one material.
    assert.equal(new Set(drops.children.map(d => d.geometry)).size, 1)
    assert.equal(new Set(drops.children.map(d => d.material)).size, 1)

    // The bought chair takes up the pose the built-in one was turned to.
    motion.cycleChair(5)
    run(motion, 5, 1.2)
    const chair = model('chair')
    assert.ok(Math.abs(chair.position.x - CHAIR_POSES[1].x) < 1e-6 && Math.abs(chair.position.z - CHAIR_POSES[1].z) < 1e-6)
    // The bought car's lamps flash with the built-in one's.
    const car = model('porsche')
    motion.flashCar(7)
    motion.update(7.1, { live: true })
    assert.ok(car.children.some(o => o.name === 'car-lamp-front' && o.visible))
    // The bought station has its own LED.
    motion.toggleSolder(8)
    motion.update(8.01, { live: true })
    const led = model('solderingStation').getObjectByName('solder-led')
    assert.ok(led && led.material.emissiveIntensity > 1)
  } finally {
    cleanup?.()
    for (const id of Object.keys(saved)) PROP_SPECS[id] = saved[id]
  }
  // Out again: the car's lamps go with the model, nothing is left behind.
  assert.ok(!slots.some(s => s.parent.children.some(o => o.name === PROP_SPECS[s.id]?.url)))
})

// ------------------------------------------------------------------ PIP and its dock

const makeBuddy = (seed = 1207) => createDeskBuddy({
  stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
  viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
})

test('the dock flashes as PIP lands on the disc, then breathes bright green with a soft light on PIP; out, it fades to amber', () => {
  const dock = createPipDock()
  const led = dock.object.getObjectByName('pip-dock-led').material
  assert.equal(dock.light.castShadow, false)
  assert.ok(dock.light.distance > 0 && dock.light.distance <= 0.35, 'the charge light reaches only PIP')
  dock.update(0, true)
  // Out: the light goes, the ring eases to amber.
  const fading = []
  for (let t = 0; t < 3; t += 1 / 30) {
    dock.update(t, false)
    fading.push(dock.light.intensity)
  }
  assert.ok(fading.filter(v => v > 0 && v < fading[0]).length > 10, 'the light did not fade out')
  assert.equal(dock.light.intensity, 0)
  assert.ok(led.emissive.r > led.emissive.g && led.emissiveIntensity < 0.4)

  // Home: the moment it docks, a surge well over the breath, then a bright breath.
  let peak = 0, peakLight = 0
  for (let t = 3; t < 3.4; t += 1 / 60) {
    dock.update(t, true)
    peak = Math.max(peak, led.emissiveIntensity)
    peakLight = Math.max(peakLight, dock.light.intensity)
  }
  for (let t = 3.4; t < 6; t += 1 / 60) dock.update(t, true)
  const breath = []
  for (let t = 6; t < 10; t += 1 / 15) {
    assert.equal(dock.update(t, true), false, 'still busy after the surge, once charging')
    breath.push(led.emissiveIntensity)
    assert.ok(dock.light.intensity > 0, 'no charge light while charging')
  }
  assert.ok(peak > Math.max(...breath) + 0.8, `surge ${peak.toFixed(2)} vs breath ${Math.max(...breath).toFixed(2)}`)
  assert.ok(peakLight > dock.light.intensity * 1.5)
  // Clearly brighter than the old breath (0.75–1.7).
  assert.ok(Math.min(...breath) > 1.2 && Math.max(...breath) > 2.4)
  assert.ok(led.emissive.g > led.emissive.r)
  // Staying docked does not flash again.
  assert.ok(Math.max(...breath) < peak - 0.8)
})

test('the dock sends a charging PIP out to stroll, and calls a strolling (or jumping) PIP home, where it docks and surges', () => {
  const buddy = makeBuddy()
  const dock = createPipDock()
  const home = buddy.object.position.clone()
  assert.equal(buddy.status(), 'docked')
  // Docked: a click sends it straight out.
  assert.equal(buddy.toggleDock(1), 'leaving')
  let t = 1, left = false
  for (let i = 0; i < 60 * 20 && !left; i++) {
    t += 1 / 60
    buddy.update(t)
    left = buddy.object.position.distanceTo(home) > 0.3
  }
  assert.ok(left, 'PIP never left the dock')
  assert.equal(buddy.status(), 'out')

  // Out: called home, it walks back and docks; the dock surges as it lands.
  assert.equal(buddy.toggleDock(t), 'returning')
  assert.equal(buddy.status(), 'returning')
  let surge = 0, docked = null
  dock.update(t, false)
  for (let i = 0; i < 60 * 60 && docked === null; i++) {
    t += 1 / 60
    buddy.update(t)
    dock.update(t, buddy.docked())
    if (buddy.docked()) docked = t
  }
  assert.ok(docked, 'PIP never got home')
  for (let i = 0; i < 30; i++) {
    t += 1 / 60
    buddy.update(t)
    dock.update(t, buddy.docked())
    surge = Math.max(surge, dock.object.getObjectByName('pip-dock-led').material.emissiveIntensity)
  }
  assert.ok(surge > 3, 'no surge as PIP docked')
  assert.equal(buddy.status(), 'docked')
  // It stays: no stroll straight away.
  for (let i = 0; i < 60; i++) buddy.update((t += 1 / 60))
  assert.ok(buddy.object.position.distanceTo(home) < 0.01)

  // Called home mid-jump: it lands first, then heads home.
  const jumper = makeBuddy(77)
  let at = 0, airborne = false
  for (let i = 0; i < 60 * 240 && !airborne; i++) {
    at += 1 / 60
    jumper.update(at)
    const p = jumper.object.position
    airborne = p.y - map.surfaceBelow(p.x, p.z, p.y + 0.01) > 0.08
  }
  assert.ok(airborne, 'PIP never jumped')
  assert.equal(jumper.toggleDock(at), 'returning')
  let back = false
  for (let i = 0; i < 60 * 90 && !back; i++) {
    at += 1 / 60
    jumper.update(at)
    back = jumper.docked()
  }
  assert.ok(back, 'called home mid-jump, PIP never got there')
})

// ------------------------------------------------------------------ the room's own motion

test('the blind rolls through its three stops and shades the daylight as it goes', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.update(0, { live: true })
  const cloth = room.blind.cloth
  assert.ok(Math.abs(cloth.scale.y - room.blind.dropFor(0)) < 1e-9)
  const seen = []
  let t = 0
  for (const stop of [0.5, 0.95, 0]) {
    assert.equal(motion.cycleBlind(t), stop)
    const mid = []
    t = run(motion, t, 1.6, { live: true }, () => mid.push(motion.state().blindNow))
    assert.ok(mid.some(v => v > Math.min(...mid) + 0.01 && v < Math.max(...mid) - 0.01), 'the blind jumped')
    assert.ok(Math.abs(cloth.scale.y - room.blind.dropFor(stop)) < 1e-6)
    assert.ok(Math.abs(room.blind.hem.position.y - (cloth.position.y - cloth.scale.y)) < 1e-6, 'the hem bar is not at the cloth’s foot')
    seen.push(motion.state().blind)
  }
  assert.deepEqual(seen, [0.5, 0.95, 0])
  assert.deepEqual([...BLIND_STOPS], [0, 0.5, 0.95])
  // Shut, it hangs almost to the sill, never through it.
  assert.ok(room.blind.dropFor(0.95) > 1.2 && room.blind.dropFor(1) < 1.36)
  // Reduced motion: straight to the stop.
  motion.cycleBlind(t, true)
  motion.update(t, { live: false, still: true })
  assert.equal(motion.state().blindNow, 0.5)
})

test('what is clicked by its shape leaves the open part of its box to what is behind, wherever it is moved to', () => {
  // A chair: a seat, and a back at its -z side.
  const chair = new T.Group(), model = new T.Group()
  const seat = new T.Mesh(new T.BoxGeometry(0.5, 0.05, 0.5, 20, 2, 20)), back = new T.Mesh(new T.BoxGeometry(0.5, 0.6, 0.05, 20, 24, 2))
  seat.position.y = 0.45
  back.position.set(0, 0.75, -0.22)
  model.add(seat, back)
  const box = new T.Mesh(new T.BoxGeometry(0.5, 1.05, 0.5))
  box.position.y = 0.525
  box.userData.hitbox = true
  chair.add(model, box)
  fitToShape(box, model)
  const across = (y, z) => {
    const from = chair.localToWorld(new T.Vector3(-3, y, z)), to = chair.localToWorld(new T.Vector3(3, y, z))
    return new T.Raycaster(from, to.sub(from).normalize()).intersectObject(box)
  }
  const check = () => {
    chair.updateMatrixWorld(true)
    assert.equal(across(0.45, 0.1).length, 1, 'the seat')
    assert.equal(across(0.9, -0.22).length, 1, 'the back')
    assert.equal(across(0.8, 0.1).length, 0, 'over the seat')
    assert.equal(across(0.2, 0.1).length, 0, 'under the seat')
    assert.ok(Math.abs(across(0.45, 0.1)[0].distance - 2.75) < 0.04)
  }
  check()
  chair.position.set(1, 0, -2)
  chair.rotation.y = 0.8
  check()
  chair.visible = false
  assert.equal(across(0.45, 0.1).length, 0, 'hidden')
})

test('the chair moves through its three poses, its shadow with it, and leaves PIP’s routes clear', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.update(0, { live: true })
  const group = room.room.getObjectByName('chair')
  const shadow = room.room.getObjectByName('chair-shadow')
  const home = new T.Vector3(...layout.chairWorldPosition)
  let t = 0
  for (const index of [1, 2, 0]) {
    assert.equal(motion.cycleChair(t), index)
    const path = []
    t = run(motion, t, 1.2, { live: true }, () => path.push(group.rotation.y))
    assert.ok(new Set(path.map(v => v.toFixed(3))).size > 10, 'the chair jumped')
    const pose = CHAIR_POSES[index]
    group.updateMatrixWorld(true)
    // Its middle stands where the pose says, turned to face its way.
    const middle = home.clone().applyMatrix4(group.matrixWorld)
    assert.ok(Math.abs(middle.x - pose.x) < 1e-6 && Math.abs(middle.z - pose.z) < 1e-6, `pose ${index} stands at ${middle.x}, ${middle.z}`)
    const forward = new T.Vector3(-1, 0, 0).transformDirection(group.matrixWorld)
    assert.ok(forward.distanceTo(new T.Vector3(Math.sin(pose.yaw), 0, Math.cos(pose.yaw))) < 1e-6)
    assert.ok(Math.abs(shadow.position.x - pose.x) < 1e-9 && Math.abs(shadow.position.z - pose.z) < 1e-9)
    // Click box and outline go with it.
    assert.equal(pick(room.room, new T.Vector3(pose.x, 0.5, pose.z)).id, 'office-chair', `pose ${index}: the chair takes no click`)
  }
  // Pose 2 faces the MacBook and the notebook; pose 3 the lab bench.
  const laptop = new T.Vector3(...layout.deskToWorld(layout.laptopFoot))
  const p2 = CHAIR_POSES[1], to2 = new T.Vector2(laptop.x - p2.x, laptop.z - p2.z).normalize()
  assert.ok(to2.dot(new T.Vector2(Math.sin(p2.yaw), Math.cos(p2.yaw))) > 0.9)
  assert.ok(Math.cos(CHAIR_POSES[2].yaw - Math.PI / 2) > 0.999, 'pose 3 does not face the bench')
  assert.ok(CHAIR_POSES[2].x < CHAIR_POSES[0].x, 'pose 3 does not back toward the desk')
  // Every pose keeps the chair (0.35 m round) clear of PIP's floor walks and jumps, as built.
  const stops = map.buddyStops
  const near = (p, a, b) => {
    const d = new T.Vector2(b[0] - a[0], b[2] - a[2]), q = new T.Vector2(p.x - a[0], p.z - a[2])
    const k = Math.max(0, Math.min(1, q.dot(d) / (d.lengthSq() || 1)))
    return q.sub(d.multiplyScalar(k)).length()
  }
  const floorPaths = map.buddyPaths.filter(p => stops[p.a].at[1] < 0.1 || stops[p.b].at[1] < 0.1)
  const need = 0.35 + map.PIP_RADIUS + map.PIP_CLEARANCE
  for (const pose of CHAIR_POSES) {
    for (const p of floorPaths) {
      const gap = near(pose, stops[p.a].at, stops[p.b].at)
      assert.ok(gap >= need - 0.01, `chair at ${pose.x}, ${pose.z} is ${gap.toFixed(3)} m from ${stops[p.a].name}–${stops[p.b].name}`)
    }
  }
})

test('the drawer slides out a quarter metre with what is in it, and back in', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.update(0, { live: true })
  const drawer = room.room.getObjectByName('deskDrawer')
  const shut = boundsOf(meshesOf(room.room, 'desk-drawer'))
  assert.equal(motion.toggleDrawer(0), true)
  const path = []
  run(motion, 0, 0.6, { live: true }, () => path.push(drawer.position.x))
  assert.ok(path.filter(x => x > 0.01 && x < DRAWER_TRAVEL - 0.01).length > 5, 'the drawer jumped')
  assert.ok(Math.abs(drawer.position.x - DRAWER_TRAVEL) < 1e-9 && DRAWER_TRAVEL >= 0.22 && DRAWER_TRAVEL <= 0.28)
  // Out, its tray and its contents show past the desk's front edge, and it still takes the click.
  room.room.updateMatrixWorld(true)
  const open = boundsOf(meshesOf(room.room, 'desk-drawer'))
  assert.ok(open.max.x - shut.max.x > 0.24)
  const front = new T.Vector3(...INTERACTIVE_REGISTRY['desk-drawer'].anchor).add(new T.Vector3(DRAWER_TRAVEL, 0, 0))
  assert.equal(pick(room.room, front).id, 'desk-drawer')
  assert.equal(motion.toggleDrawer(1), false)
  run(motion, 1, 0.6)
  assert.equal(drawer.position.x, 0)
  assert.equal(motion.state().drawer, false)
})

test('the 911 locks: warm-white headlamps and red tail lamps blink twice, then go out', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.update(0, { live: true })
  const car = room.propSlots.find(s => s.id === 'porsche').fallback[0]
  const front = car.children.filter(o => o.name === 'car-lamp-front')
  const rear = car.children.filter(o => o.name === 'car-lamp-rear')
  assert.equal(front.length, 4)
  assert.equal(rear.length, 4)
  // Nose (+z) and tail; warm white and red.
  assert.ok(front.every(o => o.position.z > 0) && rear.every(o => o.position.z < 0))
  const color = front[0].material.color, red = rear[0].material.color
  assert.ok(color.r > 0.9 && color.g > 0.8 && color.b > 0.6 && color.b < color.r)
  assert.ok(red.r > 0.9 && red.g < 0.3 && red.b < 0.3)
  assert.ok(front.every(o => !o.visible))
  motion.flashCar(1)
  const levels = []
  run(motion, 1, 1, { live: true }, () => levels.push(front[0].visible ? front[0].material.opacity : 0))
  // Two pulses: two separate runs of light.
  let pulses = 0
  for (let i = 1; i < levels.length; i++) if (levels[i] > 0.5 && levels[i - 1] <= 0.5) pulses++
  assert.equal(pulses, 2)
  assert.ok(rear.some(o => o.visible) === false && front.every(o => !o.visible), 'the lamps stayed on')
})

test('the soldering station switches on (red LED, hot orange tip, a thread of smoke) and cools off; the board’s TX/RX LEDs blink', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.update(0, { live: true })
  const led = room.room.getObjectByName('solder-led').material
  const tip = room.room.getObjectByName('solder-tip')
  const smoke = []
  room.room.traverse(o => { if (o.name === 'solder-smoke') smoke.push(o) })
  assert.equal(led.emissiveIntensity, 0)
  assert.equal(motion.toggleSolder(1), true)
  motion.update(1.01, { live: true })
  assert.ok(led.emissiveIntensity > 1, 'the LED did not come on at once')
  assert.ok(led.emissive.r > 0.9 && led.emissive.g < 0.3)
  const heat = []
  let smoked = 0
  run(motion, 1.01, 2.5, { live: true }, () => {
    heat.push(tip.material.opacity)
    if (smoke.some(w => w.visible)) smoked++
  })
  assert.ok(heat[5] < heat[heat.length - 1] && heat[heat.length - 1] > 0.6, 'the tip did not warm')
  const glow = tip.material.color.getHex()
  assert.ok(glow >> 16 === 0xff && ((glow >> 8) & 0xff) > 100 && ((glow >> 8) & 0xff) < 180 && (glow & 0xff) < 90, 'the tip does not glow orange')
  assert.ok(smoked > 30, 'no smoke from the hot tip')
  // Smoke rises: the wisps' heights spread upward from the tip.
  const tipY = tip.getWorldPosition(new T.Vector3()).y
  assert.ok(smoke.filter(w => w.visible).every(w => w.getWorldPosition(new T.Vector3()).y >= tipY))
  // One geometry for every wisp.
  assert.equal(new Set(smoke.map(w => w.geometry)).size, 1)
  assert.equal(motion.toggleSolder(4), false)
  motion.update(4.01, { live: true })
  assert.equal(led.emissiveIntensity, 0)
  run(motion, 4.01, 1.5)
  assert.ok(!tip.visible && smoke.every(w => !w.visible))

  // The board's status LEDs, driven by setPcb (on while the bench is open or once power is passed).
  const leds = []
  room.room.traverse(o => { if (o.name === 'pcb-led') leds.push(o.material) })
  assert.equal(leds.length, 3)
  assert.equal('togglePcb' in motion, false)
  assert.equal(motion.state().pcb, false)
  assert.equal(motion.setPcb(true), true)
  assert.equal(motion.setPcb(true), true)
  assert.equal(motion.state().pcb, true)
  const tx = new Set(), rx = new Set()
  run(motion, 6, 2, { live: true }, () => {
    assert.ok(leds[0].emissiveIntensity > 2, 'the power LED is not steady')
    tx.add(leds[1].emissiveIntensity.toFixed(2))
    rx.add(leds[2].emissiveIntensity.toFixed(2))
  })
  assert.ok(tx.size >= 2 && rx.size >= 2, 'TX/RX do not blink')
  assert.equal(motion.setPcb(false), false)
  assert.equal(motion.state().pcb, false)
  motion.update(8.1, { live: true })
  assert.ok(leds.every(m => m.emissiveIntensity === 0))
})

test('the arm sways on its own, looks at the board and nods when clicked, its base fixed; paused, every background motion eases to a stop', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  const arm = room.propSlots.find(s => s.id === 'robotArm').fallback[0]
  const turret = arm.getObjectByName('robot-arm-turret'), boom = arm.getObjectByName('robot-arm-boom')
  assert.ok(turret && boom && boom.parent === turret, 'the arm is not split into turret and boom')
  // The base: what is under the arm's root but not under the turret.
  const base = arm.children.filter(o => o !== turret)
  room.room.updateMatrixWorld(true)
  const rootAt = arm.matrixWorld.clone(), baseAt = base.map(o => o.matrixWorld.clone())
  const still = () => {
    room.room.updateMatrixWorld(true)
    assert.ok(arm.matrixWorld.equals(rootAt), 'the arm’s root moved')
    base.forEach((o, i) => assert.ok(o.matrixWorld.equals(baseAt[i]), 'the base moved'))
  }
  motion.update(0, { live: true })
  const sway = []
  run(motion, 0, 8, { live: true }, () => sway.push(turret.rotation.y))
  assert.ok(Math.max(...sway) > 0.04 && Math.min(...sway) < -0.04, 'the turret does not sway')
  still()
  // Clicked: the turret turns toward the board (by more than its sway) and the boom nods, then back.
  const tool = () => boom.localToWorld(new T.Vector3(0.2, 0, 0))
  motion.armSequence(8)
  const turn = [], nods = []
  run(motion, 8, 3, { live: true }, () => {
    turn.push(Math.abs(turret.rotation.y))
    nods.push(new T.Vector3(1, 0, 0).applyQuaternion(boom.quaternion).y)
    still()
  })
  assert.ok(Math.max(...turn) > 0.3, `the turret turned only ${Math.max(...turn).toFixed(2)}`)
  assert.ok(Math.min(...nods) < -0.05, 'the boom did not nod down')
  assert.ok(turn[turn.length - 1] < 0.12, 'the arm did not come back')
  // At the height of its look the reach points at the board.
  motion.armSequence(20)
  run(motion, 20, 1.2)
  room.room.updateMatrixWorld(true)
  const reach = tool().sub(turret.getWorldPosition(new T.Vector3())).setY(0).normalize()
  const toBoard = room.room.getObjectByName('pcb-led').parent.getWorldPosition(new T.Vector3()).sub(turret.getWorldPosition(new T.Vector3())).setY(0).normalize()
  assert.ok(reach.dot(toBoard) > 0.97, `looking ${Math.acos(reach.dot(toBoard)).toFixed(2)} rad off the board`)

  // Music: the record spins up; paused, it and the sway ease to a halt instead of freezing.
  const record = room.turntable.record
  let t = run(motion, 23, 3, { live: true, music: true })
  const a0 = record.rotation.y
  t = run(motion, t, 0.5, { live: true, music: true })
  assert.ok(Math.abs(record.rotation.y - a0) > 1, 'the record does not turn at 33⅓')
  const spin = []
  let last = record.rotation.y
  t = run(motion, t, 3, { live: false, music: true }, () => {
    spin.push(Math.abs(record.rotation.y - last))
    last = record.rotation.y
  })
  assert.ok(spin[3] > 0.02 && spin[20] < spin[3] && spin[spin.length - 1] === 0, 'the record stopped dead or never stopped')
  const held = turret.rotation.y
  run(motion, t, 2, { live: false, music: true })
  assert.equal(turret.rotation.y, held, 'the arm still sways while paused')
  // Reduced motion: no sway at all, and a click sets off no sequence.
  motion.armSequence(t + 2, true)
  run(motion, t + 2, 1, { live: true, still: true })
  assert.ok(Math.abs(turret.rotation.y) < 1e-6)
  still()
})

/** The real model files, read from disk (meshopt and all), with the loader's texture warnings quiet. */
async function realModels(ids, run) {
  const hadSelf = 'self' in globalThis
  if (!hadSelf) globalThis.self = globalThis
  const warn = console.warn
  console.warn = () => {}
  try {
    const source = glbSource(async url => new Response(await readFile(new URL(`../public${url}`, import.meta.url))))
    return await run(source)
  } finally {
    console.warn = warn
    if (!hadSelf) delete globalThis.self
  }
}

test('the bought robot arm turns at its turret and nods at its shoulder; its base and its root never move', async () => {
  const room = makeLab()
  const slot = room.propSlots.find(s => s.id === 'robotArm')
  await realModels(['robotArm'], async source => {
    let cleanup
    await withFakeCanvas(() => new Promise(resolve => {
      cleanup = mountGlbProps([slot], { skipHeavy: false, delay: 0, source, onChange: () => {}, onProgress: p => { if (p.settled === p.total) resolve() } })
    }))
    try {
      const model = slot.parent.children.find(o => o.name === PROP_SPECS.robotArm.url)
      assert.ok(model, 'the arm did not load')
      const turret = model.getObjectByName('robot-arm-turret'), boom = model.getObjectByName('robot-arm-boom')
      assert.ok(turret && boom && turret.parent === model && boom.parent === turret)
      // Base, turret and boom, merged each on its own: a handful of draw calls.
      let meshes = 0
      model.traverse(o => { if (o.isMesh && !o.userData.hitbox) meshes++ })
      assert.ok(meshes <= 12, `${meshes} draw calls`)
      const baseMeshes = []
      model.traverse(o => {
        if (!o.isMesh || o.userData.hitbox) return
        for (let p = o; p; p = p.parent) if (p === turret) return
        baseMeshes.push(o)
      })
      room.room.updateMatrixWorld(true)
      const inModel = o => new T.Box3().setFromObject(o).applyMatrix4(model.matrixWorld.clone().invert())
      const baseBox = baseMeshes.reduce((b, m) => b.union(inModel(m)), new T.Box3())
      // The base is the low part: the plates and the box under the turntable, nothing of the arm.
      assert.ok(baseBox.max.y < 0.1 && baseBox.min.y < 0.005, `base ${baseBox.min.y.toFixed(3)}–${baseBox.max.y.toFixed(3)}`)
      // The turret's axis is the turntable's; the boom hangs on the shoulder axle, over it.
      assert.ok(Math.abs(turret.position.x) < 0.01 && turret.position.y === 0)
      assert.ok(boom.position.y > 0.12 && boom.position.y < 0.14, `shoulder at ${boom.position.y}`)
      const rootAt = model.matrixWorld.clone(), baseAt = baseMeshes.map(m => m.matrixWorld.clone())
      const motion = createRoomMotion(room.rig, 0)
      motion.update(0, { live: true })
      run(motion, 0, 4)
      motion.armSequence(4)
      let turned = 0, nodded = 0
      run(motion, 4, 2.7, { live: true }, () => {
        turned = Math.max(turned, Math.abs(turret.rotation.y))
        nodded = Math.max(nodded, new T.Quaternion().angleTo(boom.quaternion))
        room.room.updateMatrixWorld(true)
        assert.ok(model.matrixWorld.equals(rootAt), 'the arm’s root turned')
        baseMeshes.forEach((m, i) => assert.ok(m.matrixWorld.equals(baseAt[i]), 'the base moved'))
      })
      // It stands almost facing the board (about 0.15 rad off): the look is a small turn, the nod plain.
      assert.ok(turned > 0.1 && nodded > 0.05, `turned ${turned.toFixed(2)}, nodded ${nodded.toFixed(2)}`)
      // At its look the gripper (the model's -z) points at the board.
      motion.armSequence(10)
      run(motion, 10, 1.2)
      room.room.updateMatrixWorld(true)
      const reach = new T.Vector3(0, 0, -1).transformDirection(turret.matrixWorld).setY(0).normalize()
      const toBoard = room.room.getObjectByName('pcb-led').parent.getWorldPosition(new T.Vector3()).sub(turret.getWorldPosition(new T.Vector3())).setY(0).normalize()
      assert.ok(reach.dot(toBoard) > 0.97)
    } finally {
      cleanup?.()
    }
  })
})

test('the office chair is solid: its one material, marked see-through in the file, draws opaque and writes depth', async () => {
  await realModels(['chair'], async source => {
    const chair = await withFakeCanvas(() => loadGlbProp(PROP_SPECS.chair, source))
    assert.ok(chair)
    const materials = new Set()
    chair.object.traverse(o => { if (o.isMesh) materials.add(o.material) })
    assert.ok(materials.size > 0)
    for (const m of materials) {
      assert.equal(m.transparent, false, 'the chair still draws see-through: its base shows through the seat')
      assert.equal(m.depthWrite, true)
      assert.equal(m.opacity, 1)
    }
    // One mesh: the seat, back, arms, gas lift and star base move as one block.
    let meshes = 0
    chair.object.traverse(o => { if (o.isMesh) meshes++ })
    assert.equal(meshes, 1)
    chair.dispose()
  })
})

test('the door stands ajar under the pointer and swings 35° open in 300 ms on a click, about its hinge', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.update(0, { live: true })
  const leaf = room.room.getObjectByName('door')
  const hinge = new T.Vector3(leaf.userData.hinge.x, 1, leaf.userData.hinge.z)
  const handle = new T.Vector3(leaf.userData.hinge.x - 0.8, 1, leaf.userData.hinge.z)
  motion.hoverDoor(true, 1)
  run(motion, 1, 0.5)
  assert.ok(Math.abs(leaf.rotation.y - DOOR_AJAR) < 1e-9 && DOOR_AJAR > 0.05 && DOOR_AJAR < 0.09)
  motion.hoverDoor(false, 2)
  run(motion, 2, 0.5)
  assert.equal(leaf.rotation.y, 0)
  assert.equal(motion.openDoor(3), DOOR_OPEN_MS)
  run(motion, 3, DOOR_OPEN_MS / 1000 - 0.05)
  assert.ok(leaf.rotation.y > 0.3 && leaf.rotation.y < DOOR_OPEN)
  run(motion, 3.25, 0.1)
  assert.ok(Math.abs(leaf.rotation.y - (35 * Math.PI) / 180) < 1e-6)
  leaf.updateMatrixWorld(true)
  // The hinge stays put; the handle edge comes into the room.
  const local = leaf.worldToLocal(hinge.clone())
  assert.ok(local.distanceTo(hinge) < 1e-6, 'the leaf does not turn about its hinge')
  assert.ok(handle.clone().applyMatrix4(leaf.matrixWorld).z > hinge.z + 0.4)
  // It shuts again on its own.
  run(motion, 3.35, 3)
  assert.equal(motion.state().door, 'shut')
  assert.ok(Math.abs(leaf.rotation.y) < 1e-9)
})

test('the lamps fade instead of snapping, and reduced motion still snaps', () => {
  const room = makeLab()
  const motion = createRoomMotion(room.rig, 0)
  motion.setLamps({ lamp: 1, bar: 1, bench: 1 }, true)
  motion.update(0, { live: true })
  motion.setLamps({ lamp: 0, bar: 1, bench: 0 })
  const fade = []
  run(motion, 0, 1, { live: true }, () => fade.push(motion.state().lamps.lamp))
  assert.ok(fade.filter(v => v > 0.05 && v < 0.95).length >= 5, 'the lamp snapped off')
  assert.equal(motion.state().lamps.lamp, 0)
  assert.equal(motion.state().lamps.bar, 1)
  motion.setLamps({ lamp: 1, bar: 1, bench: 1 })
  motion.update(1.02, { live: false, still: true })
  assert.equal(motion.state().lamps.lamp, 1)
})

test('outlines of moving things ride on them: the drawer’s goes out with it', () => {
  const room = makeLab()
  const scene = new T.Scene()
  scene.add(room.room)
  const monitor = new T.Group()
  const highlight = new HoverHighlightController(scene, room.room, monitor)
  highlight.setHovered('desk-drawer')
  const drawer = room.room.getObjectByName('deskDrawer')
  const outline = drawer.children.find(o => o.name === 'hover-outline')
  assert.ok(outline && outline.visible, 'the drawer’s outline is not on the drawer')
  // Built in the drawer's frame: moving the drawer moves the lines.
  const before = new T.Box3().setFromObject(outline)
  drawer.position.x = DRAWER_TRAVEL
  drawer.updateMatrixWorld(true)
  const after = new T.Box3().setFromObject(outline)
  assert.ok(Math.abs(after.min.x - before.min.x - DRAWER_TRAVEL) < 1e-6)
  highlight.dispose()
})

function tinyGlb() {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Body' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    materials: [{ name: 'Shell', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: positions.byteLength }],
    buffers: [{ byteLength: positions.byteLength }],
  }
  const pad = (bytes, fill) => {
    const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill)
    out.set(bytes)
    return out
  }
  const jsonChunk = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20)
  const binChunk = pad(new Uint8Array(positions.buffer), 0)
  const total = 12 + 8 + jsonChunk.length + 8 + binChunk.length
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, total, true)
  view.setUint32(12, jsonChunk.length, true)
  view.setUint32(16, 0x4e4f534a, true)
  out.set(jsonChunk, 20)
  view.setUint32(20 + jsonChunk.length, binChunk.length, true)
  view.setUint32(24 + jsonChunk.length, 0x004e4942, true)
  out.set(binChunk, 28 + jsonChunk.length)
  return out.buffer
}

test('PIP strolls on through clicks on the room’s objects, freezes in place while a workspace is open, and goes home only on its own or from the dock', async () => {
  const { buddy, dock, rig } = makeLab()
  const motion = createRoomMotion(rig, 0)
  const pip = createBuddyDriver(buddy, dock)
  const LIVE = { running: true, revealed: true, reducedMotion: false }
  const FROZEN = { ...LIVE, running: false }
  const home = buddy.object.position.clone()
  const at = () => buddy.object.position.clone()
  let t = 0, jump = 0
  /** One frame, as RoomScene runs it: the room's motion, then PIP on its own clock. */
  const frame = (state = LIVE, dt = 1 / 30) => {
    const was = at()
    t += dt
    motion.update(t, { live: state.running, still: false, music: false, armHeld: false })
    const { mode } = pip.frame(t, state)
    jump = Math.max(jump, at().distanceTo(was))
    return mode
  }
  // A jump between surfaces covers up to about 0.1 m a frame; the old reset jumped metres at once.
  const TELEPORT = 0.15
  const frames = (seconds, state) => { for (let i = 0; i < seconds * 30; i++) frame(state) }

  // Out of the dock (the dock's switch), and out for a while.
  frame()
  assert.equal(buddy.toggleDock(pip.now(t)), 'leaving')
  frames(6)
  assert.equal(buddy.status(), 'out')
  assert.ok(at().distanceTo(home) > 0.2, 'PIP never left the dock')

  // Clicks on the room's objects, and what they change: the lamps, the chair, the drawer, the blind,
  // the plant, the car, the arm, the soldering station, the board. PIP walks on: no jump, not home.
  jump = 0
  const clicks = [
    () => motion.setLamps({ lamp: 0, bar: 0, bench: 0 }, false),
    () => motion.cycleChair(t, false),
    () => motion.toggleDrawer(t, false),
    () => motion.cycleBlind(t, false),
    () => motion.water(t, false),
    () => motion.flashCar(t, false),
    () => motion.armSequence(t, false),
    () => motion.toggleSolder(t, false),
    () => motion.setPcb(true),
    () => motion.setLamps({ lamp: 1, bar: 1, bench: 1 }, false),
  ]
  for (const click of clicks) {
    click()
    frames(0.4)
    assert.notEqual(buddy.status(), 'docked', 'a click on an object sent PIP home')
  }
  assert.ok(jump < TELEPORT, `PIP jumped ${jump.toFixed(3)} m on a click`)
  assert.ok(at().distanceTo(home) > 0.2)

  // A workspace open (the lighting panel keeps frames coming): PIP stands frozen where it is.
  const frozenAt = at()
  const status = buddy.status()
  for (let i = 0; i < 20 * 30; i++) assert.equal(frame(FROZEN), 'freeze')
  assert.ok(at().distanceTo(frozenAt) < 1e-9, 'PIP moved while frozen')
  assert.equal(buddy.status(), status)
  // Closed: it walks on from that very spot (no catching up on the 20 s, no reset to the dock).
  jump = 0
  frames(3)
  assert.ok(jump < TELEPORT, `PIP jumped ${jump.toFixed(3)} m as the workspace closed`)
  assert.notEqual(buddy.status(), 'docked')

  // Any other workspace stops the frames altogether: the same, over a 30 s gap.
  const pausedAt = at()
  t += 30
  jump = 0
  frame()
  assert.ok(at().distanceTo(pausedAt) < TELEPORT && jump < TELEPORT, 'PIP caught up on the pause in one jump')
  frames(2)
  assert.notEqual(buddy.status(), 'docked')

  // The dock's switch calls it home: it walks there (no teleport) and docks.
  assert.equal(buddy.toggleDock(pip.now(t)), 'returning')
  jump = 0
  for (let i = 0; i < 60 * 30 && buddy.status() !== 'docked'; i++) frame()
  assert.equal(buddy.status(), 'docked')
  assert.ok(jump < TELEPORT, `PIP jumped ${jump.toFixed(3)} m on its way home`)

  // Only the reconstruction and reduced motion stand it at home at once.
  assert.equal(buddyMode({ running: true, revealed: false, reducedMotion: false }), 'rest')
  assert.equal(buddyMode({ running: true, revealed: true, reducedMotion: true }), 'rest')
  assert.equal(buddyMode(FROZEN), 'freeze')
  assert.equal(buddyMode(LIVE), 'run')

  // RoomScene drives PIP through the driver alone: nothing in it stands PIP at home directly, and the
  // lamp switches in the room's click handler never touch PIP.
  const scene = (await Promise.all(['RoomScene.tsx', 'hooks/useRoomPicking.ts'].map(f => readFile(new URL('../src/room3d/scene/' + f, import.meta.url), 'utf8')))).join('\n')
  assert.doesNotMatch(scene, /buddy\.rest\(/)
  assert.match(scene, /pipDriver\.frame\(/)
  const visionRoom = await readFile(new URL('../src/room3d/lab/VisionRoom.tsx', import.meta.url), 'utf8')
  const handler = visionRoom.slice(visionRoom.indexOf('const handleSelectInteractive'), visionRoom.indexOf('}, [lang, showRoomToast, vision])'))
  assert.doesNotMatch(handler, /toggleDock|buddy|rest\(/)
})

test('PIP goes home to charge on its own every four to six strolls', () => {
  const { buddy, dock } = makeLab()
  const pip = createBuddyDriver(buddy, dock)
  const LIVE = { running: true, revealed: true, reducedMotion: false }
  let t = 0
  pip.frame(t, LIVE)
  buddy.toggleDock(pip.now(t))
  let left = false, back = false
  for (let i = 0; i < 30 * 60 * 10 && !back; i++) {
    t += 1 / 30
    pip.frame(t, LIVE)
    if (buddy.status() === 'out') left = true
    if (left && buddy.status() === 'docked') back = true
  }
  assert.ok(left && back, 'PIP never came home on its own')
})

test('the arm rises, swings over and sets the needle down, follows the song, and goes back to its rest', () => {
  const at = {}
  const motion = createRoomMotion({ needle: (over, played, up) => Object.assign(at, { over, played, up }) })
  let t = 0
  const go = (seconds, env, each) => { for (let i = 0; i < seconds * 60; i++) { motion.update(t += 1 / 60, { live: true, ...env }); each?.() } }
  go(0.2, { music: false })
  assert.deepEqual(at, { over: 0, played: 0, up: 0 })
  go(NEEDLE_S + 0.1, { music: true }, () => assert.ok(at.over === 0 || at.over === 1 || at.up === 1, 'it swung with the needle down'))
  assert.deepEqual(at, { over: 1, played: 0, up: 0 })
  go(2, { music: true, played: 0.5 })
  assert.ok(Math.abs(at.played - 0.5) < 1e-9)
  go(NEEDLE_S + 0.1, { music: false, played: 0.5 }, () => assert.ok(at.over === 0 || at.over === 1 || at.up === 1))
  assert.equal(at.over + at.up, 0)
  motion.update(t += 1 / 60, { live: false, still: true, music: true })
  assert.deepEqual([at.over, at.up], [1, 0], 'under reduced motion it is there at once')
})

test('the needle lands on the outer groove and ends by the label', () => {
  const deck = new T.Group()
  const box = (size, x, y, z) => {
    const mesh = new T.Mesh(new T.BoxGeometry(size, size, size), new T.MeshBasicMaterial())
    mesh.position.set(x, y, z)
    deck.add(mesh)
    return mesh
  }
  // The bought deck's own measures.
  const gimbal = box(0.02, 0.281, 0.03, 0.569), needle = box(0.01, -0.369, 0.02, 0.493)
  const centre = new T.Vector3(0, 0.008, 0), radius = 0.43
  const arm = toneArm(deck, [needle, gimbal], gimbal, needle, centre, radius)
  const tip = (...pose) => {
    arm.set(...pose)
    deck.updateMatrixWorld(true)
    const p = needle.getWorldPosition(new T.Vector3())
    return { r: Math.hypot(p.x, p.z) / radius, y: p.y - 0.005 }
  }
  assert.ok(tip(0, 0, 0).r > 1.3, 'on its rest it is clear of the record')
  const first = tip(1, 0, 0), last = tip(1, 1, 0)
  assert.ok(first.r > 0.93 && first.r < 0.98 && Math.abs(first.y - centre.y) < 0.002, JSON.stringify(first))
  assert.ok(last.r > 0.38 && last.r < 0.45, JSON.stringify(last))
  assert.ok(tip(1, 0, 1).y > centre.y + 0.04)
})

test('the sun’s shadows are baked again only while something that throws one moves, its last pose included', () => {
  const motion = createRoomMotion({})
  let t = 0
  const step = env => { motion.update(t += 1 / 60, { live: true, ...env }); return motion.shadowsMoved() }
  for (let i = 0; i < 90; i++) step({})
  // Music (the record and its arm) and the lamps ask for frames, not for shadows.
  motion.setLamps({ lamp: 0, bar: 0, bench: 0 })
  assert.ok(motion.update(t += 1 / 60, { live: true, music: true }), 'it should ask for frames')
  for (let i = 0; i < 60; i++) assert.equal(step({ music: true }), false)
  motion.cycleChair(t)
  let moved = 0
  for (let i = 0; i < 90; i++) moved += step({})
  // 0.9 s of rolling, and one more for where it stopped.
  assert.ok(moved >= 54 && moved <= 57, `${moved}`)
})

test('three’s point and spot lamps are skipped where they do not reach, and the sun is not', () => {
  const { ShaderChunk } = T
  skipLampsOutOfReach()
  const once = ShaderChunk.lights_fragment_begin
  assert.equal(once.split('if ( directLight.visible ) RE_Direct(').length, 3, 'three changed its light loops: see cheaperLights.ts')
  assert.equal(once.split('RE_Direct( directLight').length, 4)
  skipLampsOutOfReach()
  assert.equal(ShaderChunk.lights_fragment_begin, once)
})

test('a room built ahead leaves its textures to be painted after, and builds the same otherwise', () => {
  withFakeCanvas(() => {
    const { built, paintings } = deferPaintings(() => makeRoom())
    assert.ok(built.room.children.length > 20 && paintings.length > 10)
    paintings.forEach(paint => paint())
    assert.equal(deferPaintings(() => 1).paintings.length, 0)
  })
})

test('the speakers hit with the music, shake up close only, and keep a beat of their own when it cannot be heard', () => {
  let at = { scale: 1, hop: 0, sway: 0 }
  const motion = createRoomMotion({ cones: (scale, hop, sway) => { at = { scale, hop, sway } } })
  let t = 0
  const go = (seconds, env, look = () => {}) => { for (const end = t + seconds; t < end;) { motion.update(t += 1 / 60, { live: true, music: true, ...env }); look() } }
  go(3, { beat: 1 })
  assert.ok(at.scale > 1.02 && at.scale < 1.05 && at.hop < 1e-6)
  go(3, { beat: 1, atSpeakers: true })
  assert.ok(at.scale > 1.09 && at.hop > 0.95)
  go(0.1, { beat: 0, atSpeakers: true })
  assert.deepEqual([at.scale, at.hop], [1, 0])
  let most = 0
  go(2, { beat: null, atSpeakers: true }, () => { most = Math.max(most, at.hop) })
  assert.ok(most > 0.9)
  go(3, { music: false, beat: 0, atSpeakers: true })
  assert.deepEqual([at.scale, at.hop], [1, 0])
})

test('the woofer and the tweeter of a speaker each swell about their own middle, and go back', () => {
  // One mesh, as in the model: a wide driver below and a small one above, both facing x.
  const woofer = new T.BoxGeometry(0.02, 0.12, 0.12).translate(0, -0.08, 0), tweeter = new T.BoxGeometry(0.02, 0.06, 0.06).translate(0, 0.06, 0)
  const points = [...woofer.attributes.position.array, ...tweeter.attributes.position.array]
  const own = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3))
  own.setIndex([...woofer.index.array, ...[...tweeter.index.array].map(i => i + woofer.attributes.position.count)])
  const mesh = new T.Mesh(own, new T.MeshBasicMaterial({ name: 'lambert2' }))
  const cones = speakerCones(new T.Group().add(mesh), /lambert2/)
  const box = (from, to) => new T.Box3().setFromArray([...mesh.geometry.attributes.position.array].slice(from * 3, to * 3))
  const count = woofer.attributes.position.count
  pumpCones(cones, 1.1)
  for (const [driver, middle, width] of [[box(0, count), -0.08, 0.12], [box(count, 2 * count), 0.06, 0.06]]) {
    const centre = driver.getCenter(new T.Vector3()), size = driver.getSize(new T.Vector3())
    assert.ok(Math.abs(centre.y - middle) < 1e-6 && Math.abs(centre.x) < 1e-6, 'it stays where it is mounted')
    assert.ok(Math.abs(size.z - width * 1.1) < 1e-6 && size.x > 0.02 * 1.2, 'and comes out more than it widens')
  }
  pumpCones(cones, 1)
  points.forEach((v, i) => assert.ok(Math.abs(mesh.geometry.attributes.position.array[i] - v) < 1e-7))
  releaseCones(cones)
  assert.equal(mesh.geometry, own)
})
