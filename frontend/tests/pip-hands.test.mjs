import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

// Resolve extensionless TypeScript relative imports natively in Node without external bundlers.
const testDir = dirname(fileURLToPath(import.meta.url))
registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && context.parentURL?.startsWith('file:')) {
      const parentDir = dirname(fileURLToPath(context.parentURL))
      const base = resolve(parentDir, specifier)
      for (const candidate of [`${base}.ts`, `${base}.tsx`, resolve(base, 'index.ts')]) {
        if (existsSync(candidate)) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true }
        }
      }
    }
    return nextResolve(specifier, context)
  },
})

const {
  classifyHandFrame,
  createHandSignTracker,
  handSignToRps,
} = await import('../src/pip/hands/handSigns.ts')

const {
  RPS_BEATS,
  RPS_SIGN_LABELS,
  RPS_STORAGE_KEY,
  createRpsGame,
  createRpsLearner,
  loadRpsLearner,
  resolveRpsRound,
  sanitizeLearnerSnapshot,
  saveRpsLearner,
} = await import('../src/pip/hands/rps.ts')

const {
  HABIT_TEASE_LINES,
  HANDS_LINE_BANK,
  createHandsDialoguePicker,
} = await import('../src/pip/hands/rpsDialogue.ts')

const {
  FRIENDLY_COOLDOWN_MS,
  POST_DRAW_GRACE_MS,
  createFriendlyHandReactor,
} = await import('../src/pip/hands/friendlyHands.ts')

const {
  attachHandsLab,
  reportHandsMoment,
  requestHandsGame,
  watchHandsMoment,
} = await import('../src/pip/hands/bridge.ts')

const {
  executePipCommand,
  resolvePipPath,
} = await import('../src/pip/commands/registry.ts').then(async reg => {
  const cmds = await import('../src/pip/commands/pipCommands.ts')
  return { ...reg, ...cmds }
})

const { FEELING_EVENTS } = await import('../src/pip/feelings/feelingsModel.ts')

// Deterministic PRNG (Mulberry32) so tests never depend on Math.random.
function makeRng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Synthetic 21-landmark hand generator in isotropic coordinates (wrist at origin, palm length ~0.20).
function buildChain(mcp, dirAngleRad, segLens, bendsDeg) {
  const pts = [mcp]
  let a = dirAngleRad
  let cur = mcp
  for (let i = 0; i < segLens.length; i++) {
    a += (bendsDeg[i] * Math.PI) / 180
    cur = { x: cur.x + Math.cos(a) * segLens[i], y: cur.y + Math.sin(a) * segLens[i] }
    pts.push(cur)
  }
  return pts
}

function makeBaseHand(pose) {
  const wrist = { x: 0, y: 0 }
  const idxMcp = { x: -0.072, y: -0.185 }
  const midMcp = { x: -0.02, y: -0.20 }
  const rngMcp = { x: 0.032, y: -0.19 }
  const pnkMcp = { x: 0.082, y: -0.165 }
  const thmCmc = { x: -0.062, y: -0.05 }
  const thmMcp = { x: -0.11, y: -0.115 }

  const up = -Math.PI / 2
  const longLens = [0.068, 0.055, 0.048]
  const pinkyLens = [0.056, 0.045, 0.040]
  const thumbLens = [0.058, 0.052]

  const curled = [0, 82, 82]
  const straight = [0, 2, 2]
  const half = [0, 42, 38]

  let thumbPts
  let indexPts
  let middlePts
  let ringPts
  let pinkyPts

  if (pose === 'rock') {
    thumbPts = [thmCmc, ...buildChain(thmMcp, -Math.PI * 0.2, thumbLens, [15, 58])]
    indexPts = buildChain(idxMcp, up - 0.05, longLens, curled)
    middlePts = buildChain(midMcp, up, longLens, curled)
    ringPts = buildChain(rngMcp, up + 0.04, longLens, curled)
    pinkyPts = buildChain(pnkMcp, up + 0.08, pinkyLens, curled)
  } else if (pose === 'paper') {
    // 4 long fingers straight and closely aligned, thumb resting close alongside index.
    thumbPts = [thmCmc, ...buildChain(thmMcp, up + 0.22, thumbLens, [10, 25])]
    indexPts = buildChain(idxMcp, up - 0.02, longLens, straight)
    middlePts = buildChain(midMcp, up, longLens, straight)
    ringPts = buildChain(rngMcp, up + 0.01, longLens, straight)
    pinkyPts = buildChain(pnkMcp, up + 0.03, pinkyLens, straight)
  } else if (pose === 'open_palm') {
    // All 5 fingers straight and visibly splayed outward.
    thumbPts = [thmCmc, ...buildChain(thmMcp, -Math.PI * 0.78, thumbLens, [0, 3])]
    indexPts = buildChain(idxMcp, up - 0.22, longLens, straight)
    middlePts = buildChain(midMcp, up - 0.03, longLens, straight)
    ringPts = buildChain(rngMcp, up + 0.14, longLens, straight)
    pinkyPts = buildChain(pnkMcp, up + 0.32, pinkyLens, straight)
  } else if (pose === 'scissors') {
    thumbPts = [thmCmc, ...buildChain(thmMcp, -Math.PI * 0.18, thumbLens, [18, 52])]
    indexPts = buildChain(idxMcp, up - 0.2, longLens, straight)
    middlePts = buildChain(midMcp, up + 0.16, longLens, straight)
    ringPts = buildChain(rngMcp, up + 0.05, longLens, curled)
    pinkyPts = buildChain(pnkMcp, up + 0.1, pinkyLens, curled)
  } else if (pose === 'thumbs_up') {
    // Fist turned sideways so the thumb extends straight upward (-y).
    const sideWrist = { x: -0.16, y: 0.02 }
    const sIdx = { x: 0.02, y: -0.06 }
    const sMid = { x: 0.04, y: -0.005 }
    const sRng = { x: 0.03, y: 0.048 }
    const sPnk = { x: 0.005, y: 0.095 }
    const sThmCmc = { x: -0.10, y: -0.04 }
    const sThmMcp = { x: -0.04, y: -0.11 }
    const right = 0
    return [
      sideWrist,
      sThmCmc,
      ...buildChain(sThmMcp, up, [0.075, 0.070], [0, 2]),
      ...buildChain(sIdx, right, longLens, [0, 88, 86]),
      ...buildChain(sMid, right, longLens, [0, 88, 86]),
      ...buildChain(sRng, right, longLens, [0, 88, 86]),
      ...buildChain(sPnk, right, pinkyLens, [0, 88, 86]),
    ]
  } else if (pose === 'thumbs_down') {
    const upHand = makeBaseHand('thumbs_up')
    return upHand.map(pt => ({ x: pt.x, y: -pt.y }))
  } else if (pose === 'half_open') {
    thumbPts = [thmCmc, ...buildChain(thmMcp, -Math.PI * 0.55, thumbLens, [22, 28])]
    indexPts = buildChain(idxMcp, up - 0.1, longLens, half)
    middlePts = buildChain(midMcp, up, longLens, half)
    ringPts = buildChain(rngMcp, up + 0.08, longLens, half)
    pinkyPts = buildChain(pnkMcp, up + 0.16, pinkyLens, half)
  } else if (pose === 'pointer') {
    thumbPts = [thmCmc, ...buildChain(thmMcp, -Math.PI * 0.25, thumbLens, [18, 48])]
    indexPts = buildChain(idxMcp, up, longLens, straight)
    middlePts = buildChain(midMcp, up, longLens, curled)
    ringPts = buildChain(rngMcp, up + 0.04, longLens, curled)
    pinkyPts = buildChain(pnkMcp, up + 0.08, pinkyLens, curled)
  } else {
    throw new Error(`Unknown pose: ${pose}`)
  }

  return [wrist, ...thumbPts, ...indexPts, ...middlePts, ...ringPts, ...pinkyPts]
}

