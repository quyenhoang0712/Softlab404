import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/room3d/scene/paint/charts';
      export * from './src/room3d/scene/paint/sprayer';
      export * from './src/room3d/scene/props/robotModels';
      export { pieceName } from './src/room3d/scene/props/robotPieces';
      export * from './src/shared/robot/robotParts';
      export * as T from 'three';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm',
})
const m = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const { T, MAP } = m
const KINDS = [0, 1, 2].map(i => Object.fromEntries(m.ROBOT_SLOTS.map(slot => [slot, m.ROBOT_PARTS[slot][i].id])))
const RED = [200, 40, 30], BLUE = [30, 60, 200]
/** Chance, but the same every time. */
const dice = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const box = (x, y, z, size = 0.04) => {
  const geometry = new T.BoxGeometry(size, size, size).toNonIndexed()
  geometry.deleteAttribute('uv')
  return geometry.translate(x, y, z)
}
/** Two boxes, one right behind the other, seen from the front. */
function twoBoxes() {
  const shapes = [{ piece: 'front', geometry: box(0, 0, 0) }, { piece: 'behind', geometry: box(0, 0, -0.1) }]
  m.layCharts(shapes)
  return new m.Sprayer(shapes.map(({ piece, geometry }) => ({ id: piece, layer: 0, shapes: [geometry] })), 1, dice())
}
const gun = new T.Vector3(0, 0, 0.2), ahead = new T.Vector3(0, 0, -1)
const puff = (sprayer, seconds, colour = RED, from = gun, aim = ahead, spread = 0.3) => {
  const missed = []
  for (let t = 0; t < seconds; t += 1 / 60) missed.push(...sprayer.spray(from, aim, spread, colour, 1 / 60))
  return missed
}

test('a robot comes apart into some two dozen pieces, each with a name of its own in both languages', () => {
  for (const ids of KINDS) {
    const { pieces, tapes } = m.robotInPieces(ids)
    assert.ok(pieces.length >= 20 && pieces.length <= 26, `${pieces.length} pieces`)
    assert.equal(new Set(pieces.map(({ slot, id }) => `${slot}/${id}`)).size, pieces.length)
    for (const slot of m.ROBOT_SLOTS) for (const lang of ['vi', 'en']) {
      const names = pieces.filter(piece => piece.slot === slot).map(({ id }) => m.pieceName(id, lang))
      assert.equal(new Set(names).size, names.length, `two of one name in ${slot}`)
    }
    assert.ok(tapes.length >= 4, 'eyes, lamp, gauge and slot are not taped')
  }
})

test('in pieces it is the same robot: nothing is anywhere else, and every piece has its own place when it is apart', () => {
  const corners = (object, out = new Set()) => {
    object.updateMatrixWorld(true)
    const v = new T.Vector3()
    object.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh) return
      const at = o.geometry.attributes.position
      for (let i = 0; i < at.count; i += 7) out.add(v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).toArray().map(x => Math.round(x * 2000)).join())
    })
    return out
  }
  for (const ids of KINDS) {
    const whole = new T.Box3(), { pieces } = m.robotInPieces(ids), apart = new T.Box3()
    for (const slot of m.ROBOT_SLOTS) {
      const model = m.robotPartModel(slot, ids[slot])
      model.spread?.(1)
      model.object.position.y = m.FIT_Y[slot]
      model.object.updateMatrixWorld(true)
      whole.expandByObject(model.object)
    }
    for (const { object } of pieces) apart.expandByObject(object)
    assert.ok(whole.min.distanceTo(apart.min) < 1e-5 && whole.max.distanceTo(apart.max) < 1e-5, 'another size in pieces')
    assert.ok(corners(pieces[0].object).size > 10)
    const places = pieces.map(({ object, away }) => new T.Box3().setFromObject(object).translate(away))
    places.forEach((a, i) => places.forEach((b, j) => {
      if (j <= i) return
      const [small, big] = a.getSize(new T.Vector3()).length() < b.getSize(new T.Vector3()).length() ? [a, b] : [b, a]
      assert.ok(!big.containsBox(small), `${pieces[i].id} and ${pieces[j].id} are one inside the other when apart`)
    }))
  }
})

