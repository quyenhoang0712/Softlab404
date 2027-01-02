import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true }) }) }

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/room3d/scene/props/heldObject'; export { explode } from './src/room3d/scene/props/explode'; export { buildPorscheGT3RS } from './src/room3d/scene/props/porscheModel'; export * as T from 'three'`, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm',
})
const { T, takeOut, heldTransform, freeArea, firstTurn, dragged, HELD_LAYER, explode, buildPorscheGT3RS } =
  await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const size = { width: 1440, height: 900 }
const insets = { top: 60, bottom: 50 }

function setup() {
  const camera = new T.OrthographicCamera(-720, 720, 450, -450, 0.1, 70)
  camera.position.set(8, 8, 10)
  camera.lookAt(0, 1, 0)
  camera.zoom = 110
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const room = new T.Group()
  // A shelf scaled unevenly, as the bookcases are.
  const shelf = new T.Group()
  shelf.rotation.y = 0.4
  shelf.scale.set(1.2, 1, 0.8)
  const car = new T.Group()
  car.userData.interactiveId = 'porsche-911'
  car.position.set(1, 1.5, -1)
  const body = new T.Mesh(new T.BoxGeometry(0.2, 0.07, 0.4), new T.MeshBasicMaterial())
  body.receiveShadow = true
  car.add(body)
  shelf.add(car)
  room.add(shelf)
  room.updateMatrixWorld(true)
  return { camera, room, car, body }
}

/** The body's corners on the screen, in pixels. */
const corners = (body, camera) => {
  const at = body.geometry.attributes.position
  return Array.from({ length: at.count }, (_, i) => {
    const p = new T.Vector3().fromBufferAttribute(at, i).applyMatrix4(body.matrixWorld).project(camera)
    return [(p.x + 1) * size.width / 2, (1 - p.y) * size.height / 2]
  })
}

test('held, an object stays in the free part of the screen however it is turned', () => {
  const { camera, room, body } = setup()
  const held = takeOut(room, 'porsche-911')
  let turn = firstTurn('porsche-911')
  for (let i = 0; i < 60; i++) {
    turn = dragged(turn, 37, i % 7 < 4 ? 45 : -50)
    held.place(heldTransform(held.box, camera, size, freeArea(size, insets, 260), turn, 1))
    for (const [x, y] of corners(body, camera)) {
      assert.ok(x >= 0 && x <= size.width && y >= insets.top && y <= size.height - 260, `${x}, ${y}`)
    }
  }
})

test('it starts from its place, and goes back to it as it was', () => {
  const { camera, room, car, body } = setup()
  const home = body.matrixWorld.clone()
  const held = takeOut(room, 'porsche-911')
  assert.equal(body.layers.mask, 1 << HELD_LAYER)
  held.place(heldTransform(held.box, camera, size, freeArea(size, insets, 0), firstTurn('porsche-911'), 0))
  body.matrixWorld.elements.forEach((v, i) => assert.ok(Math.abs(v - home.elements[i]) < 1e-9))
  held.place(heldTransform(held.box, camera, size, freeArea(size, insets, 0), firstTurn('porsche-911'), 1))
  held.release()
  room.updateMatrixWorld()
  body.matrixWorld.elements.forEach((v, i) => assert.ok(Math.abs(v - home.elements[i]) < 1e-9))
  assert.equal(body.layers.mask, 1)
  assert.equal(body.receiveShadow, true)
  assert.equal(car.matrixAutoUpdate, true)
  assert.equal(takeOut(room, 'clock'), null)
})

test('a drag to the right turns the front to the right, and it never tips over', () => {
  const turn = dragged({ yaw: 0, tip: 0 }, 50, 0)
  assert.ok(new T.Vector3(0, 0, 1).applyAxisAngle(new T.Vector3(0, 1, 0), turn.yaw).x > 0)
  assert.ok(dragged(turn, 0, 9999).tip < Math.PI / 2)
})

test('the built-in car comes apart into named pieces, with not a triangle lost, and goes back together', () => {
  const car = buildPorscheGT3RS(0.92)
  const root = new T.Group()
  root.add(car)
  root.updateMatrixWorld(true)
  const triangles = o => {
    let n = 0
    o.traverse(m => { if (m.isMesh && m.visible) n += (m.geometry.index ?? m.geometry.attributes.position).count / 3 })
    return n
  }
  const before = triangles(car)
  const apart = explode('porsche-911', [root], HELD_LAYER)
  assert.equal(triangles(car), before)
  const names = apart.parts.map(p => p.name.en)
  assert.equal(new Set(names).size, names.length)
  for (const piece of ['Tyre', 'Rim', 'Brake disc', 'Brake caliper']) assert.equal(names.filter(n => n.startsWith(`${piece},`)).length, 4, piece)
  for (const piece of ['Roof', 'Body shell', 'Cabin glass', 'Rear wing', 'Front bumper', 'Rear bumper', 'Left headlight', 'Right headlight', 'Tail lights']) assert.ok(names.includes(piece), piece)
  apart.set(1)
  const at = name => new T.Box3().setFromObject(apart.parts.find(p => p.name.en === name).group).getCenter(new T.Vector3())
  assert.ok(at('Tyre, front left').x > 0.2 && at('Tyre, rear right').x < -0.2)
  assert.ok(apart.reach > 1.2)
  apart.highlight(apart.parts[0].name)
  apart.dispose()
  assert.equal(triangles(car), before)
  assert.equal(car.children.every(o => o.isMesh), true)
})

