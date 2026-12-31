import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { makeRoom } from './src/room3d/scene/room';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { findInteractiveTarget, shown, targetAlong } from './src/room3d/scene/hitbox';
      export { mountGlbProps, PROP_SPECS } from './src/room3d/scene/props/hybridProps';
      export { glbSource, loadGlbProp } from './src/room3d/scene/props/loadGlbProp';
      export { pluck } from './src/room3d/lab/strum';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as map from './src/room3d/scene/buddyMap';
      export { INTERACTIVE_REGISTRY, objectOfWorkspace } from './src/room3d/lab/interactions';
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
  makeRoom, createDeskBuddy, findInteractiveTarget, shown, targetAlong, mountGlbProps, PROP_SPECS, glbSource, loadGlbProp, pluck, layout, map,
  INTERACTIVE_REGISTRY, objectOfWorkspace, T,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const NEW_IDS = [
  'robot-arm', 'pcb-bench', 'soldering-station', 'multimeter', 'oscilloscope', 'whiteboard',
  'pegboard', 'pip-dock', 'porsche-911', 'turntable', 'lab-door', 'bench-notebook', 'bench-lamp',
]
/** Clickable from the start through a built-in piece; the bench lamp only once its model is in. */
const BUILT_IN = NEW_IDS.filter(id => id !== 'bench-lamp')
const STATIONS = NEW_IDS.filter(id => !['turntable', 'lab-door', 'bench-lamp'].includes(id))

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

const room = withFakeCanvas(() => makeRoom({ accentLights: false }))
room.room.updateMatrixWorld(true)

/** The room's home view: the orthographic camera looks along this, from up and to the front right. */
const HOME_VIEW = new T.Vector3(8.8, 7.6, 10.8).normalize()

/**
 * What a click at `point` lands on, seen from `view`: the nearest hit that stands for something,
 * past untagged pieces, as RoomScene's pointer handlers resolve it.
 */
function pick(root, point, view = HOME_VIEW) {
  return targetAlong(rayHits(root, point, view), root)
}

/** Everything a ray through `point` from `view` hits, hidden objects included (three.js casts them too). */
function rayHits(root, point, view = HOME_VIEW) {
  return new T.Raycaster(point.clone().addScaledVector(view, 40), view.clone().negate(), 0, 80).intersectObject(root, true)
}

/** Every invisible hitbox under `root`, with the id it stands for. */
function hitboxes(root) {
  const out = []
  root.traverse(o => { if (o.userData.hitbox) out.push({ box: o, id: findInteractiveTarget(o).id }) })
  return out
}

/** The centre and eight points inside a hitbox, in world space. */
function samples(mesh) {
  const box = new T.Box3().setFromObject(mesh)
  const c = box.getCenter(new T.Vector3()), h = box.getSize(new T.Vector3()).multiplyScalar(0.3)
  const points = [c]
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) points.push(c.clone().add(new T.Vector3(x * h.x, y * h.y, z * h.z)))
  return points
}

