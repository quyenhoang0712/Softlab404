import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { makeRoom } from './src/room3d/scene/room';
      export * as mat from './src/room3d/scene/props/benchMat';
      export * as arch from './src/room3d/scene/architecture';
      export * as map from './src/room3d/scene/buddyMap';
      export { mountGlbProps, PROP_SPECS } from './src/room3d/scene/props/hybridProps';
      export { glbSource } from './src/room3d/scene/props/loadGlbProp';
      export { findInteractiveTarget } from './src/room3d/scene/hitbox';
      export { BENCH_ACCESSORIES } from './src/room3d/scene/props/labGear';
      export { knockRigs } from './src/room3d/scene/props/knockables';
      export * as layout from './src/room3d/scene/workstationLayout';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const { makeRoom, mat, arch, map, mountGlbProps, PROP_SPECS, glbSource, findInteractiveTarget, BENCH_ACCESSORIES, knockRigs, layout, T } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
)
const { labBenchMat: M, labBenchSize: B } = arch

/** A 2D canvas that draws nothing, answers every call and remembers every line width it was given. */
function withFakeCanvas(run, widths = []) {
  const ctx = new Proxy(function () {}, {
    get: (_, key) => (key === 'canvas' ? { width: 4, height: 4 } : key === 'measureText' ? () => ({ width: 10 }) : ctx),
    apply: () => ctx,
    set: (_, key, value) => {
      if (key === 'lineWidth') widths.push(value)
      return true
    },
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
const toBench = new T.Matrix4().compose(
  new T.Vector3(...arch.labBenchPosition), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), arch.labBenchYaw), new T.Vector3(1, 1, 1),
).invert()
/** An object's bounds in the bench's frame. */
const benchBox = object => {
  const box = new T.Box3(), v = new T.Vector3()
  object.updateWorldMatrix(true, true)
  object.traverse(o => {
    if (!o.isMesh || o.userData.hitbox || !o.geometry?.attributes?.position) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(toBench))
  })
  return box
}
/** The ruler band printed round the mat's edge. */
const RULERS = 0.03
const matEdges = { x0: M.x - M.length / 2, x1: M.x + M.length / 2, z0: M.z - M.depth / 2, z1: M.z + M.depth / 2 }
const inside = (box, inset = 0) =>
  box.min.x >= matEdges.x0 + inset && box.max.x <= matEdges.x1 - inset && box.min.z >= matEdges.z0 + inset && box.max.z <= matEdges.z1 - inset

test('the bench mat is a 3.5 mm rounded slab with an even 4–6 % band of walnut round its working edges', () => {
  const mesh = lab.labMat.mesh
  assert.equal(mesh.name, 'lab-bench-mat')
  const box = benchBox(mesh)
  // 3.5 mm proud of the walnut, centred where the layout says.
  assert.ok(Math.abs(box.min.y - B.height) < 1e-6 && Math.abs(box.max.y - (B.height + 0.0035)) < 1e-6)
  assert.ok(M.thickness >= 0.003 && M.thickness <= 0.004)
  assert.ok(Math.abs(box.min.x - matEdges.x0) < 1e-6 && Math.abs(box.max.z - matEdges.z1) < 1e-6)
  // Rounded corners: nothing at the sharp corner.
  const v = new T.Vector3()
  const pos = mesh.geometry.attributes.position
  let corner = Infinity
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(toBench)
    corner = Math.min(corner, Math.hypot(v.x - matEdges.x0, v.z - matEdges.z0))
  }
  assert.ok(corner > 0.004, `a sharp corner (${corner.toFixed(4)} m)`)
  // The walnut band: front and back, and at the arm's end, 4–6 % of the bench.
  const front = B.depth / 2 - matEdges.z1, back = matEdges.z0 + B.depth / 2, end = B.length / 2 - matEdges.x1
  for (const [band, of] of [[front, B.depth], [back, B.depth], [end, B.length]]) {
    assert.ok(band / of >= 0.04 && band / of <= 0.06, `${(100 * band / of).toFixed(1)} % of walnut`)
  }
  // A matte print on the face, a darker cut edge, and it never takes the pointer.
  const [face, side] = mesh.material
  assert.equal(face.roughness, 0.9)
  assert.equal(face.metalness, 0)
  assert.ok(face.map)
  const lum = c => new T.Color(c).getHSL({}).l
  assert.ok(lum(side.color) < lum(mat.MAT_COLORS.base) && lum(mat.MAT_COLORS.edge) < lum(mat.MAT_COLORS.base))
  assert.equal(mat.MAT_COLORS.base, '#1e4e6e')
  assert.equal(mat.MAT_COLORS.edge, '#163b54')
  const hits = []
  mesh.raycast(new T.Raycaster(new T.Vector3(0, 5, 0), new T.Vector3(0, -1, 0)), hits)
  assert.equal(hits.length, 0)
})

