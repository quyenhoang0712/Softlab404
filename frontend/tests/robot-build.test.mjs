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
const CHOSEN = { head: 'bell', body: 'pear', wheels: 'quad', arms: 'magnet' }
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
  store.chooseRobotPart('head', 'bell')
  assert.equal(JSON.parse(storage.get(m.ROBOT_KEY)).chosen.head, 'bell')
  store.chooseRobotPart('head', 'bell')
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
  assert.deepEqual(robot.parts.body, { id: 'pear', colour: m.BARE_METAL })
  assert.deepEqual(Object.keys(robot).sort(), ['builtAt', 'faults', 'learned', 'name', 'parts', 'personality'])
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

  const later = JSON.stringify({ version: m.ROBOT_DATA_VERSION + 1, robot: { from: 'the future' } })
  storage.set(m.ROBOT_KEY, later)
  store.chooseRobotPart('head', 'bell')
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
  store.chooseRobotPart('head', 'bell')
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
})

test('any head, body, wheels and arms make a robot: no gaps between them, its feet on the ground, no wider than its place', () => {
  const box = model => {
    model.object.updateMatrixWorld(true)
    return new T.Box3().setFromObject(model.object)
  }
  for (const [part, next] of [['wheels', 'body'], ['body', 'head']]) {
    for (const { id } of m.ROBOT_PARTS[part]) {
      const b = box(m.robotPartModel(part, id))
      const joint = m.FIT_Y[next] - m.FIT_Y[part]
      assert.ok(b.max.y >= joint - 0.002 && b.max.y < joint + 0.012, `${part}/${id} ends at ${b.max.y}, the next begins at ${joint}`)
      if (part === 'wheels') assert.ok(Math.abs(b.min.y) < 0.002, `${id} stands at ${b.min.y}`)
    }
  }
  let triangles = 0
  for (const slot of m.ROBOT_SLOTS) for (const { id } of m.ROBOT_PARTS[slot]) {
    const model = m.robotPartModel(slot, id)
    model.spread?.(1)
    const b = box(model)
    assert.ok(Math.max(-b.min.x, b.max.x) <= m.ROBOT_RADIUS, `${id} is ${b.max.x} wide`)
    assert.ok(b.min.y + m.FIT_Y[slot] >= -0.002, `${id} goes into the mat`)
    if (slot === 'head') assert.ok(Math.abs(b.max.y - m.GRIP_Y.head) < 0.006, `${id} has its slot at ${b.max.y}`)
    model.object.traverse(o => { if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3 })
  }
  assert.ok(triangles < 120_000, `${triangles} triangles in the twelve parts`)
})

test('nothing is painted yet: every part is silver, and only gaps and lenses are dark', () => {
  const hsl = {}
  for (const model of [...m.ROBOT_SLOTS.flatMap(slot => m.ROBOT_PARTS[slot].map(({ id }) => m.robotPartModel(slot, id))), m.robotBrainModel()]) {
    model.object.traverse(o => {
      const colours = o.geometry?.attributes.color
      for (let i = 0; i < (colours?.count ?? 0); i += 3) {
        new T.Color().fromBufferAttribute(colours, i).getHSL(hsl, T.SRGBColorSpace)
        assert.ok(hsl.s < 0.32 && (hsl.l > 0.6 || hsl.l < 0.18), `${model.object.name}: ${JSON.stringify(hsl)}`)
      }
    })
  }
})

test('the arm is over each part when it closes, over the robot when it opens, and high in between', () => {
  const { assemblyPose, INTRO_S, PART_S, FIT_Y, GRIP_Y, REST_Y } = m
  const order = workshop.ASSEMBLY_ORDER
  assert.deepEqual([...order], ['wheels', 'body', 'arms', 'head', 'brain'])
  order.forEach((part, i) => {
    const at = s => assemblyPose(INTRO_S + i * PART_S + s)
    assert.ok(Math.abs(at(0.58).height - REST_Y[part] - GRIP_Y[part]) < 1e-6 && at(0.58).held, part)
    assert.ok(Math.abs(at(1.43).height - FIT_Y[part] - GRIP_Y[part]) < 1e-6 && at(1.43).turn === 0, part)
    assert.ok(at(1).height > 0.28 && at(1).held, part)
    assert.equal(at(1.5).held, false)
    assert.equal(at(1.5).done, i + 1)
  })
  let was = assemblyPose(0)
  for (let t = 0.01; t < m.ASSEMBLY_S; t += 0.01) {
    const now = assemblyPose(t)
    assert.ok(Math.abs(now.turn - was.turn) < 0.08 && Math.abs(now.height - was.height) < 0.05, `jumps at ${t.toFixed(2)} s`)
    was = now
  }
})

test('the robot’s own things stay out of PIP’s code, and the record knows nothing of the room', () => {
  for (const file of ['robotData', 'robotParts', 'robotStore']) {
    assert.doesNotMatch(readFileSync(`src/shared/robot/${file}.ts`, 'utf8'), /from '[^']*(?:room3d|pip|three|react)/)
  }
})