function transformHand(points, { scale = 1, angleDeg = 0, mirror = false, tx = 0.5, ty = 0.65, noise = 0, rng = null } = {}) {
  const rad = (angleDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  return points.map(pt => {
    const mx = mirror ? -pt.x : pt.x
    const my = pt.y
    let x = (mx * cos - my * sin) * scale + tx
    let y = (mx * sin + my * cos) * scale + ty
    if (noise > 0 && rng) {
      x += (rng() * 2 - 1) * noise * scale
      y += (rng() * 2 - 1) * noise * scale
    }
    return { x, y }
  })
}

test('handSigns classifies rock, paper, scissors, thumbs_up and open_palm across sizes, mirroring, ±60 deg rotation, and noise', () => {
  const rng = makeRng(42)
  const poses = ['rock', 'paper', 'scissors', 'thumbs_up', 'open_palm']
  const scales = [0.35, 0.7, 1.0, 1.8, 3.2]
  const angles = [-60, -45, -25, 0, 25, 45, 60]

  for (const pose of poses) {
    const base = makeBaseHand(pose)
    for (const mirror of [false, true]) {
      for (const scale of scales) {
        for (const angleDeg of angles) {
          const pts = transformHand(base, { scale, angleDeg, mirror, noise: 0.004, rng })
          const res = classifyHandFrame(pts)
          assert.equal(
            res.sign,
            pose,
            `Expected ${pose} (mirror=${mirror}, scale=${scale}, angle=${angleDeg}), got ${res.sign} (conf=${res.confidence.toFixed(2)})`,
          )
          assert.ok(res.confidence >= 0.6, `Low confidence ${res.confidence} for ${pose}`)
        }
      }
    }
  }

  // RPS mapping accepts both flat paper and splayed open palm as paper.
  assert.equal(handSignToRps('rock'), 'rock')
  assert.equal(handSignToRps('paper'), 'paper')
  assert.equal(handSignToRps('open_palm'), 'paper')
  assert.equal(handSignToRps('scissors'), 'scissors')
  assert.equal(handSignToRps('thumbs_up'), null)
  assert.equal(handSignToRps('waving'), null)
  assert.equal(handSignToRps('none'), null)
})

test('handSigns stays unsure on half-open hands, pointers, thumbs-down, low score, and malformed landmarks', () => {
  for (const mirror of [false, true]) {
    for (const angleDeg of [-45, 0, 45]) {
      const half = transformHand(makeBaseHand('half_open'), { mirror, angleDeg })
      assert.equal(classifyHandFrame(half).sign, 'none')

      const pointer = transformHand(makeBaseHand('pointer'), { mirror, angleDeg })
      assert.equal(classifyHandFrame(pointer).sign, 'none')

      const down = transformHand(makeBaseHand('thumbs_down'), { mirror, angleDeg })
      assert.notEqual(classifyHandFrame(down).sign, 'thumbs_up')
    }
  }

  const rock = transformHand(makeBaseHand('rock'))
  assert.equal(classifyHandFrame(rock, { handScore: 0.3 }).sign, 'none')
  assert.equal(classifyHandFrame(rock.slice(0, 10)).sign, 'none')
  assert.equal(classifyHandFrame(rock.map(() => ({ x: 0.5, y: 0.5 }))).sign, 'none')

  // Existing repo fixtures: count0 is rock, count5 is open_palm, count2/count3 stay non-RPS/unsure.
  const fixtures = JSON.parse(readFileSync(resolve(testDir, 'hand-fixtures.json'), 'utf8'))
  const toPts = arr => arr.map(([x, y]) => ({ x, y }))
  assert.equal(classifyHandFrame(toPts(fixtures.count0)).sign, 'rock')
  assert.equal(classifyHandFrame(toPts(fixtures.count5)).sign, 'open_palm')
  assert.equal(classifyHandFrame(toPts(fixtures.count2)).sign, 'none')
  assert.equal(classifyHandFrame(toPts(fixtures.count3)).sign, 'none')
})

test('HandSignTracker requires steadiness over several frames and detects side-to-side waving across mirror, scale, and tilt', () => {
  const tracker = createHandSignTracker({ steadyFrames: 4 })
  const scissors = transformHand(makeBaseHand('scissors'))

  // First 3 frames build streak without prematurely firing.
  for (let i = 0; i < 3; i++) {
    const s = tracker.observe(scissors, 1000 + i * 40)
    assert.equal(s.sign, 'none')
    assert.equal(s.rawSign, 'scissors')
    assert.equal(s.steadyFrames, i + 1)
  }
  // 4th steady frame counts.
  const steady = tracker.observe(scissors, 1120)
  assert.equal(steady.sign, 'scissors')
  assert.ok(steady.confidence >= 0.7)

  // Waving: open palm sweeping side-to-side over ~900 ms, even tilted 45 deg and mirrored.
  for (const cfg of [
    { mirror: false, angleDeg: 0, scale: 1 },
    { mirror: true, angleDeg: 45, scale: 0.6 },
    { mirror: false, angleDeg: -45, scale: 1.5 },
  ]) {
    const wTracker = createHandSignTracker()
    const rad = (cfg.angleDeg * Math.PI) / 180
    // Lateral direction perpendicular to tilted palm-up vector (-sin, -cos) -> (cos, -sin).
    const latX = Math.cos(rad)
    const latY = Math.sin(rad)
    const basePalm = makeBaseHand('open_palm')
    let sawWave = false
    for (let i = 0; i < 24; i++) {
      const t = 2000 + i * 40
      const swing = Math.sin((i / 24) * Math.PI * 4) * 0.14 * cfg.scale
      const pts = transformHand(basePalm, {
        ...cfg,
        tx: 0.5 + latX * swing,
        ty: 0.6 + latY * swing,
      })
      const snap = wTracker.observe(pts, t)
      if (snap.sign === 'waving') {
        sawWave = true
        assert.ok(snap.confidence >= 0.68)
      }
    }
    assert.equal(sawWave, true, `Expected waving for ${JSON.stringify(cfg)}`)
  }

  // Vertical bobbing or steady palm with tiny jitter must NOT trigger waving.
  const bobTracker = createHandSignTracker()
  const basePalm = makeBaseHand('open_palm')
  for (let i = 0; i < 24; i++) {
    const bob = Math.sin((i / 24) * Math.PI * 4) * 0.14
    const pts = transformHand(basePalm, { tx: 0.5, ty: 0.6 + bob })
    assert.notEqual(bobTracker.observe(pts, 5000 + i * 40).sign, 'waving')
  }
})

test('RPS state machine runs countdown, 700ms steadiest-sign window, friendly retry, best-of-5, and rematch', () => {
  let now = 10_000
  const game = createRpsGame({
    clock: () => now,
    random: makeRng(7),
    config: { bestOf: 5, beatMs: 500, windowMs: 700, settleMs: 0, holdMs: 5000, revealMs: 1500 },
  })

  // Countdown beats 0, 1, 2 ("Oẳn…", "Tù…", "Tì!").
  assert.equal(RPS_BEATS.vi.length, 3)
  assert.equal(RPS_BEATS.en.length, 3)

  let snap = game.startMatch()
  assert.equal(snap.phase, 'countdown')
  assert.equal(snap.beat, 0)
  assert.equal(snap.pipSign, null)
  assert.equal(snap.commitment?.locked, true)

  now += 500
  assert.equal(game.tick().beat, 1)
  now += 500
  snap = game.tick()
  assert.equal(snap.beat, 2)
  assert.equal(snap.phase, 'window')
  assert.equal(snap.windowRemainingMs, 700)
  assert.ok(snap.pipSign, 'PIP throws on the last beat, not after the player')
  assert.equal(snap.playerSign, null)

  // Nothing seen in window -> friendly retry, not a loss, learner not updated.
  now += 700
  snap = game.tick()
  assert.equal(snap.phase, 'reveal')
  assert.equal(snap.outcome, 'retry')
  assert.equal(snap.pipScore, 0)
  assert.equal(snap.playerScore, 0)
  assert.equal(game.learner.exportSnapshot().totalRounds, 0)

  // Next round: mixed frames inside the 700 ms window -> steadiest sign wins.
  now += 2000
  snap = game.tick()
  assert.equal(snap.phase, 'countdown')
  now += 1000 // enter window
  game.tick()
  game.observeHand('rock', 0.9, now + 50)
  game.observeHand('rock', 0.9, now + 100)
  game.observeHand('open_palm', 0.85, now + 200)
  game.observeHand('open_palm', 0.88, now + 260)
  game.observeHand('open_palm', 0.86, now + 320)
  game.observeHand('open_palm', 0.90, now + 380)
  now += 700
  snap = game.tick()
  assert.equal(snap.playerSign, 'paper')
  assert.ok(snap.pipSign === 'rock' || snap.pipSign === 'paper' || snap.pipSign === 'scissors')
  assert.equal(snap.outcome, resolveRpsRound('paper', snap.pipSign))

  // Finish best-of-5 match via keyboard/button submitChoice, then quick rematch.
  let safety = 0
  while (snap.phase !== 'match_over' && safety++ < 40) {
    now += 400
    game.submitChoice(['rock', 'paper', 'scissors'][safety % 3], now)
    now += 1500
    snap = game.tick(now)
  }
  assert.equal(snap.phase, 'match_over')
  assert.ok(snap.pipScore === 3 || snap.playerScore === 3)
  assert.equal(snap.matchWinner, snap.pipScore === 3 ? 'pip' : 'player')

  const rematched = game.rematch(now + 200)
  assert.equal(rematched.phase, 'countdown')
  assert.equal(rematched.pipScore, 0)
  assert.equal(rematched.playerScore, 0)
  assert.equal(rematched.round, 1)
})

test('PIP commits to its choice BEFORE the capture window opens and never changes it based on the player hand', () => {
  const seed = 20261230
  const scenarios = ['rock', 'paper', 'scissors', 'manual_scissors']
  const revealedPipSigns = []

  for (const scenario of scenarios) {
    let now = 5000
    const learner = createRpsLearner()
    // Pre-seed some history so the learner is actively predicting (not just uniform).
    for (let i = 0; i < 6; i++) learner.observeRound('rock', 'pip_win')

    const game = createRpsGame({
      clock: () => now,
      random: makeRng(seed),
      learner,
      config: { beatMs: 400, windowMs: 700, settleMs: 0, holdMs: 5000 },
    })

    const startSnap = game.startMatch(now)
    assert.equal(startSnap.commitment?.locked, true)
    assert.ok(startSnap.commitment.committedAt < startSnap.commitment.windowOpensAt)
    assert.equal(startSnap.pipSign, null)

    if (scenario === 'manual_scissors') {
      game.submitChoice('scissors', now + 200)
      const done = game.tick(now + 1200)
      revealedPipSigns.push(done.pipSign)
    } else {
      now += 800 // window opens
      game.tick(now)
      for (let f = 0; f < 5; f++) {
        game.observeHand(scenario, 0.92, now + f * 60)
      }
      now += 700
      const done = game.tick(now)
      revealedPipSigns.push(done.pipSign)
    }
  }

  // Every scenario must face the exact same pre-committed PIP throw.
  assert.equal(new Set(revealedPipSigns).size, 1, `PIP changed choice across scenarios: ${revealedPipSigns.join(', ')}`)
})

test('Online learner starts uniform, beats habitual players clearly above 1/3 while staying beatable, and scores ~1/3 vs random', () => {
  const ROUNDS = 400
  const fresh = createRpsLearner()
  const prior = fresh.predictPlayer()
  for (const p of prior) assert.ok(Math.abs(p - 1 / 3) < 1e-9)

  function simulate(strategy, seed) {
    const rngPlayer = makeRng(seed)
    const rngPip = makeRng(seed + 999)
    const learner = createRpsLearner()
    let pipWins = 0
    let playerWins = 0
    let prevPlayer = null
    let prevResult = null

    for (let i = 0; i < ROUNDS; i++) {
      const pip = learner.choosePipSign(rngPip)
      const player = strategy(i, prevPlayer, prevResult, rngPlayer)
      const result = resolveRpsRound(player, pip)
      if (result === 'pip_win') pipWins++
      else if (result === 'player_win') playerWins++
      learner.observeRound(player, result)
      if ((i + 1) % 5 === 0) learner.recordMatchComplete()
      prevPlayer = player
      prevResult = result
    }
    return {
      pipRate: pipWins / ROUNDS,
      playerRate: playerWins / ROUNDS,
      habit: learner.detectHabit(),
    }
  }

  const uniform = simulate((_i, _p, _r, rng) => ['rock', 'paper', 'scissors'][Math.floor(rng() * 3)], 101)
  const rockHeavy = simulate((_i, _p, _r, rng) => (rng() < 0.78 ? 'rock' : rng() < 0.5 ? 'paper' : 'scissors'), 202)
  const cycler = simulate(i => ['rock', 'paper', 'scissors'][i % 3], 303)
  const winStayLoseShift = simulate((i, prev, res, rng) => {
    if (!prev || !res) return 'rock'
    if (res === 'player_win') return prev
    if (res === 'pip_win') return prev === 'rock' ? 'paper' : prev === 'paper' ? 'scissors' : 'rock'
    return ['rock', 'paper', 'scissors'][Math.floor(rng() * 3)]
  }, 404)
  const order2Pattern = simulate(i => ['rock', 'rock', 'paper'][i % 3], 505)

  // Against uniform random play: around 1/3 win rate, and no fabricated habit.
  assert.ok(uniform.pipRate >= 0.26 && uniform.pipRate <= 0.41, `Uniform pipRate=${uniform.pipRate}`)
  assert.equal(uniform.habit, null, `Unexpected habit on uniform player: ${JSON.stringify(uniform.habit)}`)

  // Against habitual players: clearly above 1/3, still beatable (< 0.90).
  assert.ok(rockHeavy.pipRate >= 0.55 && rockHeavy.pipRate < 0.90, `Rock-heavy pipRate=${rockHeavy.pipRate}`)
  assert.equal(rockHeavy.habit?.kind, 'favorite_rock')

  assert.ok(cycler.pipRate >= 0.55 && cycler.pipRate < 0.90, `Cycler pipRate=${cycler.pipRate}`)
  assert.equal(cycler.habit?.kind, 'cycle_rps')

  assert.ok(winStayLoseShift.pipRate >= 0.50 && winStayLoseShift.pipRate < 0.90, `WSLS pipRate=${winStayLoseShift.pipRate}`)
  assert.ok(winStayLoseShift.habit !== null)

  assert.ok(order2Pattern.pipRate >= 0.50 && order2Pattern.pipRate < 0.90, `Order-2 pipRate=${order2Pattern.pipRate}`)
})

test('Learner storage validates untrusted data, clamps bounds, preserves older fields, and survives full/missing storage', () => {
  const mem = new Map()
  const storage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  }

  const learner = createRpsLearner()
  for (let i = 0; i < 10; i++) learner.observeRound('scissors', 'pip_win')
  learner.recordMatchComplete()
  assert.equal(saveRpsLearner(learner, storage), true)

  const raw = mem.get(RPS_STORAGE_KEY)
  assert.ok(typeof raw === 'string' && raw.length < 1500)
  // No typed text, images, or landmark arrays in storage.
  assert.ok(!raw.includes('landmarks') && !raw.includes('data:image'))

  const reloaded = loadRpsLearner(storage)
  assert.deepEqual(reloaded.exportSnapshot(), learner.exportSnapshot())

  // Older/partial version payload keeps valid fields without losing saved progress.
  const partial = sanitizeLearnerSnapshot({ version: 1, totalRounds: 15, unigram: [9, 3, 3] })
  assert.ok(partial !== null)
  assert.equal(partial.totalRounds, 15)
  assert.deepEqual(partial.unigram, [9, 3, 3])
  assert.equal(partial.order2.length, 9)

  // Extreme/corrupt values are clamped or safely rejected.
  const clamped = sanitizeLearnerSnapshot({ version: 1, totalRounds: 999_999_999, unigram: [5000, 2, 1], weights: [999, -5, 1, 1] })
  assert.ok(clamped !== null)
  assert.equal(clamped.totalRounds, 100_000)
  assert.equal(clamped.unigram[0], 100)
  assert.equal(clamped.weights[0], 8)
  assert.equal(clamped.weights[1], 0.1)

  assert.equal(sanitizeLearnerSnapshot(null), null)
  assert.equal(sanitizeLearnerSnapshot([]), null)
  assert.equal(sanitizeLearnerSnapshot({ randomKey: 'typed text' }), null)
  assert.equal(sanitizeLearnerSnapshot({ version: 0, unigram: [1, 1, 1] }), null)

  // Corrupt JSON, oversized payload, missing storage, and throwing quota storage never throw.
  mem.set(RPS_STORAGE_KEY, '{not-json')
  assert.equal(loadRpsLearner(storage).exportSnapshot().totalRounds, 0)
  mem.set(RPS_STORAGE_KEY, 'x'.repeat(5000))
  assert.equal(loadRpsLearner(storage).exportSnapshot().totalRounds, 0)

  const throwingStorage = {
    getItem() { throw new Error('SecurityError') },
    setItem() { throw new Error('QuotaExceededError') },
  }
  assert.equal(loadRpsLearner(throwingStorage).exportSnapshot().totalRounds, 0)
  assert.equal(saveRpsLearner(learner, throwingStorage), false)
  assert.equal(loadRpsLearner(null).exportSnapshot().totalRounds, 0)
  assert.equal(saveRpsLearner(learner, null), false)
})