test('the new lab objects are registered with bilingual names, descriptions and the right workspaces', () => {
  for (const id of NEW_IDS) {
    const meta = INTERACTIVE_REGISTRY[id]
    assert.ok(meta, `${id} is not registered`)
    assert.equal(meta.id, id)
    for (const field of ['name', 'description', 'tooltip']) {
      assert.ok(meta[field].en.trim().length > 0 && meta[field].vi.trim().length > 0, `${id}: ${field} needs en and vi`)
    }
    assert.equal(meta.anchor.length, 3)
  }
  assert.deepEqual(
    Object.fromEntries(NEW_IDS.map(id => [id, INTERACTIVE_REGISTRY[id].name])),
    {
      'robot-arm': { en: 'Robotic Arm', vi: 'Tay máy robot' },
      'pcb-bench': { en: 'PCB & Breadboard', vi: 'Mạch PCB & Breadboard' },
      'soldering-station': { en: 'Soldering Station', vi: 'Trạm hàn' },
      multimeter: { en: 'Multimeter', vi: 'Đồng hồ vạn năng' },
      oscilloscope: { en: 'Oscilloscope', vi: 'Máy hiện sóng' },
      whiteboard: { en: 'AI Research Whiteboard', vi: 'Bảng kính AI' },
      pegboard: { en: 'Tool Pegboard', vi: 'Bảng dụng cụ' },
      'pip-dock': { en: 'PIP Charging Dock', vi: 'Dock sạc PIP' },
      'porsche-911': { en: 'Porsche 911', vi: 'Porsche 911' },
      turntable: { en: 'Vinyl Turntable', vi: 'Mâm đĩa than' },
      'lab-door': { en: 'Lab Door', vi: 'Cửa 01 / lab' },
      'bench-notebook': { en: 'Lab Notebook', vi: 'Sổ ghi chép lab' },
      'bench-lamp': { en: 'Bench Lamp', vi: 'Đèn bàn lab' },
    },
  )
  // The turntable shares the speakers' music player; the door leads out; each station opens its
  // own workspace.
  assert.equal(INTERACTIVE_REGISTRY.turntable.workspace, INTERACTIVE_REGISTRY.speakers.workspace)
  assert.equal(INTERACTIVE_REGISTRY['lab-door'].workspace, 'lab_exit')
  // The bench lamp is a lamp: like the desk lamp, a click switches it, and its panel is the lighting one.
  assert.equal(INTERACTIVE_REGISTRY['bench-lamp'].workspace, INTERACTIVE_REGISTRY.lighting_lamp.workspace)
  const workspaces = new Set()
  for (const id of STATIONS) {
    const ws = INTERACTIVE_REGISTRY[id].workspace
    assert.equal(objectOfWorkspace(ws), id)
    workspaces.add(ws)
  }
  assert.equal(workspaces.size, STATIONS.length)
  // Shared by the speakers and the turntable: the first one listed stands for it. No object opens the jersey display.
  assert.equal(objectOfWorkspace('music_player'), 'speakers')
  assert.equal(objectOfWorkspace('jersey_display'), null)
})

test('objects are named for what they are; the description and tooltip say what they open', () => {
  const renamed = {
    main_computer: [{ en: 'Main Display', vi: 'Màn hình chính' }, 'Main Display', 'Màn hình chính', 'Coming soon', 'Sắp có'],
    macbook: [{ en: 'MacBook & PIP', vi: 'MacBook & PIP' }, 'PIP', 'PIP'],
    bookshelf: [{ en: 'Bookshelf', vi: 'Kệ sách' }, 'Bookshelf', 'Kệ sách', 'AI20K', 'AI20K'],
    compute_node: [{ en: 'Mac Studio', vi: 'Mac Studio' }, 'Mac Studio', 'Mac Studio', 'GitHub, LinkedIn', 'GitHub, LinkedIn'],
  }
  for (const [id, [name, appEn, appVi, soonEn = appEn, soonVi = appVi]] of Object.entries(renamed)) {
    const meta = INTERACTIVE_REGISTRY[id]
    assert.deepEqual(meta.name, name, id)
    assert.ok(meta.description.en.includes(soonEn) && meta.tooltip.en.includes(appEn), `${id}: en text does not name ${appEn}`)
    assert.ok(meta.description.vi.includes(soonVi) && meta.tooltip.vi.includes(appVi), `${id}: vi text does not name ${appVi}`)
  }
  // The tools they stand for are unchanged; the archive keeps its name.
  assert.equal(INTERACTIVE_REGISTRY.main_computer.workspace, 'vision_workspace')
  assert.equal(INTERACTIVE_REGISTRY.macbook.workspace, 'dev_terminal')
  assert.equal(INTERACTIVE_REGISTRY.bookshelf.workspace, 'cv_library')
  assert.equal(INTERACTIVE_REGISTRY.compute_node.workspace, 'vehicle_vision')
  assert.deepEqual(INTERACTIVE_REGISTRY.hidden_archive.name, { en: 'Unlisted Volume', vi: 'Tập lưu trữ ẩn' })
  // The soldering station and the multimeter are two objects now, at their two ends of the bench.
  assert.equal(INTERACTIVE_REGISTRY['solder-meter'], undefined)
  const iron = new T.Vector3(...INTERACTIVE_REGISTRY['soldering-station'].anchor)
  assert.ok(iron.distanceTo(new T.Vector3(...INTERACTIVE_REGISTRY.multimeter.anchor)) > 1)
})