test('the mat’s print has square centimetres, filtered against shimmer, and no hairlines', () => {
  const { width, height } = mat.matCanvasSize()
  // The canvas has the mat's own proportions: the same pixels per centimetre both ways.
  const perCmX = width / (M.length * 100), perCmZ = height / (M.depth * 100)
  assert.ok(Math.abs(perCmX - perCmZ) / perCmX < 0.002, `${perCmX} vs ${perCmZ} px/cm`)
  assert.equal(perCmX, mat.MAT_PX_PER_CM)
  assert.ok(width >= 2048 && width <= 2100)
  const t = lab.labMat.texture
  assert.equal(t.colorSpace, T.SRGBColorSpace)
  assert.equal(t.generateMipmaps, true)
  assert.equal(t.minFilter, T.LinearMipmapLinearFilter)
  assert.equal(t.magFilter, T.LinearFilter)
  // Anisotropy: as far as the renderer goes, up to 8; a mock renderer, or none, is safe.
  lab.labMat.setAnisotropy({ capabilities: { getMaxAnisotropy: () => 16 } })
  assert.equal(t.anisotropy, 8)
  lab.labMat.setAnisotropy({ capabilities: { getMaxAnisotropy: () => 4 } })
  assert.equal(t.anisotropy, 4)
  lab.labMat.setAnisotropy({})
  assert.equal(t.anisotropy, 1)
  lab.labMat.setAnisotropy(null)
  assert.equal(t.anisotropy, 1)
  // Every stroke at least 1.5 px at 11 px/cm: nothing a pixel wide to shimmer when it shrinks.
  const widths = []
  withFakeCanvas(() => mat.paintBenchMat(globalThis.document.createElement('canvas').getContext('2d'), width, height), widths)
  assert.ok(widths.length > 10)
  assert.ok(Math.min(...widths) >= 1.5, `a ${Math.min(...widths)} px line`)
  // The print maps edge to edge: u along the length, v from the near edge (0) to the far one (1).
  const uv = lab.labMat.mesh.geometry.attributes.uv
  let minU = 1, maxU = 0, minV = 1, maxV = 0
  for (let i = 0; i < uv.count; i++) {
    minU = Math.min(minU, uv.getX(i)); maxU = Math.max(maxU, uv.getX(i))
    minV = Math.min(minV, uv.getY(i)); maxV = Math.max(maxV, uv.getY(i))
  }
  assert.ok(minU > -1e-6 && maxU < 1 + 1e-6 && minV > -1e-6 && maxV < 1 + 1e-6 && maxU - minU > 0.999 && maxV - minV > 0.999)
  // The protractor lies on the mat, clear of the board and of the arm's base.
  const { x, z, radius } = mat.MAT_PROTRACTOR
  assert.ok(x - radius > 0.08 && x + radius < 0.575 && z - radius > -0.16 && z < matEdges.z1 - 0.03)
})