test('CLI commands pip game, pip rps, pip oan tu ti, pip oẳn tù tì work in both languages inside and outside the lab', () => {
  const aliases = [
    ['game'],
    ['rps'],
    ['oan', 'tu', 'ti'],
    ['oẳn', 'tù', 'tì'],
  ]

  for (const words of aliases) {
    assert.equal(resolvePipPath(words)?.command.action, 'game')
  }

  const fakePip = { snapshot: { modelVersion: 'linucb-v1.0', sampleCount: 0, meanReward: 0 }, proposeSuggestion: () => {} }

  // At the Terminal: tells the visitor how to get there (never errors).
  for (const lang of ['vi', 'en']) {
    for (const words of aliases) {
      const out = executePipCommand(words, lang, fakePip)
      assert.equal(out.length, 1)
      assert.notEqual(out[0].tone, 'error')
      assert.match(out[0].text, /join lab/i)
    }
  }

  // Inside the lab: opens camera workspace at the game.
  let openCalls = 0
  const detach = attachHandsLab({ openGame: () => { openCalls++; return true } })
  try {
    assert.equal(requestHandsGame('rps'), true)
    for (const lang of ['vi', 'en']) {
      for (const words of aliases) {
        const out = executePipCommand(words, lang, fakePip, 'lab')
        assert.equal(out[0].tone, 'sage')
        assert.match(out[0].text, /1 2 3/)
      }
    }
    assert.equal(openCalls, 1 + aliases.length * 2)
  } finally {
    detach()
  }

  // Unavailable workspace handled gracefully.
  const detachOff = attachHandsLab({ openGame: () => false })
  try {
    assert.equal(requestHandsGame('rps'), false)
    assert.equal(executePipCommand(['game'], 'en', fakePip, 'lab')[0].tone, 'muted')
    assert.equal(executePipCommand(['rps'], 'vi', fakePip, 'lab')[0].tone, 'muted')
  } finally {
    detachOff()
  }
})

