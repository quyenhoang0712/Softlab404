import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { build } from 'esbuild'

const storage = new Map()
const listeners = new Map()
globalThis.window = {
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
  },
  addEventListener: (type, listener) => listeners.set(type, listener),
  removeEventListener: type => listeners.delete(type),
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/shared/robot/robotData';
      export * from './src/shared/robot/robotParts';
      export * as store from './src/shared/robot/robotStore';
      export * as workshop from './src/room3d/lab/robot/workshop';
      export * from './src/room3d/scene/props/robotModels';
      export * from './src/room3d/scene/props/robotWorkshop';
      export { ZOOM_TO, INTERACTIVE_REGISTRY } from './src/room3d/lab/interactions';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  write: false,
  format: 'esm',
})
const source = outputFiles[0].text
const load = mark => import('data:text/javascript;base64,' + Buffer.from(`${source}\n// ${mark}`).toString('base64'))
const m = await load('main')
const { store, workshop, T } = m
const CHOSEN = { head: 'screen', body: 'toolbox', wheels: 'rover', arms: 'tripod' }
const choose = () => Object.entries(CHOSEN).forEach(([slot, id]) => store.chooseRobotPart(slot, id))

beforeEach(() => store.takeRobotApart())
afterEach(() => workshop.dropAssembly())

test('four drawers, three parts in each, each named in both languages', () => {
  assert.deepEqual([...m.ROBOT_SLOTS], ['head', 'body', 'wheels', 'arms'])
  for (const slot of m.ROBOT_SLOTS) {
    const parts = m.ROBOT_PARTS[slot]
    assert.equal(parts.length, 3)
    for (const key of [part => part.id, part => part.name.vi, part => part.name.en]) assert.equal(new Set(parts.map(key)).size, 3, slot)
    for (const { name } of parts) assert.ok(name.vi && name.en && name.vi !== name.en)
    assert.ok(m.ZOOM_TO.has(workshop.ROBOT_DRAWERS[slot]) && m.INTERACTIVE_REGISTRY[workshop.ROBOT_DRAWERS[slot]])
  }
})

test('choosing, changing one’s mind and putting back are saved as they happen', () => {
  let told = 0
  const unwatch = store.watchRobotData(() => { told += 1 })
  store.chooseRobotPart('head', 'dome')
  store.chooseRobotPart('head', 'screen')
  assert.equal(JSON.parse(storage.get(m.ROBOT_KEY)).chosen.head, 'screen')
  store.chooseRobotPart('head', 'screen')
  assert.deepEqual(store.getRobotData().chosen, {})
  store.chooseRobotPart('head', 'nothing of the kind')
  assert.equal(told, 3)
  unwatch()
})

test('the robot is one record: parts with colours, name, what it learned, its nature, its faults; and a reload keeps it', async () => {
  assert.equal(store.finishRobot(1), null, 'built out of nothing')
  choose()
  assert.equal(store.finishRobot(1234).name, '')
  assert.equal(store.nameRobot('   '), false)
  assert.ok(store.nameRobot('  Bu   Lông  '))
  store.updateRobot({ learned: [{ id: 'wave', level: 0.5, at: 5 }], faults: [{ id: 'loose-bolt', part: 'arms', at: 6 }] })
  const { robot, chosen, version } = store.getRobotData()
  assert.equal(version, m.ROBOT_DATA_VERSION)
  assert.deepEqual(chosen, {})
  assert.equal(robot.name, 'Bu Lông')
  assert.deepEqual(robot.parts.body, { id: 'toolbox', colour: m.BARE_METAL })
  assert.deepEqual(Object.keys(robot).sort(), ['brain', 'builtAt', 'faults', 'finish', 'learned', 'name', 'painted', 'parts', 'personality'])
  assert.deepEqual(Object.keys(robot.personality), [...m.ROBOT_TRAITS])
  // A fresh page reads the same.
  const again = await load('reload')
  assert.deepEqual(again.store.getRobotData(), store.getRobotData())
  // While it stands nothing is taken from the drawers; apart, it is all gone.
  store.chooseRobotPart('head', 'dome')
  assert.deepEqual(store.getRobotData().chosen, {})
  store.takeRobotApart()
  assert.deepEqual(JSON.parse(storage.get(m.ROBOT_KEY)), m.emptyRobotData())
})