test('the robot arm comes apart whatever its pose, its pieces follow its sway, and its joints stay as they were', () => {
  const box = (name, material, size, at) => {
    const mesh = new T.Mesh(new T.BoxGeometry(...size), new T.MeshStandardMaterial({ name: material }))
    mesh.name = name
    mesh.position.set(...at)
    return mesh
  }
  // In metres, y up, the gripper toward -z, as the bought model stands.
  const build = material => {
    const root = new T.Group()
    const turret = new T.Group()
    turret.name = 'robot-arm-turret'
    const boom = new T.Group()
    boom.name = 'robot-arm-boom'
    boom.position.y = 0.13
    root.add(box('plate', material, [0.3, 0.005, 0.3], [0, 0.0165, 0]), turret)
    turret.add(box('servo', material, [0.05, 0.05, 0.05], [0, 0.128, 0]), boom)
    boom.add(box('tip', material, [0.01, 0.01, 0.1], [0, 0.3, -0.236]))
    turret.rotation.y = 0.5
    boom.rotation.x = 0.3
    root.position.set(-1, 0.8, -1.4)
    root.updateMatrixWorld(true)
    return { root, turret, boom }
  }
  for (const [material, names] of [
    ['Material.003', ['Base plate and feet', 'Shoulder servo', 'Upper fingertip']],
    ['', ['Base', 'Turret', 'Arm and gripper']],
  ]) {
    const { root, turret, boom } = build(material)
    const pose = boom.quaternion.clone()
    const apart = explode('robot-arm', [root], HELD_LAYER)
    assert.deepEqual(apart.parts.map(p => p.name.en).sort(), [...names].sort())
    assert.ok(boom.quaternion.equals(pose))
    const tip = boom.children[0]
    const drawn = () => new T.Box3().setFromObject(apart.parts.find(p => p.name.en === names[2]).group).getCenter(new T.Vector3())
    const real = () => new T.Box3().setFromObject(tip).getCenter(new T.Vector3())
    boom.rotation.x = -0.2
    turret.rotation.y = -0.4
    root.updateMatrixWorld(true)
    apart.set(0)
    root.updateMatrixWorld(true)
    assert.ok(drawn().distanceTo(real()) < 1e-6, `${drawn().distanceTo(real())}`)
    apart.set(1)
    root.updateMatrixWorld(true)
    assert.ok(drawn().distanceTo(real()) > 0.08)
    apart.dispose()
    assert.equal(tip.visible, true)
  }
})

test('the turntable comes out seen from above with its lid gone, and gets it back in its place', () => {
  const { camera } = setup()
  const room = new T.Group()
  const deck = new T.Group()
  deck.userData.interactiveId = 'turntable'
  deck.rotation.y = Math.PI / 2
  const base = new T.Mesh(new T.BoxGeometry(0.4, 0.1, 0.36), new T.MeshBasicMaterial())
  const lid = new T.Mesh(new T.BoxGeometry(0.4, 0.4, 0.05), new T.MeshBasicMaterial({ transparent: true, opacity: 0.4 }))
  lid.name = 'couvercle_lambert2_0'
  lid.position.y = 0.3
  deck.add(base, lid)
  room.add(deck)
  room.updateMatrixWorld(true)
  const held = takeOut(room, 'turntable')
  assert.ok(Math.abs(held.box.max.y - 0.05) < 1e-6, 'the lid is no part of what is framed')
  const put = at => held.place(heldTransform(held.box, camera, size, freeArea(size, insets, 0), firstTurn('turntable'), at), at)
  put(0)
  assert.ok(lid.visible && Math.abs(lid.material.opacity - 0.4) < 1e-9)
  put(1)
  assert.equal(lid.visible, false)
  // Its top faces the visitor.
  const top = new T.Vector3(0, 1, 0).transformDirection(base.matrixWorld)
  assert.ok(top.dot(camera.getWorldDirection(new T.Vector3()).negate()) > 0.95)
  held.release()
  assert.ok(lid.visible && lid.material.opacity === 0.4)
})