test('the boards, the notebook, the meter, the soldering station, the lamp’s foot and the arm’s whole base stand on the mat, on its top', async () => {
  const slots = Object.fromEntries(lab.propSlots.map(s => [s.id, s]))
  const bench = slots.multimeter.fallback[0].parent
  const top = B.height + M.thickness
  const byId = id => bench.children.filter(o => o.userData.interactiveId === id)
  // The built-in pieces: inside the mat by a centimetre at least, standing on its top.
  for (const piece of [...byId('pcb-bench'), ...byId('bench-notebook'), ...byId('multimeter'), ...byId('robot-arm')]) {
    const box = benchBox(piece)
    assert.ok(inside(box, 0.01), `${piece.userData.interactiveId} hangs over the mat's edge`)
    assert.ok(Math.abs(piece.position.y - top) < 1e-9, `${piece.userData.interactiveId} at ${piece.position.y}`)
  }
  // The soldering station, its stand and its cord, in the mat's near left corner inside the rulers,
  // clear of the breadboard and the green board.
  const [iron] = byId('soldering-station')
  const ironBox = benchBox(iron)
  assert.ok(inside(ironBox, RULERS + 0.01), `the iron over the rulers: x ${ironBox.min.x.toFixed(3)}..${ironBox.max.x.toFixed(3)} z ${ironBox.min.z.toFixed(3)}..${ironBox.max.z.toFixed(3)}`)
  assert.ok(Math.abs(iron.position.y - top) < 1e-9)
  assert.ok(iron.position.x < M.x && iron.position.z > M.z, 'not in the near left corner')
  for (const id of ['pcb-bench']) for (const piece of byId(id)) assert.ok(!benchBox(piece).intersectsBox(ironBox.clone().expandByScalar(0.04)), 'the iron crowds the boards')
  // The bought models stand where their slots say: on the mat's top.
  for (const id of ['multimeter', 'robotArm', 'benchLamp', 'solderingStation']) assert.ok(Math.abs(slots[id].at[1] - top) < 1e-9, id)

  // The real models' feet (what touches the bench, under 3 cm): all inside the mat but the iron's.
  const hadSelf = 'self' in globalThis
  if (!hadSelf) globalThis.self = globalThis
  const warn = console.warn
  console.warn = () => {}
  try {
    const fresh = makeLab()
    const ids = ['robotArm', 'benchLamp', 'multimeter', 'solderingStation']
    const real = fresh.propSlots.filter(s => ids.includes(s.id))
    const source = glbSource(async url => new Response(await readFile(new URL(`../public${url}`, import.meta.url))))
    await withFakeCanvas(() => new Promise(resolve => {
      mountGlbProps(real, { skipHeavy: false, delay: 0, source, onChange: () => {}, onProgress: p => { if (p.settled === p.total) resolve() } })
    }))
    fresh.room.updateMatrixWorld(true)
    for (const slot of real) {
      const model = slot.parent.children.find(o => o.name === PROP_SPECS[slot.id].url)
      assert.ok(model, `${slot.id} did not load`)
      const foot = new T.Box3(), v = new T.Vector3()
      let lowest = Infinity
      model.traverse(o => {
        // What is drawn: not the hit box, nor the soldering smoke while it is off (hidden at the rig).
        if (!o.isMesh || o.userData.hitbox || !o.visible) return
        const pos = o.geometry.attributes.position
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(toBench)
          if (v.y < B.height + 0.03) foot.expandByPoint(v)
          lowest = Math.min(lowest, v.y)
        }
      })
      // The station keeps clear of the rulers round the edge; the rest, 2 cm inside the mat.
      assert.ok(inside(foot, slot.id === 'solderingStation' ? RULERS + 0.01 : 0.02), `${slot.id}'s foot over the mat's edge: x ${foot.min.x.toFixed(3)}..${foot.max.x.toFixed(3)} z ${foot.min.z.toFixed(3)}..${foot.max.z.toFixed(3)}`)
      // On the mat: not sunk into it, not floating over it.
      assert.ok(Math.abs(lowest - top) < 0.0015, `${slot.id} stands at ${lowest.toFixed(4)}, the mat's top at ${top}`)
    }
  } finally {
    console.warn = warn
    if (!hadSelf) delete globalThis.self
  }
})

