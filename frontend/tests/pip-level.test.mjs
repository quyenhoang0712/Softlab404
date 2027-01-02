import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

// The three levels of PIP's games: what is kept of them, what they change, and how they are asked for.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/game/level'
      export * from './src/pip/hands/saysGame'
      export { SAYS_LURES, sayOrder } from './src/pip/hands/saysLines'
      export { createRpsGame, createRpsLearner, resolveRpsRound } from './src/pip/hands/rps'
      export { createSeekGame, loadSeekStats, SEEK_LINES, SEEK_RULES, SEEK_SPOT_IDS } from './src/pip/room/seekGame'
      export { completeCommand } from './src/pip/tutor/pipRequests'
      export { followUp } from './src/pip/tutor/followUp'
      export { loadFollowModel, loadIntentModel } from './src/pip/tutor/intentClassifier'
      export { executePipCommand } from './src/pip/commands/pipCommands'
      export { attachSeekRoom } from './src/pip/room/seek'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', platform: 'node', splitting: false,
})
const stored = new Map()
const localStorage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }
globalThis.window = { localStorage }
const pip = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const GAMES = ['rps', 'says', 'seek']
const seeded = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)

test('a level is kept for each game; two games alike and PIP offers another, which it never sets by itself', () => {
  for (const game of GAMES) assert.equal(pip.getLevel(game), 'normal')
  pip.noteGame('seek', true)
  assert.equal(pip.offeredLevel('seek'), null)
  pip.noteGame('seek', true)
  assert.equal(pip.offeredLevel('seek'), 'hard')
  assert.equal(pip.getLevel('seek'), 'normal')
  assert.equal(pip.offeredLevel('says'), null)
  pip.setLevel('seek', 'hard')
  assert.equal(pip.offeredLevel('seek'), null)
  // Nothing above the top, and a loss ends a run of wins.
  for (const won of [true, true, true]) pip.noteGame('seek', won)
  assert.equal(pip.offeredLevel('seek'), null)
  pip.noteGame('seek', false)
  assert.equal(pip.offeredLevel('seek'), null)
  pip.noteGame('seek', false)
  assert.equal(pip.offeredLevel('seek'), 'normal')
  pip.noteGame('seek', null)
  assert.equal(pip.offeredLevel('seek'), null)
  assert.deepEqual(JSON.parse(stored.get('softlab.pip.level.v1')).seek, { level: 'hard', run: 0 })
  for (const game of GAMES) pip.setLevel(game, 'normal')
})

test('“PIP says”: harder is quicker with more tricks, some of which sound like the real thing; the best is kept for each level', () => {
  const play = level => {
    const game = new pip.SaysGame(0, seeded(7))
    let state = game.start(0, level), tricks = 0, lures = 0
    for (let turn = 1; turn <= 400; turn++) {
      if (!state.called.says) tricks++
      if (state.called.lure !== undefined) {
        lures++
        assert.equal(state.called.says, false)
      }
      state = state.called.says ? game.press(state.called.sign, state.from + 100) : game.tick(state.until)
      state = game.tick(state.until)
    }
    return { tricks, lures }
  }
  const [easy, normal, hard] = pip.LEVELS.map(play)
  assert.ok(easy.tricks < normal.tricks && normal.tricks < hard.tricks, JSON.stringify([easy, normal, hard]))
  assert.deepEqual([easy.lures, normal.lures], [0, 0])
  assert.ok(hard.lures > 40)
  for (let turn = 1; turn < 60; turn++) {
    assert.ok(pip.turnLength(turn, 'easy') > pip.turnLength(turn) && pip.turnLength(turn) > pip.turnLength(turn, 'hard'))
    assert.ok(pip.turnLength(turn, 'hard') >= 1500, 'a camera needs this long to see a hand change')
  }
  assert.equal(pip.SAYS_LURES.length, pip.LURES)
  for (let lure = 0; lure < pip.LURES; lure++) for (const [lang, real] of [['vi', 'PIP bảo'], ['en', 'PIP says']]) {
    const order = pip.sayOrder({ sign: 'fist', says: false, lure }, lang)
    assert.ok(order.includes(': ') && !order.startsWith(real), order)
  }
  pip.saveSaysBest(12)
  pip.saveSaysBest(4, 'hard')
  assert.deepEqual(pip.LEVELS.map(level => pip.loadSaysBest(level)), [0, 12, 4])
  assert.equal(stored.get('softlab.pip.says.v1'), '12', 'the best from before there were levels stays')
})