test('a record that is broken, half there or from a later softlab is read for what it is, and a later one is not written over', async () => {
  for (const bad of [null, 1, 'x', [], {}, { version: 1, robot: { parts: {} } }, { version: 1, chosen: { head: 'hat' } }, { version: 99, robot: {} }]) {
    assert.deepEqual(m.readRobotData(bad), m.emptyRobotData())
  }
  const parts = Object.fromEntries(Object.entries(CHOSEN).map(([slot, id]) => [slot, { id, colour: 'url(evil)' }]))
  const { robot } = m.readRobotData({ version: 1, robot: { parts, name: 'x'.repeat(99), personality: { energy: 7 }, learned: [{ id: 1 }, { id: 'hop', level: -3 }], faults: [{ id: 'a', part: 'tail' }] } })
  assert.equal(robot.name.length, m.ROBOT_NAME_MAX)
  assert.equal(robot.parts.head.colour, m.BARE_METAL)
  assert.equal(robot.personality.energy, 1)
  assert.deepEqual(robot.learned, [{ id: 'hop', level: 0, at: 0 }])
  assert.deepEqual(robot.faults, [])

  // The first robots were saved in factory enamels: those are bare metal now. A colour saved since is a choice, and stays.
  const red = Object.fromEntries(Object.entries(CHOSEN).map(([slot, id]) => [slot, { id, colour: '#d8563f' }]))
  for (const [version, colour] of [[1, m.BARE_METAL], [m.ROBOT_DATA_VERSION, '#d8563f']]) {
    const read = m.readRobotData({ version, robot: { parts: red, name: 'Bolt' } })
    assert.deepEqual([read.version, read.robot.name, read.robot.parts.head.colour], [m.ROBOT_DATA_VERSION, 'Bolt', colour])
  }

  // What they were built of is drawn anew: five parts became others. Those robots stood there awake, and do so still.
  const old = { head: 'bell', body: 'pear', wheels: 'quad', arms: 'magnet' }
  for (const version of [1, 2]) {
    const read = m.readRobotData({ version, robot: { parts: Object.fromEntries(Object.entries(old).map(([slot, id]) => [slot, { id }])) } })
    assert.deepEqual(Object.fromEntries(m.ROBOT_SLOTS.map(slot => [slot, read.robot.parts[slot].id])), CHOSEN)
    assert.equal(read.robot.brain, true)
    assert.deepEqual(m.readRobotData({ version, chosen: { ...old, body: 'barrel' } }).chosen, { ...CHOSEN, body: 'suitcase' })
  }
  assert.equal(m.readRobotData({ version: 3, robot: { parts: red } }).robot.brain, false)
  assert.equal(m.readRobotData({ version: 3, robot: { parts: red, brain: 'yes' } }).robot.brain, false)
  assert.equal(m.readRobotData({ version: 3, robot: { parts: red, brain: true } }).robot.brain, true)
  assert.deepEqual(m.readRobotData({ version: 3, chosen: { head: 'bell', body: 'toString' } }).chosen, {})

  const later = JSON.stringify({ version: m.ROBOT_DATA_VERSION + 1, robot: { from: 'the future' } })
  storage.set(m.ROBOT_KEY, later)
  store.chooseRobotPart('head', 'screen')
  assert.equal(storage.get(m.ROBOT_KEY), later)
  storage.delete(m.ROBOT_KEY)
})

test('changed in another tab, this one follows', () => {
  let told = 0
  const unwatch = store.watchRobotData(() => { told += 1 })
  storage.set(m.ROBOT_KEY, JSON.stringify({ version: 1, chosen: { wheels: 'duo' }, robot: null }))
  listeners.get('storage')({ key: m.ROBOT_KEY })
  assert.equal(told, 1)
  assert.deepEqual(store.getRobotData().chosen, { wheels: 'duo' })
  unwatch()
  assert.equal(listeners.has('storage'), false)
})