test('PIP steps up onto the mat and stands on its top; the stations on the bench still take their clicks', () => {
  const top = B.height + M.thickness
  const [mx, mz] = arch.benchToWorld(M.x, M.z)
  assert.equal(map.surfaceBelow(mx, mz, B.height), top)
  const [wx, wz] = arch.benchToWorld(-1.1, 0.3)
  assert.equal(map.surfaceBelow(wx, wz, B.height), B.height)
  // The bench's stops on the mat stand on its top, the rest on the walnut.
  for (const stop of map.buddyStops.filter(s => s.zone === 'bench')) {
    const local = new T.Vector3(stop.at[0], 0, stop.at[2]).applyMatrix4(toBench)
    assert.equal(stop.at[1], arch.onLabBenchMat(local.x, local.z) ? top : B.height, stop.name)
  }
  // Each station is found from its own pieces, as before.
  const slots = Object.fromEntries(lab.propSlots.map(s => [s.id, s]))
  const bench = slots.multimeter.fallback[0].parent
  for (const id of ['pcb-bench', 'robot-arm', 'soldering-station', 'multimeter', 'bench-notebook']) {
    const piece = bench.children.find(o => o.userData.interactiveId === id)
    let mesh
    piece.traverse(o => { if (!mesh && o.isMesh) mesh = o })
    assert.equal(findInteractiveTarget(mesh).id, id)
  }
})

test('the mat lets go of its geometry, materials and print when the room unmounts', () => {
  const fresh = withFakeCanvas(() => makeRoom({ accentLights: false }))
  const { mesh, texture } = fresh.labMat
  const disposed = []
  mesh.geometry.addEventListener('dispose', () => disposed.push('geometry'))
  texture.addEventListener('dispose', () => disposed.push('texture'))
  for (const m of mesh.material) m.addEventListener('dispose', () => disposed.push('material'))
  fresh.labMat.dispose()
  assert.deepEqual(disposed.sort(), ['geometry', 'material', 'material', 'texture'])
  assert.equal(mesh.parent, null)
})