test('rock-paper-scissors: what PIP lets slip is true and only said at the easy level, and teaches it no habit', () => {
  for (const level of pip.LEVELS) {
    const learner = pip.createRpsLearner()
    let now = 0, slips = 0, rounds = 0
    const game = pip.createRpsGame({ clock: () => now, random: seeded(11), learner })
    let snap = game.startMatch(now, level)
    for (; rounds < 120; rounds++) {
      const { slip } = snap
      if (slip) slips++
      now += 1000
      game.submitChoice('rock', now)
      now += 5000
      snap = game.tick(now)
      assert.ok(['reveal', 'match_over'].includes(snap.phase), snap.phase)
      if (slip) assert.equal(snap.pipSign, slip)
      assert.equal(snap.slip, null)
      now += 1000
      snap = game.nextRound(now)
    }
    if (level === 'easy') {
      assert.ok(slips > 35 && slips < 85, `${slips}`)
      assert.equal(learner.exportSnapshot().totalRounds, rounds - slips)
    } else assert.equal(slips, 0)
  }
})

test('rock-paper-scissors: the harder, the more PIP wins against habits; against none no level helps', () => {
  const rate = (level, throws) => {
    let won = 0
    for (const seed of [1, 2, 3, 4, 5]) {
      const learner = pip.createRpsLearner(), random = seeded(seed * 97), hand = seeded(seed * 31 + 5)
      for (let i = 0; i < 400; i++) {
        const sign = throws(i, hand), result = pip.resolveRpsRound(sign, learner.choosePipSign(random, level))
        if (result === 'pip_win') won++
        learner.observeRound(sign, result)
      }
    }
    return won / 2000
  }
  const signs = ['rock', 'paper', 'scissors']
  const rocky = (_, hand) => (hand() < 0.7 ? 'rock' : signs[Math.floor(hand() * 3)])
  const [easy, normal, hard] = pip.LEVELS.map(level => rate(level, rocky))
  console.log(`PIP wins against a rock lover: ${[easy, normal, hard].map(r => `${Math.round(r * 100)}%`).join(', ')}`)
  assert.ok(easy < 0.4 && normal > easy + 0.1 && hard > normal + 0.03)
  for (const level of pip.LEVELS) assert.ok(Math.abs(rate(level, (_, hand) => signs[Math.floor(hand() * 3)]) - 1 / 3) < 0.05)
})

test('hide and seek: each level has its time, guesses and hints, and at the hard one PIP sneaks off once', () => {
  const at = Object.fromEntries(pip.SEEK_SPOT_IDS.map((id, i) => [id, [i, 0, 0]]))
  const store = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) }
  const play = (level, seed = 3) => {
    const game = pip.createSeekGame({ anchorOf: id => at[id], nameOf: id => [id, id], rand: seeded(seed), storage: store })
    const { spot } = game.start(0, undefined, level)
    game.tick(4000)
    return { game, spot }
  }
  for (const level of pip.LEVELS) {
    const { durationMs, maxWrong } = pip.SEEK_RULES[level]
    const { game } = play(level)
    let last
    for (let i = 1; i <= maxWrong; i++) {
      const { spot } = game.getSnapshot()
      last = game.guess(pip.SEEK_SPOT_IDS.find(id => id !== spot), 4000 + i)
    }
    assert.deepEqual([last.result.kind, last.result.reason], ['lost', 'guesses'], level)
    const late = play(level).game
    assert.equal(late.tick(4000 + durationMs - 1).snapshot.phase, 'seeking')
    const { snapshot } = late.tick(4000 + durationMs)
    assert.equal(snapshot.lossReason, 'timeout')
    for (const line of snapshot.line) assert.doesNotMatch(line, /[{}]/)
  }

  // By the second wrong guess it is gone, and never to where somebody has just looked.
  for (let seed = 1; seed < 40; seed++) {
    const { game, spot } = play('hard', seed)
    const [first, second] = pip.SEEK_SPOT_IDS.filter(id => id !== spot)
    assert.equal(game.guess(first, 5000).result.sneaked, false)
    const { snapshot, result } = game.guess(second, 6000)
    assert.ok(result.sneaked && snapshot.spot !== spot && snapshot.spot !== second)
    assert.equal(result.trend, null)
    assert.ok(pip.SEEK_LINES.sneaked.some(([vi]) => vi === snapshot.line[0]))
    const third = game.guess(pip.SEEK_SPOT_IDS.find(id => id !== snapshot.spot), 7000)
    assert.equal(third.snapshot.spot, snapshot.spot, 'only once')
    assert.equal(game.guess(snapshot.spot, 8000).result.kind, 'found')
  }
  // Left alone it goes instead of showing itself the first time, and it never tells where it is.
  const { game, spot } = play('hard')
  const events = []
  for (let t = 4000; t < 4000 + pip.SEEK_RULES.hard.durationMs; t += 200) events.push(...game.tick(t).events)
  assert.deepEqual(events.map(e => e.kind), ['sneaked', 'giveaway', 'giveaway', 'giveaway'])
  assert.notEqual(game.getSnapshot().spot, spot)
  for (const e of events) assert.ok(!e.line[0].includes(game.getSnapshot().spot))

  const best = pip.LEVELS.map(level => pip.loadSeekStats(store, level).losses)
  assert.ok(best.every(n => n > 0), 'each level keeps its own score')
})