test('Dialogue bank has >= 12 distinct lines per outcome and language, follows feelings, avoids recent repeats, and preserves fixed feelings events', () => {
  // Feelings event list stays completely unchanged (41 fixed events).
  assert.equal(FEELING_EVENTS.length, 41)
  assert.ok(FEELING_EVENTS.includes('prop_play'))
  assert.ok(FEELING_EVENTS.includes('say_greeting'))
  assert.ok(FEELING_EVENTS.includes('say_praise'))

  for (const [outcome, lines] of Object.entries(HANDS_LINE_BANK)) {
    assert.ok(lines.length >= 12, `${outcome} has only ${lines.length} lines`)
    const viSet = new Set(lines.map(l => l.vi.trim()))
    const enSet = new Set(lines.map(l => l.en.trim()))
    assert.equal(viSet.size, lines.length, `Duplicate VI lines in ${outcome}`)
    assert.equal(enSet.size, lines.length, `Duplicate EN lines in ${outcome}`)
    for (const entry of lines) {
      assert.ok(entry.vi.length >= 10 && entry.en.length >= 10)
    }
  }

  for (const sign of ['rock', 'paper', 'scissors']) {
    assert.ok(RPS_SIGN_LABELS[sign].vi.length > 0 && RPS_SIGN_LABELS[sign].en.length > 0)
  }
  for (const habit of Object.values(HABIT_TEASE_LINES)) {
    assert.ok(habit.vi.length > 10 && habit.en.length > 10)
  }

  // Mood alignment: sulky PIP is a sore loser, happy PIP is glad for the visitor.
  const sulkyFeelings = {
    p: { happy: 0.05, sad: 0.08, sulky: 0.72, excited: 0.03, shy: 0.05, sleepy: 0.07 },
    valence: -0.45,
    arousal: 0.6,
    top: 'sulky',
    second: 'sad',
  }
  const happyFeelings = {
    p: { happy: 0.76, sad: 0.03, sulky: 0.02, excited: 0.12, shy: 0.04, sleepy: 0.03 },
    valence: 0.7,
    arousal: 0.62,
    top: 'happy',
    second: 'excited',
  }

  const picker = createHandsDialoguePicker()
  const sulkyLoss = picker.pick('player_win', 'en', sulkyFeelings, () => 0)
  assert.equal(sulkyLoss.face, 'sulky')
  assert.equal(sulkyLoss.move, 'hmph')

  const happyLoss = picker.pick('player_win', 'vi', happyFeelings, () => 0)
  assert.equal(happyLoss.face, 'happy')
  assert.equal(happyLoss.move, 'wiggle')

  // No repeat among the last 8 picks.
  const freshPicker = createHandsDialoguePicker()
  const rng = makeRng(1234)
  const seen = []
  for (let i = 0; i < 8; i++) {
    const picked = freshPicker.pick('pip_win', 'en', happyFeelings, rng)
    assert.ok(!seen.includes(picked.lineId), `Repeated recent line ${picked.lineId}`)
    seen.push(picked.lineId)
  }

  // Bridge moments fire cleanly and unsubscribe cleanly.
  const moments = []
  const unsub = watchHandsMoment(m => moments.push(m))
  reportHandsMoment({ kind: 'wave' })
  reportHandsMoment({ kind: 'thumbs_up' })
  reportHandsMoment({ kind: 'match_played', winner: 'pip' })
  unsub()
  reportHandsMoment({ kind: 'wave' })
  assert.equal(moments.length, 3)
})

