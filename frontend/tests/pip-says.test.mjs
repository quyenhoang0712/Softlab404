import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/hands/saysGame'
      export * from './src/pip/hands/saysLines'
      export { resolvePipPath } from './src/pip/commands/registry'
      export { findHowTo } from './src/pip/room/howToRouting'
      export { PIP_ANIMATION_IDS } from './src/pip/types'
      export { PIP_3D_EMOTION_IDS } from './src/pip/autonomy/emotionEngine'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm',
})
const says = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const { SaysGame, SAYS_SIGNS, asSaysSign, turnLength } = says

/** Numbers that look random and are the same every time. */
const seeded = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const other = sign => SAYS_SIGNS.find(one => one !== sign)

test('done as told and kept still both count; the first turns are honest, and never more than two tricks come in a row', () => {
  const game = new SaysGame(0, seeded(3))
  let state = game.start(0), now = 0, tricks = 0, seen = 0, before = null
  for (let turn = 1; turn <= 300; turn++) {
    assert.equal(state.phase, 'call')
    assert.equal(state.turn, turn)
    assert.notEqual(state.called.sign, before, 'not the same sign twice running')
    before = state.called.sign
    tricks = state.called.says ? 0 : tricks + 1
    seen += state.called.says ? 0 : 1
    assert.ok(tricks <= 2)
    if (turn <= 2) assert.ok(state.called.says)
    state = state.called.says ? game.press(state.called.sign, now + 500) : game.tick(state.until)
    assert.equal(state.phase, 'told')
    assert.equal(state.result, tricks ? 'still' : 'did')
    assert.equal(state.score, turn)
    now = state.until
    state = game.tick(now)
  }
  assert.ok(seen > 60 && seen < 160, `${seen} tricks in 300 turns`)
})

test('three mistakes end it: too late, the wrong button, and doing what PIP did not say', () => {
  const game = new SaysGame(0, seeded(3))
  let state = game.start(0)
  state = game.tick(state.until)
  assert.deepEqual([state.result, state.lives], ['missed', 2])
  state = game.tick(state.until)
  state = game.press(other(state.called.sign), state.from + 100)
  assert.deepEqual([state.result, state.lives], ['missed', 1])
  state = game.tick(state.until)
  // On to the first trick, doing as told.
  while (state.called.says) state = game.tick(game.press(state.called.sign, state.from + 100).until)
  const { score } = state
  state = game.press(state.called.sign, state.from + 100)
  assert.deepEqual([state.result, state.lives, state.phase, state.score], ['fooled', 0, 'over', score])
  // Nothing goes on by itself, and a press does nothing.
  assert.equal(game.tick(state.from + 1e6), state)
  assert.equal(game.press('fist', state.from + 1e6), state)
  assert.deepEqual([game.start(0).lives, game.state.score, game.state.best], [3, 0, score])
})

test('on camera a sign counts once it is held, a wrong one is let be, and a hand that was up before is not asked for', () => {
  const game = new SaysGame(0, seeded(5))
  game.see('fist', 0)
  for (let round = 0; round < 40; round++) assert.notEqual(game.start(0).called.sign, 'fist')
  const { sign } = game.state.called
  assert.equal(game.see(other(sign), 400).phase, 'call')
  assert.equal(game.see(other(sign), 900).phase, 'call')
  assert.equal(game.see(sign, 1000).phase, 'call')
  assert.equal(game.see(null, 1100).phase, 'call')
  assert.equal(game.see(sign, 1200).phase, 'call')
  assert.equal(game.see(sign, 1500).result, 'did')
  assert.deepEqual(['rock', 'paper', 'open_palm', 'waving', 'scissors', 'thumbs_up', 'none'].map(asSaysSign), ['fist', 'open', 'open', 'open', 'two', 'thumb', null])
})

test('turns get quicker, and never too quick for a camera', () => {
  for (let turn = 1; turn < 60; turn++) assert.ok(turnLength(turn + 1) <= turnLength(turn))
  assert.ok(turnLength(1) > 3000 && turnLength(1000) >= 1500)
})

test('a new best is told apart from an ordinary end, and kept; broken storage is no best', () => {
  const store = new Map()
  globalThis.window = { localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } }
  says.saveSaysBest(12)
  assert.equal(says.loadSaysBest(), 12)
  for (const bad of ['x', '-3', '1.5', '', 'null']) { store.set('softlab.pip.says.v1', bad); assert.equal(says.loadSaysBest(), 0) }
  globalThis.window = { get localStorage() { throw new Error('private') } }
  assert.equal(says.loadSaysBest(), 0)
  says.saveSaysBest(3)
  delete globalThis.window

  const game = new SaysGame(1, seeded(3))
  let state = game.start(0)
  state = game.press(state.called.sign, 100)
  assert.equal(state.record, false, 'as good as the best is no new best')
  state = game.tick(state.until)
  state = game.press(state.called.sign, state.from + 100)
  assert.deepEqual([state.record, state.best], [true, 2])
})

test('a call says plainly whether PIP said so, and PIP has enough to say', () => {
  for (const sign of SAYS_SIGNS) for (const [lang, mark] of [['vi', 'PIP bảo'], ['en', 'PIP says']]) {
    assert.ok(says.sayOrder({ sign, says: true }, lang).startsWith(mark))
    assert.ok(!says.sayOrder({ sign, says: false }, lang).includes('PIP'))
  }
  const talk = says.createSaysTalk(seeded(1))
  for (const [moment, lines] of Object.entries(says.SAYS_LINES)) {
    assert.ok(lines.length >= 4)
    let last = ''
    for (const { vi, en } of lines) for (const text of [vi, en]) assert.ok(text.length <= 80 && !/\p{Extended_Pictographic}/u.test(text), text)
    for (let i = 0; i < 12; i++) {
      const said = talk(moment, 'vi')
      assert.notEqual(said.text, last)
      assert.ok(says.PIP_ANIMATION_IDS.includes(said.animation) && says.PIP_3D_EMOTION_IDS.includes(said.face))
      last = said.text
    }
  }
})

test('"pip says" opens it, and a question that only begins like its name does not', () => {
  assert.equal(says.resolvePipPath(['bao', 'nhiêu', 'tuổi']), null)
  for (const q of ['chơi pip bảo sao', 'choi PIP bao o dau', 'how do I play pip says', 'PIP bảo chơi sao']) assert.deepEqual(says.findHowTo(q), { object: 'macbook', step: 1 }, q)
  for (const q of ['pip bao nhiêu tuổi', 'pip bao giờ ngủ', 'pip bảo vệ phòng hả']) assert.notDeepEqual(says.findHowTo(q), { object: 'macbook', step: 1 }, q)
  for (const words of ['says', 'simon says']) assert.equal(says.resolvePipPath(words.split(' ')).command.action, 'says')
})