test('the bench’s small accessories: two on the mat, two on the walnut at the left end, each standing on what is under it, clear of the stations and of PIP', () => {
  const top = B.height + M.thickness
  const group = lab.room.getObjectByName('bench-accessories')
  assert.ok(group, 'no accessories')
  // Light: clay and metal merged, the power supply's readout, the tape and its paper core: five draw
  // calls, no clicks. (The strip a knocked roll unspools is hidden until then.)
  const meshes = []
  group.traverse(o => { if (o.isMesh && o.visible) meshes.push(o) })
  assert.ok(meshes.length <= 5, `${meshes.length} draw calls`)
  // The parts tray is a model of its own: it slides aside for the visitor's robot.
  lab.room.getObjectByName('bench-parts-tray').traverse(o => { if (o.isMesh) meshes.push(o) })
  assert.ok(meshes.length <= 7, `${meshes.length} draw calls with the tray`)
  assert.equal(group.getObjectByName('bench-kapton-core')?.parent, group.getObjectByName('bench-kapton-tape'), 'the core does not ride in the roll')
  assert.equal(group.getObjectByName('bench-kapton-strip')?.visible, false)
  let triangles = 0
  for (const mesh of meshes) {
    assert.ok(!Array.isArray(mesh.material))
    triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3
    const hits = []
    mesh.raycast(new T.Raycaster(new T.Vector3(0, 5, 0), new T.Vector3(0, -1, 0)), hits)
    assert.equal(hits.length, 0)
  }
  assert.ok(triangles < 25000, `${triangles} triangles`)
  // The readout glows; the tape is amber and see-through.
  const readout = group.getObjectByName('bench-psu-readout'), tape = group.getObjectByName('bench-kapton-tape')
  assert.ok(readout.material.emissiveMap && readout.material.emissiveIntensity > 0.5)
  assert.ok(tape.material.transparent && tape.material.opacity < 1 && tape.material.color.r > tape.material.color.b)

  // Each one, by its vertices in the bench's frame.
  const v = new T.Vector3()
  const each = Object.entries(BENCH_ACCESSORIES).map(([name, a]) => ({ name, ...a, box: new T.Box3() }))
  group.updateWorldMatrix(true, true)
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(toBench)
      const owner = each.find(a => Math.hypot(v.x - a.at[0], v.z - a.at[1]) <= a.radius + 0.01)
      assert.ok(owner, `a vertex of no accessory at ${v.x.toFixed(3)}, ${v.z.toFixed(3)}`)
      owner.box.expandByPoint(v)
    }
  }
  const hitboxes = []
  lab.room.traverse(o => {
    if (!o.isMesh || !o.userData.hitbox) return
    let p = o
    while (p && !p.userData.interactiveId) p = p.parent
    if (!['soldering-station', 'pcb-bench', 'bench-lamp', 'multimeter', 'bench-notebook', 'robot-arm'].includes(p?.userData.interactiveId)) return
    o.geometry.computeBoundingBox()
    hitboxes.push([p.userData.interactiveId, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(toBench)])
  })
  assert.ok(hitboxes.length >= 6)
  const benchStops = map.buddyStops.filter(s => s.zone === 'bench')
  const paths = map.buddyPaths
    .filter(p => p.kind === 'walk' && map.buddyStops[p.a].zone === 'bench' && map.buddyStops[p.b].zone === 'bench')
    .map(p => [map.buddyStops[p.a], map.buddyStops[p.b]].map(s => new T.Vector3(s.at[0], 0, s.at[2]).applyMatrix4(toBench)))
  assert.ok(paths.length >= 4)
  for (const { name, at, radius, scale, box } of each) {
    const onMat = arch.onLabBenchMat(at[0], at[1])
    // Standing on what is under it (the mat's top, or the walnut), not sunk, not floating.
    assert.ok(Math.abs(box.min.y - (onMat ? top : B.height)) < 5e-4, `${name} stands at ${box.min.y.toFixed(4)}`)
    if (onMat) {
      // On the mat: inside its rulers, and drawn 1.5–1.8 times their first size.
      assert.ok(inside(box, RULERS + 0.01), `${name} over the rulers`)
      assert.ok(scale >= 1.5 && scale <= 1.8, `${name} at ${scale}×`)
    } else {
      // On the walnut: wholly off the mat, close by its left edge, on the bench top, the outer
      // corner left clear.
      assert.ok(box.max.x < matEdges.x0 - 0.01 && box.max.x > matEdges.x0 - 0.08, `${name} not by the mat's left edge: ${box.max.x.toFixed(3)}`)
      assert.ok(box.min.x > -1.0 && Math.abs(box.min.z) < B.depth / 2 - 0.05 && Math.abs(box.max.z) < B.depth / 2 - 0.05, `${name} crowds the bench's end`)
    }
    assert.ok(box.max.y - box.min.y < 0.12, `${name} is ${box.max.y - box.min.y} m tall`)
    // Clear of every station's hit box.
    for (const [id, hb] of hitboxes) assert.ok(!hb.intersectsBox(box), `${name} under ${id}'s hit box`)
    // Clear of PIP on the bench: its radius and the accessory's from every walk and every stop.
    const c = new T.Vector3(at[0], 0, at[1])
    for (const [a, b] of paths) {
      const gap = new T.Line3(a, b).closestPointToPoint(c, true, new T.Vector3()).distanceTo(c)
      assert.ok(gap >= map.PIP_RADIUS + radius, `${name} ${gap.toFixed(3)} m from PIP's walk`)
    }
    for (const stop of benchStops) {
      const local = new T.Vector3(stop.at[0], 0, stop.at[2]).applyMatrix4(toBench)
      assert.ok(local.distanceTo(c) >= map.PIP_RADIUS + radius, `${name} crowds PIP at ${stop.name}`)
    }
    // And PIP's map knows it is there.
    assert.ok(map.topObstacles.some(f => f.circle && Math.hypot(...[f.circle.x, f.circle.z].map((w, i) => w - arch.benchToWorld(...at)[i])) < 1e-6 && f.circle.r >= radius), `${name} is not on PIP's map`)
  }
  // Where each belongs: the solder reel against the soldering station, the tray between the lamp and
  // the arm's base, the power supply and the tape on the walnut.
  const named = Object.fromEntries(each.map(a => [a.name, a]))
  const ironBox = benchBox(lab.propSlots.find(sl => sl.id === 'solderingStation').fallback[0])
  // The reel within a few centimetres of the station, on its far side, the two not touching.
  const reel = named.solderSpool.box
  assert.ok(!reel.intersectsBox(ironBox) && ironBox.min.z - reel.max.z < 0.12 && reel.min.x < ironBox.max.x && reel.max.x > ironBox.min.x, 'the reel is not by the station')
  assert.ok(named.partsTray.box.min.x > 0.06 && named.partsTray.box.max.x < 0.575, 'the tray is not between the lamp and the arm')
  assert.equal(each.length, 4)
  for (const n of ['powerSupply', 'kaptonTape']) assert.ok(!arch.onLabBenchMat(...named[n].at))
})