test('every new object is tagged in the scene and its hitbox, where its anchor says, takes a click from the home view', () => {
  const tagged = new Map()
  room.room.traverse(o => {
    const id = o.userData.interactiveId
    if (id) tagged.set(id, (tagged.get(id) ?? 0) + 1)
  })
  for (const id of BUILT_IN) assert.ok(tagged.get(id) > 0, `${id} carries no interactiveId in the room`)

  const boxes = hitboxes(room.room)
  for (const id of BUILT_IN.filter(id => id !== 'turntable')) {
    const own = boxes.filter(b => b.id === id)
    assert.ok(own.length > 0, `${id} has no hitbox`)
    for (const { box } of own) {
      assert.equal(box.material.visible, false, `${id}: the hitbox shows`)
      assert.equal(box.castShadow, false)
      assert.equal(box.userData.recon, 'skip')
    }
    // The anchor sits on one of its boxes, within a hand's breadth.
    const anchor = new T.Vector3(...INTERACTIVE_REGISTRY[id].anchor)
    const nearest = Math.min(...own.map(({ box }) => new T.Box3().setFromObject(box).distanceToPoint(anchor)))
    assert.ok(nearest < 0.15, `${id}: anchor ${anchor.toArray()} is ${nearest.toFixed(2)} m from its hitbox`)
    // Clicked from the room's home view, at least part of it answers with its own id.
    const answered = own.some(({ box }) => samples(box).some(p => pick(room.room, p).id === id))
    assert.ok(answered, `${id} cannot be clicked from the home view`)
  }

  // The turntable stays clickable through its built-in deck, as before.
  const deck = []
  room.room.traverse(o => { if (o.userData.interactiveId === 'turntable') deck.push(o) })
  assert.ok(deck.some(group => samples(group).some(p => pick(room.room, p).id === 'turntable')))

  // The old objects keep their tags.
  for (const id of ['macbook', 'compute_node', 'notebook', 'coffee', 'clock', 'bookshelf', 'hidden_archive']) {
    assert.ok(tagged.get(id) > 0, `${id} lost its tag`)
  }
})

test('the bought models carry the same tags as the stand-ins they replace, and a hidden stand-in never takes a click', async () => {
  const want = {
    robotArm: 'robot-arm', solderingStation: 'soldering-station', multimeter: 'multimeter', porsche: 'porsche-911', turntable: 'turntable',
    benchLamp: 'bench-lamp',
  }
  const slots = room.propSlots.filter(slot => slot.id in want)
  assert.deepEqual(Object.fromEntries(slots.map(s => [s.id, s.interactiveId])), want)

  // Fit a tiny model into each slot, as the room does once the real files arrive.
  const saved = {}
  for (const slot of slots) {
    saved[slot.id] = PROP_SPECS[slot.id]
    PROP_SPECS[slot.id] = { url: `/models/${slot.id}.glb`, fit: { x: 0.2 } }
  }
  const files = Object.fromEntries(slots.map(s => [PROP_SPECS[s.id].url, true]))
  const fetchFile = async url => (files[url] ? new Response(tinyGlb(), { status: 200, headers: { 'content-type': 'model/gltf-binary' } }) : new Response('', { status: 404 }))
  let cleanup
  try {
    await new Promise(resolve => {
      cleanup = mountGlbProps(slots, {
        skipHeavy: false, delay: 0, source: glbSource(fetchFile), onChange: () => {},
        onProgress: p => { if (p.settled === p.total) resolve() },
      })
    })
    room.room.updateMatrixWorld(true)
    for (const slot of slots) {
      const id = want[slot.id]
      assert.ok(slot.fallback.every(o => o.visible === false), `${slot.id}: the stand-in still shows`)
      // The model's own click box: tagged by the slot, it answers where the model now stands.
      const model = slot.parent.children.find(o => o.name === PROP_SPECS[slot.id].url)
      assert.ok(model, `${slot.id} was not mounted`)
      assert.equal(model.userData.interactiveId, id)
      const proxy = model.children.find(o => o.isMesh)
      assert.ok(samples(proxy).some(p => pick(room.room, p).id === id), `${slot.id}: the model takes no click`)
      // The hidden stand-in's hitbox is out of the raycast.
      for (const fallback of slot.fallback) {
        fallback.traverse(o => {
          if (!o.userData.hitbox) return
          const centre = new T.Box3().setFromObject(o).getCenter(new T.Vector3())
          const hits = []
          o.raycast(new T.Raycaster(centre.clone().addScaledVector(HOME_VIEW, 5), HOME_VIEW.clone().negate()), hits)
          assert.equal(hits.length, 0, `${slot.id}: a hidden stand-in took the ray`)
        })
      }
    }
  } finally {
    cleanup?.()
    for (const id of Object.keys(saved)) PROP_SPECS[id] = saved[id]
  }
  // Models out again: the stand-ins and their hitboxes are back.
  room.room.updateMatrixWorld(true)
  for (const slot of slots) {
    assert.ok(slot.fallback.every(o => o.visible !== false))
  }
  assert.ok(hitboxes(room.room).some(({ id, box }) => id === 'robot-arm' && samples(box).some(p => pick(room.room, p).id === 'robot-arm')))
})