test('each triangle has a place on its part’s picture, no two pieces share one, and it is the same place every time', () => {
  for (const ids of KINDS) {
    const { pieces } = m.robotInPieces(ids), again = m.robotInPieces(ids).pieces
    for (const slot of m.ROBOT_SLOTS) {
      const owner = new Map()
      for (const piece of pieces.filter(each => each.slot === slot)) for (const geometry of piece.painted) {
        const at = geometry.attributes.paintAt
        for (let i = 0; i < at.count; i += 3) {
          const [x, y] = [0, 1, 2].reduce(([a, b], k) => [a + at.getX(i + k) / 3, b + at.getY(i + k) / 3], [0, 0])
          assert.ok(x > 0 && x < 1 && y > 0 && y < 1)
          const texel = Math.floor(y * MAP) * MAP + Math.floor(x * MAP)
          assert.ok((owner.get(texel) ?? piece.id) === piece.id, `${piece.id} lies over ${owner.get(texel)}`)
          owner.set(texel, piece.id)
        }
      }
    }
    pieces.forEach((piece, i) => piece.painted.forEach((geometry, k) => assert.deepEqual(geometry.attributes.paintAt.array, again[i].painted[k].attributes.paintAt.array)))
  }
})

test('the whole part in the room and its pieces in the booth have their paint in the same places', () => {
  const ids = KINDS[1]
  for (const slot of m.ROBOT_SLOTS) {
    const bag = geometries => geometries.flatMap(geometry => {
      const at = geometry.attributes.paintAt, all = []
      for (let i = 0; i < at.count; i++) all.push(Math.round((at.getX(i) * 7919 + at.getY(i)) * 1e4))
      return all
    }).sort((a, b) => a - b)
    const whole = []
    m.robotPartModel(slot, ids[slot]).object.traverse(o => { if (o.geometry?.attributes.paintAt) whole.push(o.geometry) })
    assert.deepEqual(bag(whole), bag(m.robotInPieces(ids).pieces.filter(piece => piece.slot === slot).flatMap(piece => piece.painted)))
  }
})

test('paint lands on what is nearest and faces the gun: not behind, not on the far side, and the rest flies on', () => {
  const sprayer = twoBoxes()
  const missed = puff(sprayer, 1.5)
  const front = sprayer.share('front')
  assert.ok(front > 0.1 && front < 0.3, `one side of six: ${front}`)
  assert.ok(sprayer.share('behind') < 0.03, `behind: ${sprayer.share('behind')}`)
  // What missed goes past the front box: nothing flies through it.
  assert.ok(missed.length > 50)
  for (const way of missed) assert.ok(Math.max(Math.abs(way.x / way.z), Math.abs(way.y / way.z)) * 0.18 > 0.0185, 'through the box')
  // Out of the way, the one behind takes its share.
  sprayer.move('front', new T.Vector3(0.3, 0, 0))
  puff(sprayer, 1.5)
  assert.ok(sprayer.share('behind') > 0.1)
})

test('a quick pass is a speckle, a second covers; another colour goes over the first', () => {
  const sprayer = twoBoxes()
  puff(sprayer, 0.03)
  assert.equal(sprayer.share('front'), 0)
  assert.ok(sprayer.layers[0].some((x, i) => i % 4 === 3 && x > 0))
  puff(sprayer, 0.5)
  assert.ok(sprayer.share('front') > 0.1)
  const near = (colour, want) => colour.every((x, k) => Math.abs(x - want[k]) < 14)
  assert.ok(near(sprayer.mean(0), RED))
  puff(sprayer, 1.2, BLUE)
  assert.ok(near(sprayer.mean(0), BLUE), sprayer.mean(0).join())
})

test('too much in one place runs down, and stops at the edge of the piece', () => {
  const sprayer = twoBoxes()
  puff(sprayer, 0.15)
  assert.equal(sprayer.step(1 / 60), false, 'a thin coat runs')
  puff(sprayer, 5, RED, gun, ahead, 0.08)
  assert.ok(sprayer.step(1 / 60), 'it does not run')
  let steps = 0
  while (sprayer.step(1 / 60)) assert.ok(steps++ < 600, 'it never stops')
})