test('the board comes out whole, its face to the visitor and as large as fits', () => {
  const { camera } = setup()
  const room = new T.Group()
  const board = new T.Group()
  board.userData.interactiveId = 'whiteboard'
  const face = new T.Mesh(new T.BoxGeometry(1.45, 1, 0.02), new T.MeshBasicMaterial())
  board.add(face)
  room.add(board)
  room.updateMatrixWorld(true)
  const held = takeOut(room, 'whiteboard')
  held.place(heldTransform(held.box, camera, size, freeArea(size, insets, 0), firstTurn('whiteboard'), 1, 1, held.faceOn))
  const at = corners(face, camera), span = k => Math.max(...at.map(p => p[k])) - Math.min(...at.map(p => p[k]))
  assert.ok(span(1) > 0.85 * (size.height - insets.top - insets.bottom) && span(1) < size.height - insets.top - insets.bottom, `${span(1)}`)
  assert.ok(span(0) > 1.4 * span(1) && span(0) < size.width)
  held.release()
})

test('the two speakers come out side by side, turn as one, and go back to where they stood', () => {
  const { camera } = setup()
  const room = new T.Group()
  const pair = [-0.7, 0.7].map(z => {
    const speaker = new T.Mesh(new T.BoxGeometry(0.2, 0.3, 0.18), new T.MeshBasicMaterial())
    speaker.userData.interactiveId = 'speakers'
    speaker.position.set(2, 1, z)
    room.add(speaker)
    return speaker
  })
  room.updateMatrixWorld(true)
  const home = pair.map(s => s.matrixWorld.clone())
  const held = takeOut(room, 'speakers')
  const put = (turn, at) => held.place(heldTransform(held.box, camera, size, freeArea(size, insets, 160), turn, at), at)
  put(firstTurn('speakers'), 0)
  pair.forEach((s, i) => s.matrixWorld.elements.forEach((v, k) => assert.ok(Math.abs(v - home[i].elements[k]) < 1e-9)))
  let turn = firstTurn('speakers')
  for (let i = 0; i < 40; i++) {
    put(turn, 1)
    const [a, b] = pair.map(s => new T.Vector3().setFromMatrixPosition(s.matrixWorld))
    const scale = new T.Vector3().setFromMatrixScale(pair[0].matrixWorld).x
    assert.ok(Math.abs(a.distanceTo(b) / scale - 0.25) < 1e-6, 'their width and 7 cm')
    for (const [x, y] of pair.flatMap(s => corners(s, camera))) {
      assert.ok(x >= 0 && x <= size.width && y >= insets.top && y <= size.height - 160, `${x}, ${y}`)
    }
    turn = dragged(turn, 37, i % 7 < 4 ? 45 : -50)
  }
  held.release()
  room.updateMatrixWorld(true)
  pair.forEach((s, i) => s.matrixWorld.elements.forEach((v, k) => assert.ok(Math.abs(v - home[i].elements[k]) < 1e-9)))
})

test("the Porsche's headlights and wheel arches sit on its bodywork, with no gap", () => {
  const car = buildPorscheGT3RS(1)
  const part = name => car.children.find(mesh => mesh.name === name)
  const body = part('body')
  body.material.side = T.DoubleSide
  const points = (mesh, keep) => {
    const at = mesh.geometry.attributes.position
    return Array.from({ length: at.count }, (_, i) => new T.Vector3().fromBufferAttribute(at, i)).filter(keep)
  }
  const ray = new T.Raycaster()
  const topAt = (x, z) => {
    ray.set(new T.Vector3(x, 1, z), new T.Vector3(0, -1, 0))
    return ray.intersectObject(body)[0]?.point.y ?? -Infinity
  }
  for (const side of [-1, 1]) {
    const lamp = points(part('headlight'), p => Math.sign(p.x) === side)
    const over = lamp.map(p => p.y - topAt(p.x, p.z))
    assert.ok(Math.min(...over) < -0.002, 'its edge goes into the bodywork')
    assert.ok(Math.max(...over) > 0.002 && Math.max(...over) < 0.008, `its glass stands out a little: ${Math.max(...over)}`)

    // Looking at the side of the car, just outside the tyre: bodywork or the lip all the way over the wheel, never through it.
    for (const [z, y, tyre] of [[0.184, 0.0495, 0.0495], [-0.17, 0.0515, 0.0515]]) {
      for (let a = 0.05; a < Math.PI; a += 0.1) {
        const r = tyre + 0.009
        ray.set(new T.Vector3(side, y + Math.sin(a) * r, z + Math.cos(a) * r), new T.Vector3(-side, 0, 0))
        const hit = ray.intersectObject(body)[0]
        assert.ok(hit && hit.point.x * side > 0.12, `a gap over the wheel at ${a.toFixed(2)} rad: ${hit?.point.x}`)
      }
    }
  }
})