// ------------------------------------------------------------------ PIP while it moves

const makeBuddy = (seed = 1207) => createDeskBuddy({
  stops: map.buddyStops, paths: map.buddyPaths, surfaceBelow: map.surfaceBelow,
  viewYaw: map.buddyViewYaw, height: layout.buddyHeight, dock: { reach: layout.buddyDockReach }, seed,
})

/** PIP's middle in world space. */
function middleOf(buddy) {
  buddy.object.updateMatrixWorld(true)
  return buddy.object.localToWorld(new T.Vector3(0, 40, 0))
}

/** Runs PIP at 60 fps from `start` until `until(t)` is true (or `seconds` pass); returns the time. */
function runUntil(buddy, until, seconds = 120, start = 10) {
  for (let i = 0; i <= seconds * 60; i++) {
    const t = start + i / 60
    buddy.update(t)
    if (until(t)) return t
  }
  return null
}

function hitbox(buddy) {
  return buddy.object.getObjectByName('pip-hitbox')
}

test('PIP is hit anywhere it goes: walking, jumping or docked, a click on it lands on PIP and its terminal', () => {
  const scene = new T.Group()
  const buddy = makeBuddy()
  scene.add(buddy.object)
  // Docked: its own size, so the dock round it keeps its clicks.
  assert.equal(hitbox(buddy).scale.x, 1)
  assert.equal(hitbox(buddy).material.visible, false)
  assert.equal(findInteractiveTarget(hitbox(buddy)).pip, true)

  let walking = 0, flying = 0, last = null
  runUntil(buddy, () => {
    const at = buddy.object.position.clone()
    const moved = last && at.distanceTo(last) > 1e-5
    last = at
    if (!moved) return false
    const target = pick(scene, middleOf(buddy))
    assert.deepEqual(target, { id: 'macbook', pip: true }, `missed a moving PIP at ${at.toArray().map(v => v.toFixed(2))}`)
    // A little off its body still counts: the box is wider than PIP out of the dock.
    const beside = middleOf(buddy).add(new T.Vector3(0.12, 0, 0).applyAxisAngle(new T.Vector3(0, 1, 0), buddy.object.rotation.y))
    assert.equal(pick(scene, beside).pip, true, 'a pointer just beside a walking PIP misses it')
    if (hitbox(buddy).scale.x > 1.3) walking++
    const ground = map.surfaceBelow(at.x, at.z, at.y + 0.01)
    if (at.y - ground > 0.05) flying++
    return walking > 200 && flying > 20
  })
  assert.ok(walking > 200, 'PIP never walked out of its dock')
  assert.ok(flying > 20, 'PIP never jumped')
})

test('PIP answers hover and click while it walks: it stops, turns to the camera, waits while attended, and hops', () => {
  const buddy = makeBuddy()
  let prev = buddy.object.position.clone()
  // Out on a walk, away from home.
  const t = runUntil(buddy, () => {
    const now = buddy.object.position.clone()
    const stepping = now.distanceTo(prev) > 1e-4 && !buddy.docked() && hitbox(buddy).scale.x > 1.3
    prev = now
    return stepping && Math.abs(now.y - map.surfaceBelow(now.x, now.z, now.y + 0.01)) < 0.005
  })
  assert.ok(t, 'PIP never walked')

  // Hover with the camera off to one side: PIP stops where it is and turns to face it.
  const cameraYaw = 0.9
  buddy.react('hover', t, cameraYaw)
  const stopped = buddy.object.position.clone()
  let now = t
  for (let i = 1; i <= 60 * 4; i++) {
    now = t + i / 60
    buddy.attend(now, cameraYaw)
    buddy.update(now)
    assert.ok(buddy.object.position.distanceTo(stopped) < 1e-9, 'PIP kept walking while hovered')
  }
  const facing = Math.atan2(Math.sin(buddy.object.rotation.y - cameraYaw), Math.cos(buddy.object.rotation.y - cameraYaw))
  assert.ok(Math.abs(facing) < 0.05, `PIP faces ${buddy.object.rotation.y.toFixed(2)}, not the camera at ${cameraYaw}`)

  // Click: a hop, right where it stands.
  buddy.react('click', now, cameraYaw)
  buddy.update(now + 0.25)
  assert.ok(buddy.object.position.y > stopped.y + 0.02, 'no hop on click')
  assert.ok(Math.hypot(buddy.object.position.x - stopped.x, buddy.object.position.z - stopped.z) < 1e-9)

  // Left alone again, PIP goes back to its strolls.
  const resumed = runUntil(buddy, () => buddy.object.position.distanceTo(stopped) > 0.05, 30, now + 0.3)
  assert.ok(resumed, 'PIP never moved again after the pointer left')
})