test('a level is asked for in the request, after a game, or typed; words that only look like one are let be', async () => {
  for (const [query, command, want] of [
    ['chơi trốn tìm mức khó đi', 'pip seek', 'pip seek hard'],
    ['trốn tìm dễ thôi nha', 'pip seek', 'pip seek easy'],
    ['oẳn tù tì khó hơn đi', 'pip game', 'pip game hard'],
    ['play pip says on easy', 'pip says', 'pip says easy'],
    ['choi tron tim muc kho', 'pip seek', 'pip seek hard'],
    ['chơi trốn tìm mức vừa', 'pip seek', 'pip seek normal'],
    ['chơi trốn tìm để giải trí', 'pip seek', 'pip seek'],
    ['choi tron tim de giai tri', 'pip seek', 'pip seek'],
    ['vừa học xong, chơi trốn tìm đi', 'pip seek', 'pip seek'],
    ['hide and seek', 'pip seek', 'pip seek'],
  ]) assert.equal(pip.completeCommand(command, query), want, query)

  await Promise.all([pip.loadIntentModel(), pip.loadFollowModel()])
  // Another game named is that game, whichever PIP had on offer.
  for (const [message, offered] of [['chơi trốn tìm mức khó đi', 'pip game'], ['oẳn tù tì mức dễ', 'pip seek'], ['hide and seek on hard', 'pip game'], ['play pip says on easy', 'pip game'], ['đố tui câu khó đi', 'pip game'], ['lệnh này khó quá', 'pip seek']]) {
    assert.doesNotMatch(pip.followUp(message, [{ kind: 'offer', command: offered }])?.command ?? '', /easy|normal|hard/, message)
  }
  const after = (message, command = 'pip seek') => pip.followUp(message, [{ kind: 'done', command }])
  assert.deepEqual(after('khó hơn đi'), { kind: 'do', command: 'pip seek hard' })
  assert.deepEqual(after('khó quá'), { kind: 'do', command: 'pip seek easy' })
  assert.deepEqual(after('dễ quá à', 'pip says hard'), { kind: 'do', command: 'pip says hard' })
  assert.deepEqual(after('make it harder', 'pip game'), { kind: 'do', command: 'pip game hard' })
  for (const message of ['khó hơn nữa đi', 'dễ hơn chút đi', 'mức vừa thôi', 'cho mức khó đi', 'hard mode please', 'easier please', 'khó quá à', 'too easy', 'dễ ẹc']) {
    for (const command of ['pip game', 'pip says', 'pip seek']) assert.match(after(message, command)?.command ?? '', new RegExp(`^${command} (easy|normal|hard)$`), `${command} | ${message}`)
  }
  assert.equal(after('bài này khó quá'), null)
  assert.equal(pip.followUp('khó quá', [{ kind: 'done', command: 'pip read python 5' }]), null)

  let started = 0
  const off = pip.attachSeekRoom({ startSeek: () => { started++; return true } })
  const run = line => pip.executePipCommand(line.split(' ').slice(1), 'vi', { proposeSuggestion() {} }, 'lab')
  await run('pip seek hard')
  assert.deepEqual([started, pip.getLevel('seek')], [1, 'hard'])
  await run('pip seek')
  assert.deepEqual([started, pip.getLevel('seek')], [2, 'hard'], 'the level stays')
  await run('pip seek sieukho')
  assert.equal(started, 2)
  off()
})

test('what is said of the levels fits, in both languages', () => {
  for (const game of GAMES) for (const level of pip.LEVELS) for (const text of Object.values(pip.LEVEL_NOTES[game][level])) assert.ok(text.length <= 56, text)
})

test('broken or blocked storage is the normal level', async () => {
  const fresh = () => import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}#${Math.random()}`)
  for (const bad of ['{', 'null', '[]', '"x"', '{"seek":5,"rps":{"level":"brutal","run":"x"}}']) {
    stored.set('softlab.pip.level.v1', bad)
    const again = await fresh()
    for (const game of GAMES) assert.deepEqual([again.getLevel(game), again.offeredLevel(game)], ['normal', null], bad)
  }
  globalThis.window = { get localStorage() { throw new Error('private') } }
  const again = await fresh()
  again.setLevel('rps', 'hard')
  assert.equal(again.getLevel('rps'), 'hard', 'kept for the visit')
  globalThis.window = { localStorage }
})