test('the work starts only with all four, and a robot comes of it at its end', () => {
  assert.equal(workshop.nextRobotStop(), 'robot-head-drawer')
  store.chooseRobotPart('head', 'screen')
  assert.equal(workshop.nextRobotStop(), 'robot-body-drawer')
  assert.equal(workshop.startAssembly(), false)
  store.takeRobotApart()
  choose()
  assert.equal(workshop.nextRobotStop(), 'my-robot')
  assert.ok(workshop.startAssembly())
  assert.equal(workshop.startAssembly(), false, 'started twice')
  workshop.dropAssembly()
  assert.equal(store.getRobotData().robot, null)
  assert.deepEqual(store.getRobotData().chosen, CHOSEN, 'called off, the parts are lost')
  workshop.startAssembly()
  workshop.endAssembly()
  assert.deepEqual(Object.fromEntries(m.ROBOT_SLOTS.map(slot => [slot, store.getRobotData().robot.parts[slot].id])), CHOSEN)
  assert.equal(store.getRobotData().robot.brain, false, 'it came with a brain')
})

test('the brain goes in last: only into a robot that stands without one, and only once it is painted and all five circuits are passed', () => {
  const five = ['power', 'eyes', 'wheels', 'arms', 'sense']
  assert.equal(workshop.startBrain(five), false, 'into nothing')
  choose()
  workshop.startAssembly()
  assert.equal(workshop.startBrain(five), false, 'while the arm is at the shell')
  workshop.endAssembly()
  assert.equal(workshop.brainWaitsFor(store.getRobotData().robot, five), 'paint')
  assert.equal(workshop.startBrain(five), false, 'into bare metal')
  store.updateRobot({ painted: true })
  const { robot } = store.getRobotData()
  for (const left of five) {
    const passed = five.filter(id => id !== left)
    assert.equal(workshop.brainWaitsFor(robot, passed), 'circuits')
    assert.equal(workshop.startBrain(passed), false, `without ${left}`)
  }
  assert.equal(workshop.startBrain(), false, 'nothing was passed on the bench')
  assert.equal(workshop.brainWaitsFor(robot, five), null)
  assert.ok(workshop.startBrain(five))
  assert.deepEqual([workshop.getWorkshop().job, workshop.getWorkshop().part], ['brain', 'brain'])
  workshop.dropAssembly()
  assert.equal(store.getRobotData().robot.brain, false, 'called off, and yet it is in')
  workshop.startBrain(five)
  workshop.endAssembly()
  assert.equal(store.getRobotData().robot.brain, true)
  assert.equal(workshop.startBrain(five), false, 'a second one')
})

/** Every corner of it that is drawn, where it is. */
const cornersOf = object => {
  const points = []
  object.updateMatrixWorld(true)
  object.traverse(o => {
    const at = o.isMesh && o.geometry.attributes.position
    for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) for (let i = 0; i < (at?.count ?? 0); i++) {
      const point = new T.Vector3().fromBufferAttribute(at, i)
      if (o.isInstancedMesh) { const own = new T.Matrix4(); o.getMatrixAt(n, own); point.applyMatrix4(own) }
      points.push(point.applyMatrix4(o.matrixWorld))
    }
  })
  return points
}

test('any head, body, wheels and arms make a robot: no gaps between them, its feet on the ground, no wider than its place', () => {
  let triangles = 0
  /** How high it is right over the middle, where the next part is set down. */
  const middleTop = (points, x, z) => Math.max(...points.filter(p => Math.abs(p.x) < x && Math.abs(p.z) < z).map(p => p.y))
  for (const slot of m.ROBOT_SLOTS) for (const { id } of m.ROBOT_PARTS[slot]) {
    const model = m.robotPartModel(slot, id)
    model.spread?.(1)
    const points = cornersOf(model.object)
    const wide = Math.max(...points.map(p => Math.abs(p.x))), low = Math.min(...points.map(p => p.y)), ahead = Math.max(...points.map(p => p.z))
    assert.ok(wide <= m.ROBOT_RADIUS, `${id} is ${wide} wide`)
    assert.ok(ahead <= m.ROBOT_FRONT, `${id} reaches ${ahead} ahead`)
    assert.ok(low + m.FIT_Y[slot] >= -0.001, `${id} goes into the mat`)
    assert.ok(Math.abs(low + m.REST_Y[slot]) < 0.002, `${id} does not lie on the mat: ${low + m.REST_Y[slot]}`)
    if (slot === 'wheels') {
      // The body goes down between them, onto the bed.
      const inner = Math.min(...points.filter(p => p.y > 0.034 && Math.abs(p.x) > 0.03).map(p => Math.abs(p.x)))
      assert.ok(inner > 0.0529, `${id} leaves ${inner} for the body`)
      assert.ok(points.some(p => Math.abs(p.x) > 0.02 && Math.abs(p.y - m.FIT_Y.body) < 0.003), `${id} has no bed for a body`)
    }
    if (slot === 'body') {
      assert.ok(wide < 0.0555, `${id} is too wide to go between the wheels`)
      const top = middleTop(points, 0.02, 0.02)
      assert.ok(Math.abs(top - (m.FIT_Y.head - m.FIT_Y.body)) < 0.004, `${id} ends at ${top}`)
    }
    if (slot === 'head') {
      const top = middleTop(points, 0.02, 0.005)
      assert.ok(Math.abs(top - m.GRIP_Y.head) < 0.002, `${id} has its slot at ${top}`)
      assert.ok(top + m.FIT_Y.head - m.FIT_Y.brain > 0.01, `the brain does not go into ${id}`)
    }
    model.object.traverse(o => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1) })
  }
  assert.ok(triangles < 160_000, `${triangles} triangles in the twelve parts`)
})