test('hovered in mid-jump, PIP lands first and then waits instead of starting to play', () => {
  const buddy = makeBuddy()
  const t = runUntil(buddy, () => {
    const { x, y, z } = buddy.object.position
    return y - map.surfaceBelow(x, z, y + 0.01) > 0.08
  })
  assert.ok(t, 'PIP never jumped')
  buddy.react('hover', t, 0)
  let now = t
  for (let i = 1; i <= 60 * 3; i++) {
    now = t + i / 60
    buddy.attend(now, 0)
    buddy.update(now)
  }
  const { x, y, z } = buddy.object.position
  assert.ok(map.buddyStops.some(s => Math.hypot(s.at[0] - x, s.at[1] - y, s.at[2] - z) < 1e-6), 'PIP did not land on a stop')
  assert.equal(buddy.activity(), null, 'PIP started playing while the pointer was on it')
})

test('in its dock PIP still answers hover and click, and stays docked facing out', () => {
  const buddy = makeBuddy()
  buddy.update(10)
  const homeYaw = map.buddyStops[0].yaw
  buddy.react('hover', 10, homeYaw + 1.2)
  for (let i = 1; i <= 120; i++) {
    buddy.attend(10 + i / 60, homeYaw + 1.2)
    buddy.update(10 + i / 60)
  }
  assert.ok(buddy.docked())
  assert.ok(Math.abs(buddy.object.rotation.y - homeYaw) < 1e-6, 'PIP turned round inside its dock')
  buddy.react('click', 12)
  buddy.update(12.25)
  assert.ok(buddy.object.position.y > map.buddyStops[0].at[1] + 0.02, 'no hop in the dock')
  assert.equal(hitbox(buddy).scale.x, 1)
})

test('in the room, a click on PIP resting in its dock lands on PIP; just in front of it, on the dock', () => {
  room.buddy.rest()
  room.room.updateMatrixWorld(true)
  assert.deepEqual(pick(room.room, middleOf(room.buddy)), { id: 'macbook', pip: true })
  const dockBox = room.dock.object.getObjectByName('pip-dock-hitbox')
  const answers = samples(dockBox).map(p => pick(room.room, p).id)
  assert.ok(answers.includes('pip-dock'), `the dock takes no click round PIP: ${answers}`)
  // Fitted to the plinth (0.28 × 0.25 m), not to the cable running off along the desk.
  const { width, depth } = dockBox.geometry.parameters
  assert.ok(width < 0.3 && depth < 0.27, `dock hitbox ${width.toFixed(3)} × ${depth.toFixed(3)} m`)
})

/** A real binary glTF: one triangle standing 1 m tall and wide. */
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

test('a desk stand-in hidden behind its model takes no hover or click: the pointer looks past it', () => {
  const slots = room.propSlots.filter(slot => ['laptop', 'deskLamp', 'speakerLeft', 'speakerRight'].includes(slot.id))
  const standIns = [...new Set(slots.flatMap(slot => slot.fallback))]
  assert.ok(standIns.length >= 3)
  // Hidden as mountGlbProps hides them once their models are in (here no model takes their place).
  standIns.forEach(o => { o.visible = false })
  try {
    room.room.updateMatrixWorld(true)
    let ghostRays = 0
    for (const standIn of standIns) {
      standIn.traverse(o => {
        if (!o.isMesh || o.userData.hitbox) return
        for (const point of samples(o)) {
          const hits = rayHits(room.room, point)
          // three.js still reports the hidden stand-in...
          if (hits.some(h => !shown(h.object) && findInteractiveTarget(h.object).id)) ghostRays++
          // ...but what the pointer lands on is always something that shows.
          const target = targetAlong(hits, room.room)
          if (!target.id) continue
          const shownIds = new Set(hits.filter(h => shown(h.object)).map(h => findInteractiveTarget(h.object).id))
          assert.ok(shownIds.has(target.id), `${target.id} picked through a hidden stand-in`)
        }
      })
    }
    assert.ok(ghostRays > 0, 'the rays should cross the hidden stand-ins')
  } finally {
    standIns.forEach(o => { o.visible = true })
    room.room.updateMatrixWorld(true)
  }
})