test('the bench lamp leans out over the green board: its head and its light both point at it, its foot flat on the mat', async () => {
  const hadSelf = 'self' in globalThis
  if (!hadSelf) globalThis.self = globalThis
  const warn = console.warn
  console.warn = () => {}
  try {
    const fresh = makeLab()
    const slot = fresh.propSlots.find(s => s.id === 'benchLamp')
    const board = fresh.propSlots.find(s => s.id === 'multimeter').fallback[0].parent.children
      .filter(o => o.userData.interactiveId === 'pcb-bench')
      .find(o => benchBox(o).getSize(new T.Vector3()).x > 0.15 && benchBox(o).getSize(new T.Vector3()).x < 0.2)
    assert.ok(board, 'no green board')
    const boardAt = board.getWorldPosition(new T.Vector3())
    const light = fresh.benchLamp.light
    // The light aims at the board before the model is in, and after.
    assert.ok(light.target.position.distanceTo(boardAt) < 1e-9, 'the light is not aimed at the board')
    assert.ok(light.angle < 0.75, `the cone is ${light.angle.toFixed(2)} rad wide`)
    const source = glbSource(async url => new Response(await readFile(new URL(`../public${url}`, import.meta.url))))
    await withFakeCanvas(() => new Promise(resolve => {
      mountGlbProps([slot], { skipHeavy: false, delay: 0, source, onChange: () => {}, onProgress: p => { if (p.settled === p.total) resolve() } })
    }))
    fresh.room.updateMatrixWorld(true)
    const model = slot.parent.children.find(o => o.name === PROP_SPECS.benchLamp.url)
    assert.ok(model, 'the lamp did not load')
    // It stands where its slot says: nothing had to slide it inside the bench top.
    assert.ok(Math.hypot(model.position.x - slot.at[0], model.position.z - slot.at[2]) < 1e-6, 'the lamp was slid into the bench top')
    // Its head (the bulb) leans from its foot toward the board, within 5°.
    let bulb, lowest = Infinity
    const v = new T.Vector3()
    model.traverse(o => {
      if (!o.isMesh || o.userData.hitbox) return
      if (/ceramic/i.test(o.material.name)) bulb = new T.Box3().setFromObject(o).getCenter(new T.Vector3())
      const pos = o.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) lowest = Math.min(lowest, v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).y)
    })
    assert.ok(bulb, 'no bulb')
    const head = new T.Vector2(bulb.x - slot.at[0], bulb.z - slot.at[2])
    const toBoard = new T.Vector2(boardAt.x - slot.at[0], boardAt.z - slot.at[2])
    const off = Math.abs(Math.atan2(head.x * toBoard.y - head.y * toBoard.x, head.dot(toBoard)))
    assert.ok(off < (5 * Math.PI) / 180, `the head is ${((off * 180) / Math.PI).toFixed(1)}° off the board`)
    assert.ok(head.length() > 0.08 && head.length() < toBoard.length(), 'the head does not lean out toward the board')
    // Its foot flat on the mat.
    assert.ok(Math.abs(lowest - (B.height + M.thickness)) < 0.0015, `the lamp stands at ${lowest.toFixed(4)}`)
    // The light moved into the shade, under the bulb, and still shines on the board, straight down at it.
    assert.ok(light.position.distanceTo(bulb) < 0.03, 'the light is not in the shade')
    assert.ok(light.position.y > boardAt.y + 0.15)
    // Still clickable, as the bench lamp, through its own hit box.
    assert.equal(model.userData.interactiveId, 'bench-lamp')
    let hit
    model.traverse(o => { if (!hit && o.isMesh && o.userData.hitbox) hit = o })
    assert.ok(hit, 'no hit box')
    assert.equal(findInteractiveTarget(hit).id, 'bench-lamp')
  } finally {
    console.warn = warn
    if (!hadSelf) delete globalThis.self
  }
})