test('nothing is painted yet: every part is silver, only rubber, gaps and screens are dark, and the boards inside are green and gold', () => {
  const hsl = {}, boards = ['1f6b47', 'e0b650']
  for (const model of m.ROBOT_SLOTS.flatMap(slot => m.ROBOT_PARTS[slot].map(({ id }) => m.robotPartModel(slot, id)))) {
    model.object.traverse(o => {
      const colours = o.geometry?.attributes.color
      for (let i = 0; i < (colours?.count ?? 0); i += 3) {
        const colour = new T.Color().fromBufferAttribute(colours, i)
        if (boards.includes(colour.getHexString())) continue
        colour.getHSL(hsl, T.SRGBColorSpace)
        assert.ok(hsl.s < 0.32 && (hsl.l > 0.6 || hsl.l < 0.18), `${model.object.name}: ${JSON.stringify(hsl)}`)
      }
    })
  }
})

test('without light its face is gone: eyes and smile are as dark as the screen they shine through', () => {
  for (const { id } of m.ROBOT_PARTS.head) {
    const model = m.robotPartModel('head', id)
    const [light, , glass] = model.object.children.filter(o => !o.material.vertexColors).map(o => o.material)
    model.light(0)
    assert.equal(light.emissiveIntensity, 0)
    assert.equal(light.color.getHex(), glass.color.getHex(), id)
    model.light(1)
    assert.ok(light.emissiveIntensity > 1)
  }
})

test('the arm is over each part when it closes, over the robot when it opens, and high in between', () => {
  const { assemblyPose, INTRO_S, PART_S, FIT_Y, GRIP_Y, REST_Y } = m
  const order = workshop.ASSEMBLY_ORDER
  assert.deepEqual([...order], ['wheels', 'body', 'arms', 'head'])
  const jobs = [...order.map((part, i) => [part, i, s => assemblyPose(INTRO_S + i * PART_S + s)]), ['brain', 0, s => m.brainPose(m.BRAIN_INTRO_S + s)]]
  for (const [part, i, at] of jobs) {
    assert.ok(Math.abs(at(0.58).height - REST_Y[part] - GRIP_Y[part]) < 1e-6 && at(0.58).held, part)
    assert.ok(Math.abs(at(1.43).height - FIT_Y[part] - GRIP_Y[part]) < 1e-6 && at(1.43).turn === 0, part)
    assert.ok(at(1).height > 0.28 && at(1).held, part)
    assert.equal(at(1.5).held, false)
    assert.equal(at(1.5).done, i + 1)
  }
  for (const [pose, end] of [[assemblyPose, m.ASSEMBLY_S], [m.brainPose, m.BRAIN_S]]) {
    let was = pose(0)
    for (let t = 0.01; t < end; t += 0.01) {
      const now = pose(t)
      assert.ok(Math.abs(now.turn - was.turn) < 0.08 && Math.abs(now.height - was.height) < 0.05, `jumps at ${t.toFixed(2)} s`)
      was = now
    }
  }
})

test('the robot’s own things stay out of PIP’s code, and the record knows nothing of the room', () => {
  for (const file of ['robotData', 'robotParts', 'robotStore']) {
    assert.doesNotMatch(readFileSync(`src/shared/robot/${file}.ts`, 'utf8'), /from '[^']*(?:room3d|pip|three|react)/)
  }
})