/** A model file as the room fits it, its textures left out (there is no image decoder here). */
async function realProp(id) {
  const file = await readFile(new URL(`../public${PROP_SPECS[id].url}`, import.meta.url))
  const length = file.readUInt32LE(12)
  const json = JSON.parse(file.subarray(20, 20 + length).toString())
  for (const material of json.materials) for (const key of ['normalTexture', 'occlusionTexture', 'emissiveTexture']) delete material[key]
  for (const { pbrMetallicRoughness: pbr = {} } of json.materials) {
    delete pbr.baseColorTexture
    delete pbr.metallicRoughnessTexture
  }
  delete json.textures
  delete json.images
  const text = Buffer.from(JSON.stringify(json).padEnd(length, ' '))
  const bare = Buffer.concat([file.subarray(0, 20), text, file.subarray(20 + length)])
  return loadGlbProp(PROP_SPECS[id], glbSource(async () => new Response(bare)))
}

test('the bought keyboard and mouse stand on the desk pad, square where the drawn ones were', async () => {
  for (const id of ['keyboard', 'mouse']) {
    const slot = room.propSlots.find(s => s.id === id)
    const drawn = new T.Box3().setFromObject(slot.fallback[0])
    const prop = await realProp(id)
    prop.object.position.set(...slot.at)
    prop.object.rotation.y = slot.yaw
    const box = new T.Box3().setFromObject(prop.object)
    assert.ok(Math.abs(box.min.y - layout.deskPadTop) < 1e-4, `${id} sinks or floats: ${box.min.y - layout.deskPadTop}`)
    assert.ok(Math.abs(drawn.min.y - layout.deskPadTop) < 2e-3, id)
    const a = box.getCenter(new T.Vector3()), b = drawn.getCenter(new T.Vector3())
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01, `${id} moved`)
    const size = box.getSize(new T.Vector3()), was = drawn.getSize(new T.Vector3())
    assert.ok(size.x <= was.x + 0.01 && size.z <= was.z + 0.01 && size.z > was.z * 0.9, `${id}: ${size.toArray()} for ${was.toArray()}`)
  }
})

test('the guitar stands on the floor clear of the desk, the shelf and PIP’s ways, and is no part of what the room waits for', async () => {
  assert.ok(!room.propSlots.some(slot => slot.id === 'guitar'))
  const [slot] = room.lateSlots
  assert.equal(slot.interactiveId, 'electric-guitar')
  const prop = await realProp('guitar')
  prop.object.position.set(...slot.at)
  prop.object.rotation.y = slot.yaw
  const box = new T.Box3().setFromObject(prop.object)
  assert.ok(Math.abs(box.min.y - 0.006) < 1e-4)
  const desk = map.floorObstacles.find(f => f.name === 'cv-desk').rect, shelf = map.floorObstacles.find(f => f.name === 'left-bookcase').rect
  assert.ok(box.min.z > desk.z1, 'in the desk')
  // Its feet and body, point by point: it reaches beside the shelf, not into it.
  const point = new T.Vector3()
  prop.object.updateMatrixWorld(true)
  prop.object.traverse(o => {
    if (!o.isMesh) return
    const at = o.geometry.attributes.position
    for (let i = 0; i < at.count; i += 7) {
      point.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld)
      assert.ok(point.x > shelf.x1 || point.z < shelf.z0, `in the shelf at ${point.toArray()}`)
    }
  })
  const own = map.floorObstacles.find(f => f.name === 'guitar').rect
  assert.ok(own.x0 <= box.min.x + 0.01 && own.x1 >= box.max.x - 0.01 && own.z0 <= box.min.z + 0.01 && own.z1 >= box.max.z - 0.01, 'PIP does not see all of it')
})

test('a plucked string starts loud, rings at its pitch and ends in silence', () => {
  const rate = 44100, string = pluck(110, rate)
  const loud = (from, to) => Math.sqrt(string.slice(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from))
  assert.ok(loud(0, 4000) > 4 * loud(string.length - 8000, string.length))
  assert.equal(Math.abs(string.at(-1)), 0)
  // It repeats each period.
  const period = Math.round(rate / 110) + 0
  let same = 0, power = 0
  for (let i = 5000; i < 9000; i++) {
    same += string[i] * string[i + period]
    power += string[i] ** 2
  }
  assert.ok(same / power > 0.8, `${same / power}`)
})