test('Friendly outside-game reactions respect 20s cooldown per sign and never fire while drawing or playing', () => {
  const reactor = createFriendlyHandReactor()

  // Suppressed while drawing and during post-draw grace period.
  assert.equal(reactor.observe({ sign: 'waving', confidence: 0.9, isDrawing: true, inGame: false, nowMs: 1000 }), null)
  assert.equal(
    reactor.observe({ sign: 'waving', confidence: 0.9, isDrawing: false, inGame: false, nowMs: 1000 + POST_DRAW_GRACE_MS - 10 }),
    null,
  )

  // Suppressed during a game.
  assert.equal(reactor.observe({ sign: 'thumbs_up', confidence: 0.9, isDrawing: false, inGame: true, nowMs: 5000 }), null)

  // Wave fires outside game, then cools down for 20 s; thumbs-up has its own independent cooldown.
  const w1 = reactor.observe({ sign: 'waving', confidence: 0.85, isDrawing: false, inGame: false, nowMs: 10_000 })
  assert.equal(w1?.kind, 'wave')
  assert.equal(
    reactor.observe({ sign: 'waving', confidence: 0.9, isDrawing: false, inGame: false, nowMs: 10_000 + FRIENDLY_COOLDOWN_MS - 1 }),
    null,
  )
  const t1 = reactor.observe({ sign: 'thumbs_up', confidence: 0.88, isDrawing: false, inGame: false, nowMs: 12_000 })
  assert.equal(t1?.kind, 'thumbs_up')
  assert.equal(
    reactor.observe({ sign: 'thumbs_up', confidence: 0.88, isDrawing: false, inGame: false, nowMs: 12_000 + FRIENDLY_COOLDOWN_MS - 1 }),
    null,
  )

  // After 20 s cooldown expires, each can fire again.
  assert.equal(
    reactor.observe({ sign: 'waving', confidence: 0.85, isDrawing: false, inGame: false, nowMs: 10_000 + FRIENDLY_COOLDOWN_MS })?.kind,
    'wave',
  )
  assert.equal(
    reactor.observe({ sign: 'thumbs_up', confidence: 0.88, isDrawing: false, inGame: false, nowMs: 12_000 + FRIENDLY_COOLDOWN_MS })?.kind,
    'thumbs_up',
  )
})

