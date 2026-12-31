import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export { pegTools, PEG_STEEL, PEG_MATTE, PEG_REACH } from './src/room3d/scene/props/pegTools';
      export { wallRack } from './src/room3d/scene/props/wallRack';
      export { Box3, Color, Group } from 'three';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
})
const { pegTools, PEG_STEEL, PEG_MATTE, PEG_REACH, wallRack, Box3, Color, Group } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
)

// The rack's board: 0.926 × 0.576 m inside its frame, centred 1.68 m up, its face 23.5 mm off the wall.
const BOARD = { width: 0.926, height: 0.576, y: 1.68, face: 0.0235 }
const make = () => pegTools(BOARD.width, BOARD.height, BOARD.y, BOARD.face)

test('the pegboard’s tools are modelled, each on steel pegs, standing 12–22 mm off the board', () => {
  const { tools } = make()
  assert.deepEqual(tools.map(t => t.name), [
    'calipers', 'pliers', 'side-cutters', 'screwdrivers', 'wrench', 'tweezers', 'steel-rule', 'hex-keys', 'solder-coil', 'cable-loop',
  ])
  // The parts bins hang below them: their back walls reach 0.15 m under the board's middle.
  const binsTop = -0.15
  for (const { name, box } of tools) {
    assert.ok(box.min.z >= -1e-9, `${name} goes into the board`)
    assert.ok(box.max.z <= PEG_REACH + 1e-6 && box.max.z >= 0.012, `${name} stands ${box.max.z.toFixed(4)} m off the board`)
    assert.ok(Math.abs(box.min.x) <= BOARD.width / 2 && box.max.x <= BOARD.width / 2, `${name} off the board's sides`)
    assert.ok(box.max.y <= BOARD.height / 2 && box.min.y > binsTop + 0.01, `${name} off the board, or into the bins`)
  }
  // No two tools overlap.
  for (let i = 0; i < tools.length; i++) for (let j = i + 1; j < tools.length; j++) {
    const [a, b] = [tools[i].box, tools[j].box]
    const overlap = a.min.x < b.max.x && b.min.x < a.max.x && a.min.y < b.max.y && b.min.y < a.max.y
    assert.ok(!overlap, `${tools[i].name} overlaps ${tools[j].name}`)
  }
})

test('the tools: bright steel, matte charcoal, cream and olive handles; and a soft shadow for each', () => {
  const { object, shadows } = make()
  const meshes = object.children
  assert.deepEqual(meshes.map(m => m.name).sort(), ['peg-tools-matte', 'peg-tools-steel'])
  const steel = meshes.find(m => m.name === 'peg-tools-steel')
  assert.equal(steel.material.metalness, PEG_STEEL.metalness)
  assert.equal(steel.material.roughness, PEG_STEEL.roughness)
  const colors = mesh => {
    const set = new Set(), c = new Color(), attr = mesh.geometry.attributes.color
    for (let i = 0; i < attr.count; i++) set.add(c.setRGB(attr.getX(i), attr.getY(i), attr.getZ(i)).getHexString())
    return set
  }
  assert.deepEqual([...colors(steel)], ['cfd4dc'])
  const matte = meshes.find(m => m.name === 'peg-tools-matte')
  assert.equal(matte.material.roughness, PEG_MATTE.roughness)
  assert.deepEqual([...colors(matte)].sort(), ['2e3136', '7d8466', 'e6dcc6'])
  for (const m of meshes) assert.ok(m.castShadow && m.receiveShadow)
  // Rods, pegs, rails and rings: real round and hex stock, not flat cards.
  const z = new Box3().setFromObject(steel)
  assert.ok(z.max.z - z.min.z > 0.02)

  assert.ok(shadows.length > 60)
  for (const s of shadows) {
    assert.ok(s.dz > 0 && s.dz <= PEG_REACH)
    for (const [x, y] of s.points) assert.ok(x > 0 && x < BOARD.width * 1000 && y > 0 && y < BOARD.height * 1000, `shadow at ${x}, ${y}`)
  }
})

test('the board texture is only the grey board and its holes; the whole rack drafts as one box', async () => {
  const source = await readFile(new URL('../src/room3d/scene/props/wallRack.ts', import.meta.url), 'utf8')
  const paint = source.slice(source.indexOf('function pegboardTexture'), source.indexOf('function shadowLayer'))
  assert.match(paint, /#7a7e86/)
  assert.doesNotMatch(paint, /stroke|ellipse|fillRect\(x|hook|steel/i)
  assert.equal((paint.match(/fillRect/g) ?? []).length, 1)

  // A canvas that draws nothing, so the rack builds outside a browser.
  const context = new Proxy({}, { get: (_, key) => (key === 'canvas' ? { width: 463, height: 288 } : () => {}), set: () => true })
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) }
  try {
    const root = new Group()
    const { group: rack, drawScope } = wallRack(root, 0)
    // The scope's trace redraws in place: same canvas, a new upload.
    const screen = rack.getObjectByName('oscilloscope-screen').material
    assert.equal(screen.map, screen.emissiveMap, 'one canvas for colour and glow')
    const version = screen.map.version
    drawScope(1.2)
    assert.ok(screen.map.version > version, 'the redraw is uploaded')
    assert.equal(rack.userData.reconEdges, 'bbox')
    assert.equal(rack.parent, root)
    assert.ok(rack.getObjectByName('peg-tools'), 'the tools are in the rack')
    assert.ok(rack.getObjectByName('peg-tools-steel') && rack.getObjectByName('peg-tool-shadows'))
    assert.equal(rack.getObjectByName('peg-tool-shadows').material.userData.recon, 'skip')
    // Nothing inside drafts its own edges.
    rack.traverse(o => assert.ok(o === rack || !o.userData.reconEdges))
  } finally {
    delete globalThis.document
  }
})
