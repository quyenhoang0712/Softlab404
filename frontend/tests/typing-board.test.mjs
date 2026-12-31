import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as T from 'three';
      export * from './src/room3d/lab/typing/layout';
      export * from './src/room3d/lab/typing/hints';
      export * from './src/room3d/lab/typing/board';
      export * from './src/room3d/scene/props/typingBoard';
      export { heldTransform, takeOut, firstTurn } from './src/room3d/scene/props/heldObject';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', logLevel: 'silent',
})
const {
  T, KEYS, BOARD_UNITS, keyAt, keyName, shiftFor, linesAround, signOf, getBoard, setBoard, holdKey, letGoOfKeys, resetBoard, watchBoard,
  createTypingBoard, boardArea, heldTransform, takeOut, firstTurn,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)

const at = (over = {}) => ({ down: new Set(), next: null, wrong: null, spot: null, ...over })

test('the drawn keyboard has every key once, in rows as wide as the board', () => {
  assert.equal(new Set(KEYS.map(({ code }) => code)).size, KEYS.length)
  for (let row = 0; row < BOARD_UNITS.rows; row++) {
    assert.equal(KEYS.filter(key => key.row === row).reduce((sum, { width }) => sum + width, 0), BOARD_UNITS.width, `row ${row}`)
  }
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') assert.equal(keyAt(`Key${letter}`)?.label, letter)
  for (const digit of '0123456789') assert.equal(keyAt(`Digit${digit}`)?.label, digit)
})

test('fingers rest on the home row, and Shift is the other hand’s', () => {
  const fingers = ['A', 'S', 'D', 'F', 'J', 'K', 'L'].map(letter => keyAt(`Key${letter}`).finger)
  assert.deepEqual(fingers, ['l5', 'l4', 'l3', 'l2', 'r2', 'r3', 'r4'])
  assert.equal(keyAt('Semicolon').finger, 'r5')
  assert.equal(keyAt('Space').finger, 'thumb')
  assert.deepEqual([keyAt('KeyG').finger, keyAt('KeyH').finger, keyAt('KeyB').finger, keyAt('KeyN').finger], ['l2', 'r2', 'l2', 'r2'])
  assert.equal(shiftFor('KeyA'), 'ShiftRight')
  assert.equal(shiftFor('KeyL'), 'ShiftLeft')
  assert.equal(keyName('Space', true), 'dấu cách')
})

test('a key held down sinks on the board, and comes up when it is let go', () => {
  const board = createTypingBoard()
  const cap = code => board.group.children.filter(child => child.isGroup)[KEYS.findIndex(key => key.code === code)]
  const up = cap('KeyF').position.y
  const settle = state => { for (let i = 0; i < 60 && board.step(1 / 60, state); i++); }
  assert.equal(board.step(1 / 60, at({ down: new Set(['KeyF', 'ShiftLeft']) })), true)
  assert.ok(cap('KeyF').position.y < up)
  settle(at({ down: new Set(['KeyF', 'ShiftLeft']) }))
  assert.ok(up - cap('KeyF').position.y > 0.01 * up)
  assert.equal(cap('KeyF').position.y, cap('ShiftLeft').position.y)
  assert.equal(cap('KeyG').position.y, up)
  settle(at())
  assert.equal(cap('KeyF').position.y, up)
  assert.equal(board.step(1 / 60, at()), false)
  board.dispose()
})

test('the next key lights up, with its Shift, and a wrong one in red', () => {
  const board = createTypingBoard()
  const glow = code => {
    const { material } = board.group.children.filter(child => child.isGroup)[KEYS.findIndex(key => key.code === code)].children[0]
    return material.emissiveIntensity > 0 ? material.color.getHexString() : null
  }
  board.step(0.016, at({ next: { code: 'KeyA', shift: true }, wrong: 'KeyS' }))
  assert.ok(glow('KeyA') && glow('ShiftRight') && glow('KeyS'))
  assert.equal(new Set([glow('KeyA'), glow('ShiftRight'), glow('KeyS')]).size, 3)
  assert.equal(glow('ShiftLeft'), null)
  board.step(0.016, at({ next: { code: 'KeyD', shift: false } }))
  assert.deepEqual([glow('KeyA'), glow('ShiftRight'), glow('KeyS')], [null, null, null])
  board.dispose()
})