test('the coffee mug stands on the desk pad with its coaster showing, not sunk into the pad', () => {
  const cup = lab.mug.cup
  cup.updateWorldMatrix(true, true)
  // The pad: 18 mm drawn, scaled with the desk pieces, on the desk top.
  const padTop = arch.CV_DESK.height + 0.018 * cup.scale.x
  let lowest = Infinity
  const v = new T.Vector3()
  cup.traverse(o => {
    if (!o.isMesh || o.parent?.name === 'coffee-spill' || o.parent?.parent?.name === 'coffee-spill' || !o.visible) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) lowest = Math.min(lowest, v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).y)
  })
  assert.ok(Math.abs(lowest - padTop) < 5e-4, `the coaster's foot at ${lowest.toFixed(4)}, the pad's top at ${padTop.toFixed(4)}`)
})

test('knocked over, the mug spills its coffee on the desk pad: the puddle and every drop inside the pad, on its top', () => {
  const { cup, mug } = lab.mug
  const rigs = knockRigs({ mug: lab.mug, tape: null })
  try {
    rigs('mug', { tip: 1, slide: 0, spill: 1, splash: -1 })
    // Its splatter lies where the drops land, the puddle at its widest.
    for (let i = 0; i < 8; i++) rigs('mug', { tip: 1, slide: 0, spill: 1, splash: 0.999 })
    rigs('mug', { tip: 1, slide: 0, spill: 1, splash: -1 })
    const desk = cup.parent
    desk.updateWorldMatrix(true, true)
    // The pad, in the frame the desk pieces are laid out in (as workstation.ts draws it).
    const K = layout.deskPieceScale
    const [kx, , kz] = layout.keyboardPosition
    const pad = { x0: kx + (0.16 - 0.91) * K, x1: kx + (0.16 + 0.91) * K, z0: kz - 0.28 * K, z1: kz + 0.28 * K }
    assert.ok(Math.abs(cup.position.x - layout.coffeePosition[0]) < 1e-9, 'the mug is not laid out in the pad’s frame')
    const toDesk = desk.matrixWorld.clone().invert(), v = new T.Vector3()
    const spill = cup.getObjectByName('coffee-spill')
    let seen = 0
    spill.traverse(o => {
      if (!o.isMesh || !o.visible || !o.parent.visible) return
      const pos = o.geometry.attributes.position
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).applyMatrix4(toDesk)
        assert.ok(v.x > pad.x0 + 0.005 && v.x < pad.x1 && v.z > pad.z0 + 0.005 && v.z < pad.z1, `${o.name} off the pad at x ${v.x.toFixed(3)} z ${v.z.toFixed(3)}`)
        assert.ok(v.y > layout.deskHeight + 0.018 * K - 1e-4, `${o.name} under the pad's top`)
      }
      seen++
    })
    assert.ok(seen >= 3, 'no puddle or splatter to check')
    // The fallen mug lies on the pad too.
    mug.updateWorldMatrix(true, true)
    assert.ok(new T.Box3().setFromObject(mug).applyMatrix4(toDesk).min.x > pad.x0, 'the mug lies off the end of the pad')
  } finally {
    rigs('mug', { tip: 0, slide: 0, spill: 0, splash: -1 })
  }
})

test('PIP’s antics in the room: the seat goes where the chair is moved; PIP’s effects sit beside PIP, hidden', () => {
  const home = lab.chairSeat()
  assert.ok(Math.abs(home.at[1] - map.CHAIR_SEAT.height - layout.chairWorldPosition[1]) < 1e-9)
  try {
    lab.rig.chair({ x: -2.58, z: -0.8, yaw: Math.PI / 2 })
    const moved = lab.chairSeat()
    assert.deepEqual(moved, map.chairSeatAt(-2.58, -0.8, Math.PI / 2))
  } finally {
    lab.rig.chair({ x: layout.chairWorldPosition[0], z: layout.chairWorldPosition[2], yaw: home.yaw })
  }
  assert.deepEqual(lab.chairSeat(), home)
  const fx = lab.room.getObjectByName('pip-fx')
  assert.ok(fx && fx.parent === lab.buddy.object.parent, 'PIP’s effects are not beside PIP')
  fx.traverse(o => { if (o !== fx) assert.equal(o.visible, false, `${o.name} showing`) })
  assert.equal(fx.userData.recon, 'skip')
})