test('Zero work when idle/no camera and low measured per-frame classifier cost', () => {
  // Structural verification: camera pipeline gates tracking on expanded && stream && videoPlaying,
  // and the game and the studio's friendly watcher only register a hand listener while camera is live and tracking is enabled.
  const pipelineSrc = readFileSync(resolve(testDir, '../src/room3d/lab/useVisionPipeline.ts'), 'utf8')
  assert.match(pipelineSrc, /if \(!expanded \|\| !stream \|\| !videoPlaying \|\| !video\)/)
  const read = file => readFileSync(resolve(testDir, '../src/pip/game', file), 'utf8')
  const gameSrc = read('RpsGame.tsx'), cameraSrc = read('GameCamera.tsx')
  for (const src of [cameraSrc, read('FriendlyHands.tsx')]) assert.match(src, /if \(!live \|\| !settings\.tracking\) return/)
  assert.match(gameSrc, /const timedPhase = snap\.phase === 'countdown' \|\| snap\.phase === 'window' \|\| snap\.phase === 'reveal'/)
  // Camera consent: the games start the webcam only from its button.
  for (const src of [gameSrc, read('SaysGame.tsx'), read('PipGame.tsx')]) assert.doesNotMatch(src, /webcam/)
  assert.equal(cameraSrc.match(/webcam\.start\(/g)?.length, 1)
  assert.match(cameraSrc, /onClick=\{\(\) => void webcam\.start\(\)\}/)

  // Measure per-frame cost of HandSignTracker.observe across 5,000 frames.
  const tracker = createHandSignTracker()
  const samples = ['rock', 'paper', 'scissors', 'thumbs_up', 'open_palm'].map(p => transformHand(makeBaseHand(p)))
  const N = 5000
  const start = performance.now()
  for (let i = 0; i < N; i++) {
    tracker.observe(samples[i % samples.length], 1000 + i * 33)
  }
  const elapsedMs = performance.now() - start
  const usPerFrame = (elapsedMs * 1000) / N
  assert.ok(usPerFrame < 250, `HandSignTracker too slow: ${usPerFrame.toFixed(1)} us/frame`)
})

test('PIP counts every round: a sign picked early waits for the last beat and can still be changed', () => {
  let now = 0
  const game = createRpsGame({ clock: () => now, random: () => 0.5, config: { beatMs: 800 } })
  // From a standstill a press starts the count, and plays only at its end.
  let snap = game.submitChoice('rock')
  assert.equal(snap.phase, 'countdown')
  assert.equal(snap.chosenSign, 'rock')
  assert.equal(snap.pipSign, null)
  now = 1500
  assert.equal(game.submitChoice('paper').chosenSign, 'paper')
  now = 1599
  assert.equal(game.tick().pipSign, null)
  // On the last beat both are out at once, and neither changes any more.
  now = 1600
  snap = game.tick()
  assert.equal(snap.beat, 2)
  assert.equal(snap.chosenSign, 'paper')
  const pips = snap.pipSign
  assert.ok(pips)
  assert.equal(game.submitChoice('rock').chosenSign, 'paper')
  now = 2400
  snap = game.tick()
  assert.equal(snap.pipSign, pips)
  assert.equal(snap.playerSign, 'paper')
  assert.equal(snap.chosenSign, null)
  // The next round, too, is counted from the first beat.
  now += 1000
  snap = game.submitChoice('scissors')
  assert.equal(snap.phase, 'countdown')
  assert.equal(snap.beat, 0)
  now += 2400
  assert.equal(game.tick().playerSign, 'scissors')
})

test('a hand is read only once it has settled and holds its sign: the fist of the count is not taken for rock', () => {
  let now = 0
  const game = createRpsGame({ clock: () => now, random: () => 0.5, config: { beatMs: 800, windowMs: 3000, settleMs: 350, holdMs: 700 } })
  game.startMatch()
  let snap
  const show = (sign, until) => { for (; now < until; now += 33) snap = game.observeHand(sign, 0.9, now) }
  show('rock', 1600 + 800) // still a fist well after the last beat
  assert.equal(snap.phase, 'window')
  const pips = snap.pipSign
  assert.ok(pips, 'PIP has long thrown')
  show('scissors', 1600 + 1400)
  assert.equal(snap.phase, 'window')
  assert.equal(snap.seenSign, 'scissors')
  show('scissors', 1600 + 1600)
  assert.notEqual(snap.phase, 'window')
  assert.equal(snap.playerSign, 'scissors')
  assert.equal(snap.pipSign, pips)
})

test('ten seconds without a throw pause the game, with or without a camera, and the score stands', () => {
  for (const camera of [true, false]) {
    let now = 0
    const game = createRpsGame({ clock: () => now, random: () => 0.5 })
    game.setCamera(camera)
    game.startMatch()
    game.submitChoice('rock')
    now = 2550
    const before = game.tick()
    assert.equal(before.phase, 'reveal')
    game.nextRound()
    const throwAt = now + 1700
    while (now < throwAt + 9900) { now += 50; assert.notEqual(game.tick().phase, 'paused') }
    if (!camera) assert.equal(game.getSnapshot().pipSign, null, 'shown before the press it would be a free answer')
    now += 150
    let snap = game.tick()
    assert.equal(snap.phase, 'paused')
    assert.equal(game.isTimed(), false)
    assert.equal(snap.pipSign, null)
    assert.deepEqual([snap.pipScore, snap.playerScore], [before.pipScore, before.playerScore])
    now += 600_000
    assert.equal(game.tick().phase, 'paused')
    // Goes on by a hand held up, or by a press, and is counted from the first beat.
    if (camera) {
      assert.equal(game.observeHand('unsure', 0.9, now).phase, 'paused')
      assert.equal(game.observeHand('paper', 0.9, now += 50).phase, 'paused')
      snap = game.observeHand('paper', 0.9, now += 750)
    } else snap = game.submitChoice('paper')
    assert.equal(snap.phase, 'countdown')
    assert.equal(snap.beat, 0)
    assert.deepEqual([snap.pipScore, snap.playerScore], [before.pipScore, before.playerScore])
  }
})

test('a double press is one choice', () => {
  let now = 0
  const game = createRpsGame({ clock: () => now, random: () => 0.5 })
  game.setCamera(false)
  game.startMatch()
  now = 3000
  assert.equal(game.tick().phase, 'window')
  const { round, outcome } = game.submitChoice('rock')
  assert.notEqual(outcome, 'retry')
  now += 100
  assert.equal(game.submitChoice('rock').round, round)
  now += 60_000
  assert.equal(game.tick().round, round, 'without a camera the next round waits to be asked')
})

test('PIP asks for a game after a look around, not on and on, waits after a "later", and wants a rematch', async () => {
  const { outputFiles } = await build({ entryPoints: [resolve(testDir, '../src/pip/room/invite.ts')], bundle: true, write: false, format: 'esm', platform: 'node', loader: { '.json': 'json' } })
  const { GameInviter, macbookInviter } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`)
  const min = 60_000
  const pip = new GameInviter(() => 0)
  assert.equal(pip.due(0), false)
  pip.arrive(0)
  assert.equal(pip.due(10_000), false)
  assert.equal(pip.due(90_000), true)
  const first = pip.line('vi')
  pip.asked(60_000)
  assert.equal(pip.due(2 * min), false)
  assert.equal(pip.due(5 * min), true)
  assert.notEqual(pip.line('vi'), first)
  pip.asked(5 * min)
  pip.later(5 * min)
  assert.equal(pip.due(19 * min), false)
  pip.asked(20 * min)
  assert.equal(pip.due(500 * min), false, 'three times unanswered is enough')
  pip.finished(500 * min, 'pip')
  assert.equal(pip.due(505 * min), false)
  assert.equal(pip.due(508 * min), true)
  assert.match(pip.line('en'), /last time|trophy/)

  // It asks for its other games too, wants a rematch of the one just played, and dares them with their best.
  const best = { says: 0, seek: 0 }
  let roll = 0
  const any = new GameInviter(() => roll, () => best)
  const asked = new Set()
  for (const [at, game] of [[0, 'rps'], [0.4, 'says'], [0.9, 'seek']]) {
    roll = at
    asked.add(any.line('vi'))
    assert.equal(any.game, game)
  }
  assert.equal(asked.size, 3)
  any.finished(0, 'player', 'seek')
  roll = 0
  any.line('en')
  assert.equal(any.game, 'seek', 'a rematch is of the same game')
  const again = new GameInviter(() => roll, () => ({ says: 17, seek: 2 }))
  roll = 0.5
  const said = new Set(Array.from({ length: 200 }, (_, i) => { roll = [0.5, 0.99][i % 2]; return again.line('en') }))
  assert.ok([...said].some(line => line.includes('found me in 2')))
  for (const line of said) assert.doesNotMatch(line, /\{n\}/)

  // The MacBook comes first, and once it has been opened PIP has nothing more to ask.
  macbookInviter.arrive(0)
  assert.equal(macbookInviter.due(30_000), true)
  assert.match(macbookInviter.line('vi'), /MacBook/)
  macbookInviter.done()
  assert.equal(macbookInviter.due(500 * min), false)
})