test('it comes out into the room the lesson leaves it, whole and as large as fits', () => {
  const camera = new T.OrthographicCamera(-3, 3, 2, -2, 0.1, 50)
  camera.position.set(6, 5, 6)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld(true)
  camera.updateProjectionMatrix()
  const size = { width: 1500, height: 1000 }
  camera.zoom = size.width / 6
  camera.left = -size.width / 2; camera.right = size.width / 2; camera.top = size.height / 2; camera.bottom = -size.height / 2
  camera.updateProjectionMatrix()
  for (const spot of [{ left: 240, top: 300, width: 1000, height: 420 }, { left: 240, top: 300, width: 1000, height: 200 }, { left: 200, top: 260, width: 520, height: 500 }]) {
    const room = new T.Group()
    const board = createTypingBoard()
    board.group.rotation.y = Math.PI / 2
    room.add(board.group)
    room.updateMatrixWorld(true)
    const held = takeOut(room, 'keyboard', board.group)
    const turn = firstTurn('keyboard')
    held.place(heldTransform(held.box, camera, size, boardArea(spot, turn.tip), turn, 1, 1, held.faceOn), 1)
    room.updateMatrixWorld(true)
    const seen = new T.Box2()
    board.group.traverse(o => {
      if (!o.isMesh) return
      const points = o.geometry.attributes.position
      for (let i = 0; i < points.count; i++) {
        const p = new T.Vector3().fromBufferAttribute(points, i).applyMatrix4(o.matrixWorld).project(camera)
        seen.expandByPoint(new T.Vector2((p.x + 1) / 2 * size.width, (1 - p.y) / 2 * size.height))
      }
    })
    const { min, max } = seen
    assert.ok(min.x >= spot.left && max.x <= spot.left + spot.width && min.y >= spot.top && max.y <= spot.top + spot.height, JSON.stringify({ spot, min, max }))
    assert.ok(Math.max((max.x - min.x) / spot.width, (max.y - min.y) / spot.height) > 0.75, JSON.stringify({ spot, min, max }))
    assert.ok(max.x - min.x > 1.8 * (max.y - min.y), 'it lies the right way round')
    held.release()
    board.dispose()
  }
})

test('the keys held are kept until they are let go, and the end of a lesson leaves none', () => {
  let told = 0
  const stop = watchBoard(() => told++)
  holdKey('KeyA', true)
  holdKey('KeyA', true)
  holdKey('KeyB', true)
  assert.equal(told, 2)
  assert.deepEqual([...getBoard().down], ['KeyA', 'KeyB'])
  letGoOfKeys()
  assert.equal(getBoard().down.size, 0)
  setBoard({ next: { code: 'KeyA', shift: false }, spot: { left: 1, top: 2, width: 3, height: 4 } })
  resetBoard()
  assert.equal(getBoard().next, null)
  assert.ok(getBoard().spot)
  stop()
  holdKey('KeyC', true)
  assert.equal(told, 5)
  resetBoard()
})

test('the hint names the sign a key adds, and only then', () => {
  const state = (mark, code) => ({ marks: [mark], at: 0, next: { code, shift: false } })
  assert.equal(signOf(state('part', 'KeyS'), 'telex').vi, 'dấu sắc')
  assert.equal(signOf(state('part', 'Digit5'), 'vni').vi, 'dấu nặng')
  assert.equal(signOf(state('todo', 'KeyS'), 'telex'), null)
  assert.equal(signOf(state('part', 'KeyS'), 'en'), null)
})

test('three lines are on show, with the one being typed', () => {
  const text = 'aa\nbb\ncc\ndd'
  const shown = at => linesAround(text, at).map(({ line, now }) => (now ? `[${line}]` : line)).join(' ')
  assert.equal(shown(0), '[aa] bb cc')
  assert.equal(shown(2), '[aa] bb cc')
  assert.equal(shown(3), 'aa [bb] cc')
  assert.equal(shown(10), 'bb cc [dd]')
  assert.equal(linesAround(text, 3)[1].from, 3)
  assert.equal(linesAround('aa', 0).length, 1)
})