test('undo takes back one stroke at a time, sanding goes down to the metal, and the rest can be filled in', () => {
  const sprayer = twoBoxes(), before = () => sprayer.layers[0].slice()
  const bare = before()
  sprayer.begin()
  puff(sprayer, 1)
  const one = before()
  sprayer.begin()
  puff(sprayer, 1, BLUE)
  sprayer.begin()
  sprayer.undo()
  assert.deepEqual(before(), one)
  const share = sprayer.share('front')
  sprayer.begin()
  for (let t = 0; t < 2; t += 1 / 60) sprayer.sand(gun, ahead, 0.3, 1 / 60)
  assert.ok(sprayer.share('front') < share / 4)
  sprayer.undo()
  assert.equal(sprayer.share('front'), share)
  sprayer.undo()
  assert.deepEqual(before(), bare)
  assert.ok(sprayer.blank && !sprayer.canUndo)
  let frames = 0
  while (!sprayer.fill('front', RED, 1 / 60)) assert.ok(frames++ < 240, 'it never ends')
  assert.equal(sprayer.share('front'), 1)
  assert.equal(sprayer.share('behind'), 0)
  const other = twoBoxes()
  other.restore(0, sprayer.layers[0])
  assert.equal(other.share('front'), 1)
})

test('every piece of a real robot that takes paint can be painted, and a puff takes no more than a few milliseconds', () => {
  const { pieces, tapes } = m.robotInPieces(KINDS[1]), slots = [...m.ROBOT_SLOTS]
  const canvases = [...pieces.filter(piece => piece.painted.length).map(piece => ({ id: `${piece.slot}/${piece.id}`, layer: slots.indexOf(piece.slot), shapes: piece.painted })), ...tapes.map((piece, i) => ({ id: `tape/${i}`, layer: 4, shapes: piece.painted }))]
  const made = performance.now(), sprayer = new m.Sprayer(canvases, 5, dice())
  const built = performance.now() - made
  assert.ok(built < 6000, `${built} ms to get ready`)
  const times = []
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, from = new T.Vector3(Math.sin(a) * 0.25, 0.12, Math.cos(a) * 0.25), start = performance.now()
    sprayer.spray(from, new T.Vector3(0, 0.12, 0).sub(from).normalize(), 0.16, RED, 1 / 60)
    times.push(performance.now() - start)
  }
  times.sort((a, b) => a - b)
  assert.ok(times[30] < 12, `${times[30]} ms a puff`)
  for (const { id } of canvases) {
    for (let i = 0; i < 200 && !sprayer.fill(id, BLUE, 1 / 30); i++);
    assert.equal(sprayer.share(id), 1, id)
  }
})

test('the paint is kept for the robot it is on, and goes when that one is taken apart', async () => {
  const { outputFiles: [{ text }] } = await build({
    stdin: { contents: `export * from './src/shared/robot/paintStore'; export { takeRobotApart } from './src/shared/robot/robotStore'`, resolveDir: process.cwd() },
    bundle: true, write: false, format: 'esm',
  })
  const kept = new Map(), localStorage = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) }
  const before = globalThis.window
  globalThis.window = { localStorage, addEventListener() {}, removeEventListener() {} }
  try {
    const store = await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`)
    let told = 0
    store.watchRobotPaint(() => { told += 1 })
    const paint = { builtAt: 7, parts: { head: 'data:image/jpeg;base64,AA' } }
    store.saveRobotPaint(paint)
    assert.deepEqual(store.getRobotPaint(7), paint)
    assert.equal(store.getRobotPaint(8), null, 'on another robot')
    assert.deepEqual(store.readRobotPaint(JSON.parse(kept.get(store.PAINT_KEY))), paint)
    for (const bad of [null, [], { version: 2, ...paint }, { version: 1, parts: {} }]) assert.equal(store.readRobotPaint(bad), null)
    assert.deepEqual(store.readRobotPaint({ version: 1, builtAt: 7, parts: { head: 'https://elsewhere/x.png', arms: 4 } }).parts, {})
    store.takeRobotApart()
    assert.equal(store.getRobotPaint(7), null)
    assert.ok(!kept.has(store.PAINT_KEY) && told === 2)
  } finally { globalThis.window = before }
})
