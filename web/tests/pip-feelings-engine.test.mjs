import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/autonomy/emotionEngine';
      export * from './src/pip/autonomy/internalState';
      export * from './src/pip/feelings/feelingsModel';
      export * from './src/pip/feelings/reasons';
      export * from './src/pip/ml/banditModel';
      export * from './src/pip/ml/storage';
      export * from './src/pip/tutor/intentClassifier';
      export * from './src/pip/tutor/errorCorrector';
      export * from './src/pip/tutor/tutorEngine';
      export * from './src/pip/commands/pipCommands';
      export { isUnfeltPipCommand } from './src/pip/commands/registry';
      export * from './src/pip/animation/stateMachine';
      export { IGNORED_INTERVAL_MS, shouldRecordIgnored } from './src/pip/provider/usePipAutonomy';
      export { softlabCore } from './src/core/index';
      export { musicEngine } from './src/rooms/node_01/vision/workspaces/musicEngine';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'esm',
  splitting: false,
})

const mod = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))
const {
  PipEmotionEngine,
  PIP_MOOD_IDS,
  PIP_3D_EMOTION_IDS,
  FEELING_EVENTS,
  FEELING_EMOTIONS,
  FEELINGS_RESTORE_MAX_AGE_MS,
  createFeelings,
  PipInternalStateController,
  PipBanditModel,
  createMemoryStorage,
  loadIntentModel,
  analyzeAndCorrectCommand,
  PipTutorEngine,
  alignReplyAnimation,
  smallTalkToActivityKind,
  reasonFor,
  executePipCommand,
  isUnfeltPipCommand,
  PipAnimationStateMachine,
  IGNORED_INTERVAL_MS,
  shouldRecordIgnored,
  softlabCore,
  musicEngine,
} = mod

const modelWeights = JSON.parse(readFileSync(new URL('../src/pip/feelings/model.json', import.meta.url), 'utf8'))

const ALLOWED_MOOD_FOR_3D = {
  sleepy: ['tired'],
  sad: ['bored'],
  sulky: ['bored'],
  happy: ['happy', 'curious'],
  excited: ['happy', 'curious'],
  shy: ['happy', 'curious'],
}

function assertCoherentState(state, label) {
  assert.ok(state.feelings, `${label}: feelings must be present`)
  assert.ok(state.emotion3d, `${label}: emotion3d must be present`)
  assert.ok(PIP_MOOD_IDS.includes(state.mood), `${label}: valid 2D mood`)
  assert.ok(PIP_3D_EMOTION_IDS.includes(state.emotion3d.emotion), `${label}: valid 3D emotion`)

  const allowed = ALLOWED_MOOD_FOR_3D[state.emotion3d.emotion]
  assert.ok(
    allowed.includes(state.mood),
    `${label}: 2D mood '${state.mood}' contradicts 3D emotion '${state.emotion3d.emotion}'`,
  )

  let sum = 0
  for (const emo of FEELING_EMOTIONS) {
    const p = state.feelings.p[emo]
    assert.ok(Number.isFinite(p) && p >= 0 && p <= 1, `${label}: feelings.p[${emo}] out of range: ${p}`)
    sum += p
  }
  assert.ok(Math.abs(sum - 1) < 1e-4, `${label}: feelings.p sum ${sum} != 1`)
  assert.ok(state.feelings.valence >= -1 && state.feelings.valence <= 1)
  assert.ok(state.feelings.arousal >= 0 && state.feelings.arousal <= 1)

  assert.ok(state.intensity >= 0 && state.intensity <= 1, `${label}: intensity in [0,1]`)
  assert.equal(state.intensity, state.scores[state.mood], `${label}: intensity matches scores[mood]`)
  for (const id of PIP_MOOD_IDS) {
    const s = state.scores[id]
    assert.ok(Number.isFinite(s) && s >= 0 && s <= 1, `${label}: scores[${id}] in [0,1]`)
    assert.ok(
      state.scores[state.mood] >= s,
      `${label}: scores[${state.mood}]=${state.scores[state.mood]} < scores[${id}]=${s}`,
    )
  }

  assert.ok(state.reason.vi.length > 0 && state.reason.vi.length <= 90, `${label}: vi reason length`)
  assert.ok(state.reason.en.length > 0 && state.reason.en.length <= 90, `${label}: en reason length`)
  assert.ok(state.emotion3d.reason.vi.length > 0 && state.emotion3d.reason.vi.length <= 90)
  assert.ok(state.emotion3d.reason.en.length > 0 && state.emotion3d.reason.en.length <= 90)
}

test('events reach the feelings network once each, prop_play lamp maps to prop_lamp, tick/mischief are no-ops, and hover is throttled to 20s', () => {
  const t0 = 1_700_000_000_000
  const hour = 14
  const engine = new PipEmotionEngine(t0, { hourOf: () => hour })
  const ref = createFeelings(modelWeights)
  const internal = new PipInternalStateController({ energy: 0.8, familiarity: 0.4 }).getState()

  // Step a sequence including prop_play (lamp vs car), tick, mischief, and hover bursts
  engine.recordActivity({ kind: 'room_enter', nowMs: t0 }, internal)
  ref.step('room_enter', { t: 0, energy: 0.8, asleep: false, familiarity: 0.4, hour })

  // tick and legacy generic mischief must NOT step the network
  const snapBeforeNoOps = engine.exportFeelingsSnapshot(t0 + 5_000).snapshot
  engine.recordActivity({ kind: 'tick', nowMs: t0 + 5_000, idleSec: 5 }, internal)
  engine.recordActivity({ kind: 'mischief', nowMs: t0 + 6_000 }, internal)
  assert.deepEqual(engine.exportFeelingsSnapshot(t0 + 6_000).snapshot, snapBeforeNoOps)

  // hover counts once at t=10s, ignored at t=15s and t=29.9s, counted again at t=30s
  engine.recordActivity({ kind: 'hover', nowMs: t0 + 10_000 }, internal)
  ref.step('hover', { t: 10, energy: 0.8, asleep: false, familiarity: 0.4, hour })
  const snapAfterFirstHover = engine.exportFeelingsSnapshot(t0 + 10_000).snapshot

  engine.recordActivity({ kind: 'hover', nowMs: t0 + 15_000 }, internal)
  engine.recordActivity({ kind: 'hover', nowMs: t0 + 29_900 }, internal)
  assert.deepEqual(engine.exportFeelingsSnapshot(t0 + 29_900).snapshot, snapAfterFirstHover)

  engine.recordActivity({ kind: 'hover', nowMs: t0 + 30_000 }, internal)
  ref.step('hover', { t: 30, energy: 0.8, asleep: false, familiarity: 0.4, hour })

  // prop_play with detail 'lamp' -> prop_lamp; with detail 'car' -> prop_play
  engine.recordActivity({ kind: 'prop_play', detail: 'lamp', nowMs: t0 + 40_000 }, internal)
  ref.step('prop_lamp', { t: 40, energy: 0.8, asleep: false, familiarity: 0.4, hour })

  engine.recordActivity({ kind: 'prop_play', detail: 'car', nowMs: t0 + 50_000 }, internal)
  ref.step('prop_play', { t: 50, energy: 0.8, asleep: false, familiarity: 0.4, hour })

  engine.recordActivity({ kind: 'say_praise', nowMs: t0 + 60_000 }, internal)
  ref.step('say_praise', { t: 60, energy: 0.8, asleep: false, familiarity: 0.4, hour })

  const engineState = engine.evaluate(internal, { nowMs: t0 + 75_000 })
  const refPeek = ref.peek({ t: 75, energy: 0.8, asleep: false, familiarity: 0.4, hour })

  assert.deepEqual(engine.exportFeelingsSnapshot(t0 + 75_000).snapshot, ref.snapshot())
  for (const emo of FEELING_EMOTIONS) {
    assert.ok(Math.abs(engineState.feelings.p[emo] - refPeek.p[emo]) < 1e-6, `mismatch on ${emo}`)
  }
  assertCoherentState(engineState, 'single-step parity')
})

test('2D mood and 3D emotion never contradict across all 41 event kinds, energy levels, and hours', () => {
  const t0 = 1_700_000_000_000
  const configs = [
    { energy: 0.9, familiarity: 0.2, hour: 10, curiosity: 0.9, playfulness: 0.5 },
    { energy: 0.85, familiarity: 0.8, hour: 15, curiosity: 0.2, playfulness: 0.95 },
    { energy: 0.18, familiarity: 0.5, hour: 23.5, curiosity: 0.6, playfulness: 0.6 },
  ]

  for (const cfg of configs) {
    for (const ev of FEELING_EVENTS) {
      const engine = new PipEmotionEngine(t0, { hourOf: () => cfg.hour })
      const internal = new PipInternalStateController({
        energy: cfg.energy,
        familiarity: cfg.familiarity,
        curiosity: cfg.curiosity,
        playfulness: cfg.playfulness,
      }).getState()
      const state = engine.recordActivity({ kind: ev, nowMs: t0 + 1_000 }, internal)
      assertCoherentState(state, `${ev}@e=${cfg.energy}/h=${cfg.hour}`)
    }
  }
})

test('no flicker over 10 minutes of ticks across varied starting stories', () => {
  const stories = [
    { name: 'baseline', events: [] },
    { name: 'room_enter', events: [{ dt: 0, kind: 'room_enter' }] },
    { name: 'poke_spam', events: [{ dt: 0, kind: 'poke_spam' }] },
    { name: 'music_play', events: [{ dt: 0, kind: 'music_play' }] },
    { name: 'head_pat', events: [{ dt: 0, kind: 'head_pat' }] },
    { name: 'ignored', events: [{ dt: 0, kind: 'room_enter' }, { dt: 120, kind: 'ignored' }] },
    { name: 'low_energy_night', events: [{ dt: 0, kind: 'room_enter' }], energy: 0.28, hour: 23.5 },
  ]

  for (const story of stories) {
    const t0 = 1_700_000_000_000
    const startHour = story.hour ?? 14
    const engine = new PipEmotionEngine(t0, {
      hourOf: (ms) => (startHour + (ms - t0) / 3_600_000) % 24,
    })
    const ctrl = new PipInternalStateController({ energy: story.energy ?? 0.82 })

    let lastEvSec = 0
    for (const ev of story.events) {
      lastEvSec = ev.dt
      engine.recordActivity({ kind: ev.kind, nowMs: t0 + ev.dt * 1000 }, ctrl.getState())
    }

    const emotionsSeen = []
    const moodsSeen = []
    for (let sec = 0; sec <= 600; sec += 12) {
      if (sec > 0) {
        ctrl.tickEnergy(12, { isCharging: false, isMoving: false })
        ctrl.tick(12, { isSleeping: false, isMoving: false, idleSec: sec })
      }
      const state = engine.recordActivity(
        { kind: 'tick', idleSec: sec, nowMs: t0 + (lastEvSec + sec) * 1000 },
        ctrl.getState(),
      )
      assertCoherentState(state, `${story.name}@${sec}s`)
      if (emotionsSeen.at(-1) !== state.emotion3d.emotion) emotionsSeen.push(state.emotion3d.emotion)
      if (moodsSeen.at(-1) !== state.mood) moodsSeen.push(state.mood)
    }

    // Never bounces back to a previously left state (A -> B -> A flicker) over 10 min of pure ticks
    assert.equal(
      new Set(emotionsSeen).size,
      emotionsSeen.length,
      `${story.name}: 3D emotion flickered: ${emotionsSeen.join(' -> ')}`,
    )
    assert.equal(
      new Set(moodsSeen).size,
      moodsSeen.length,
      `${story.name}: 2D mood flickered: ${moodsSeen.join(' -> ')}`,
    )
    assert.ok(emotionsSeen.length <= 2, `${story.name}: too many 3D transitions: ${emotionsSeen.join(' -> ')}`)
  }
})

test('music_play emits on softlabCore once per playback start, not per track change within 60s', async () => {
  const origAudio = globalThis.Audio
  const origURL = globalThis.URL
  const createdAudios = []

  class FakeAudio {
    constructor(src = '') {
      this.src = src
      this.volume = 1
      this.loop = false
      this.currentTime = 0
      this.duration = 180
      this.listeners = new Map()
      if (src) createdAudios.push(this)
    }
    addEventListener(ev, fn) { this.listeners.set(ev, fn) }
    removeEventListener(ev) { this.listeners.delete(ev) }
    emit(ev) { this.listeners.get(ev)?.() }
    play() { return Promise.resolve() }
    pause() {}
  }

  let blobCount = 0
  globalThis.Audio = FakeAudio
  globalThis.URL = {
    createObjectURL: () => `blob:feelings-test-${++blobCount}`,
    revokeObjectURL: () => {},
  }

  const received = []
  softlabCore.reset()
  const unsub = softlabCore.readOnlyEvents.on('room.music.started', (ev) => received.push(ev))

  try {
    musicEngine.stopAndCleanup()
    await musicEngine.addLocalFiles([
      { name: 'FKJ - Ylang Ylang.mp3' },
      { name: 'Nujabes - Feather.mp3' },
    ])

    // First start -> emits once
    musicEngine.togglePlay()
    assert.equal(received.length, 1)

    // Skipping tracks or auto-advancing while playing -> must NOT emit again
    musicEngine.stepTrack(1)
    createdAudios.at(-1).emit('ended')
    assert.equal(received.length, 1)

    // Pause and immediately restart within 60s -> deduped
    musicEngine.togglePlay()
    musicEngine.togglePlay()
    assert.equal(received.length, 1)

    // Feeding the event to PipEmotionEngine shifts feeling to excited
    const engine = new PipEmotionEngine(received[0].timestamp, { hourOf: () => 14 })
    const internal = new PipInternalStateController().getState()
    const mood = engine.recordActivity({ kind: 'music_play', nowMs: received[0].timestamp }, internal)
    assert.equal(mood.emotion3d.emotion, 'excited')
    assertCoherentState(mood, 'music_play')
  } finally {
    unsub()
    musicEngine.stopAndCleanup()
    softlabCore.reset()
    globalThis.Audio = origAudio
    globalThis.URL = origURL
  }
})

test('ignored triggers every further 120s only while page is visible and PIP is awake', () => {
  assert.equal(IGNORED_INTERVAL_MS, 120_000)
  const base = 10_000
  let lastActivityMs = base
  let lastIgnoredAtMs = 0

  assert.equal(
    shouldRecordIgnored({ nowMs: base + 119_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: false }),
    false,
  )
  assert.equal(
    shouldRecordIgnored({ nowMs: base + 120_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: false }),
    true,
  )
  lastIgnoredAtMs = base + 120_000

  assert.equal(
    shouldRecordIgnored({ nowMs: base + 239_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: false }),
    false,
  )
  assert.equal(
    shouldRecordIgnored({ nowMs: base + 240_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: false }),
    true,
  )
  lastIgnoredAtMs = base + 240_000

  // Hidden tab or asleep PIP never triggers ignored
  assert.equal(
    shouldRecordIgnored({ nowMs: base + 600_000, lastActivityMs, lastIgnoredAtMs, pageVisible: false, isSleeping: false }),
    false,
  )
  assert.equal(
    shouldRecordIgnored({ nowMs: base + 600_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: true }),
    false,
  )

  // New visitor activity resets the 120s window
  lastActivityMs = base + 300_000
  assert.equal(
    shouldRecordIgnored({ nowMs: base + 410_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: false }),
    false,
  )
  assert.equal(
    shouldRecordIgnored({ nowMs: base + 420_000, lastActivityMs, lastIgnoredAtMs, pageVisible: true, isSleeping: false }),
    true,
  )

  // Recording ignored makes PIP sad (3D) and bored (2D)
  const engine = new PipEmotionEngine(base, { hourOf: () => 14 })
  const internal = new PipInternalStateController().getState()
  engine.recordActivity({ kind: 'room_enter', nowMs: base }, internal)
  const state = engine.recordActivity({ kind: 'ignored', nowMs: base + 120_000 }, internal)
  assert.equal(state.emotion3d.emotion, 'sad')
  assert.equal(state.mood, 'bored')
  assertCoherentState(state, 'ignored')
})

test('reload persistence: restores under 30 min counting away time, starts fresh after 31 min, ignores corrupt data, and clears on reset', async () => {
  const t0 = 1_700_000_000_000
  const hourOf = () => 14
  const internal = new PipInternalStateController({ energy: 0.8, familiarity: 0.3 }).getState()
  const storage = createMemoryStorage()

  // Session 1: poke PIP until sulky, then persist snapshot
  const live = new PipEmotionEngine(t0, { hourOf })
  live.recordActivity({ kind: 'room_enter', nowMs: t0 }, internal)
  live.recordActivity({ kind: 'poke_spam', nowMs: t0 + 10_000 }, internal)
  const savedAt = t0 + 15_000
  await storage.save({ feelingsSnapshot: live.exportFeelingsSnapshot(savedAt) })

  // 1. Reload 2 minutes later (< 30 min): restores memory and counts time away as elapsed time
  const reloadAt = savedAt + 120_000
  const restored = new PipEmotionEngine(reloadAt, { hourOf })
  const loaded = await storage.load()
  assert.equal(restored.restoreFeelingsSnapshot(loaded.feelingsSnapshot, reloadAt), true)

  const liveNow = live.evaluate(internal, { nowMs: reloadAt })
  const restoredNow = restored.evaluate(internal, { nowMs: reloadAt })
  assert.equal(restoredNow.emotion3d.emotion, liveNow.emotion3d.emotion)
  assert.equal(restoredNow.emotion3d.emotion, 'sulky')
  for (const emo of FEELING_EMOTIONS) {
    assert.ok(
      Math.abs(restoredNow.feelings.p[emo] - liveNow.feelings.p[emo]) < 1e-6,
      `restored p[${emo}] ${restoredNow.feelings.p[emo]} vs live ${liveNow.feelings.p[emo]}`,
    )
  }

  // 2. Reload 31 minutes later (>= 30 min): refused, starts fresh
  const after31Min = savedAt + 31 * 60_000
  assert.ok(after31Min - savedAt > FEELINGS_RESTORE_MAX_AGE_MS)
  const freshAfterLongAway = new PipEmotionEngine(after31Min, { hourOf })
  assert.equal(freshAfterLongAway.restoreFeelingsSnapshot(loaded.feelingsSnapshot, after31Min), false)
  const freshState = freshAfterLongAway.evaluate(internal, { nowMs: after31Min })
  assert.equal(freshState.emotion3d.emotion, 'happy')
  assert.ok(freshAfterLongAway.exportFeelingsSnapshot(after31Min).snapshot.h.every((v) => v === 0))

  // 3. Corrupt payloads are ignored without mutating or throwing
  const guard = new PipEmotionEngine(reloadAt, { hourOf })
  const beforeGuard = guard.exportFeelingsSnapshot(reloadAt).snapshot
  const corruptPayloads = [
    null,
    undefined,
    'broken',
    42,
    [],
    {},
    { savedAtMs: Number.NaN, snapshot: loaded.feelingsSnapshot.snapshot },
    { savedAtMs: reloadAt - 1000, snapshot: null },
    { savedAtMs: reloadAt - 1000, snapshot: { version: 99, hiddenSize: 32, lastT: 0, h: [] } },
    {
      savedAtMs: reloadAt - 1000,
      snapshot: { ...loaded.feelingsSnapshot.snapshot, h: loaded.feelingsSnapshot.snapshot.h.map(() => 9.5) },
    },
    { savedAtMs: reloadAt + 5 * 60_000, snapshot: loaded.feelingsSnapshot.snapshot },
  ]
  for (const bad of corruptPayloads) {
    assert.equal(guard.restoreFeelingsSnapshot(bad, reloadAt), false)
    assert.deepEqual(guard.exportFeelingsSnapshot(reloadAt).snapshot, beforeGuard)
  }

  // 4. Reset clears both in-memory feelings and storage
  restored.reset(reloadAt + 1000)
  await storage.clear()
  assert.equal(await storage.load(), null)
  assert.ok(restored.exportFeelingsSnapshot(reloadAt + 1000).snapshot.h.every((v) => v === 0))
  assert.equal(restored.getState().emotion3d.emotion, 'happy')
})

test('an insult in the Terminal changes PIP feelings and its reply animation does not contradict the feeling', async () => {
  await loadIntentModel()

  const t0 = 1_700_000_000_000
  const engine = new PipEmotionEngine(t0, { hourOf: () => 14 })
  const internal = new PipInternalStateController().getState()
  const tutor = new PipTutorEngine()
  const model = new PipBanditModel(t0)

  const playedAnims = []
  const spokenMoves = []
  const setExprs = []

  const mockPip = {
    visible: true,
    asleep: false,
    muted: false,
    autoMode: true,
    paused: false,
    reducedMotion: false,
    dashboardOpen: false,
    spatialDebugOverlay: false,
    followMode: false,
    theme: 'night',
    currentAnimation: 'idle',
    currentExpression: 'neutral',
    get mood() { return engine.getState() },
    get snapshot() { return model.getSnapshot(t0, 'memory') },
    machine: new PipAnimationStateMachine('idle', false),
    tutor,
    playAnimation: (id) => { playedAnims.push(id) },
    setExpression: (expr) => { setExprs.push(expr) },
    recordSmallTalk: (topic, raw) => {
      const kind = smallTalkToActivityKind(topic)
      assert.equal(kind, 'say_insult')
      return engine.recordActivity({ kind, detail: raw, nowMs: t0 + 2_000 }, internal)
    },
    proposeSuggestion: () => {},
    moveToAndSpeak: (anchor, text, opts) => { spokenMoves.push({ anchor, text, opts }) },
  }

  const lines = executePipCommand(['ask', 'you', 'are', 'useless'], 'en', mockPip)
  assert.ok(lines.length > 0)

  const afterInsult = engine.getState()
  assert.ok(['sulky', 'sad'].includes(afterInsult.emotion3d.emotion), `expected sulky/sad, got ${afterInsult.emotion3d.emotion}`)
  assert.equal(afterInsult.mood, 'bored')
  assertCoherentState(afterInsult, 'terminal insult')

  const cheerful = new Set(['happy', 'bounce', 'dance', 'celebration', 'jump'])
  assert.ok(playedAnims.length > 0)
  for (const anim of playedAnims) {
    assert.equal(cheerful.has(anim), false, `insult must not play cheerful animation '${anim}'`)
  }
  assert.ok(spokenMoves.length === 1)
  assert.equal(cheerful.has(spokenMoves[0].opts?.animation), false)

  // Direct Terminal prompt small-talk also detects say:insult
  const directCorr = analyzeAndCorrectCommand('you are useless')
  assert.equal(directCorr.smallTalkTopic, 'say:insult')
  assert.equal(analyzeAndCorrectCommand('đồ ngốc').smallTalkTopic, 'say:insult')

  // alignReplyAnimation guards cheerful animations whenever PIP feels negative/sleepy
  assert.equal(alignReplyAnimation('bounce', 'sulky'), 'angry')
  assert.equal(alignReplyAnimation('dance', 'sad'), 'head_tilt')
  assert.equal(alignReplyAnimation('celebration', 'sleepy'), 'yawn')
  assert.equal(alignReplyAnimation('bounce', 'happy'), 'bounce')
})

test('a pat right after pokes does not make PIP plainly happy (history matters)', () => {
  const t0 = 1_700_000_000_000
  const hourOf = () => 14
  const internal = new PipInternalStateController({ energy: 0.82, familiarity: 0.3 }).getState()

  // Baseline: pat when all is well makes PIP clearly happy
  const calm = new PipEmotionEngine(t0, { hourOf })
  calm.recordActivity({ kind: 'room_enter', nowMs: t0 }, internal)
  const calmPat = calm.recordActivity({ kind: 'head_pat', nowMs: t0 + 10_000 }, internal)
  assert.equal(calmPat.emotion3d.emotion, 'happy')
  assert.ok(calmPat.feelings.p.happy > 0.5, `calm pat p(happy)=${calmPat.feelings.p.happy}`)

  // Grudge: pat right after pokes softens it but does NOT make PIP plainly happy
  const poked = new PipEmotionEngine(t0, { hourOf })
  poked.recordActivity({ kind: 'room_enter', nowMs: t0 }, internal)
  poked.recordActivity({ kind: 'poke_spam', nowMs: t0 + 10_000 }, internal)
  const afterPat = poked.recordActivity({ kind: 'head_pat', nowMs: t0 + 15_000 }, internal)

  assert.notEqual(afterPat.emotion3d.emotion, 'happy', `pat right after pokes should not be plainly happy`)
  assert.equal(afterPat.emotion3d.emotion, 'sulky')
  assert.equal(afterPat.mood, 'bored')
  assert.ok(
    afterPat.feelings.p.happy < calmPat.feelings.p.happy - 0.15,
    `p(happy) after poke+pat (${afterPat.feelings.p.happy}) should be well below calm pat (${calmPat.feelings.p.happy})`,
  )
  assertCoherentState(afterPat, 'pat after pokes')
})

test('looking at data and changing settings leave PIP cold; asking and playing do not', () => {
  for (const cold of ['pip dev status', 'pip status', 'pip ml stats', 'pip settings mute', 'pip mute', 'PIP  dev', 'pip auto off']) {
    assert.equal(isUnfeltPipCommand(cold), true, cold)
  }
  for (const warm of ['pip', 'pip help', 'pip ask thank you', 'pip dance', 'pip interact play dance', 'pip tutor lesson 2', 'ls', 'dev status']) {
    assert.equal(isUnfeltPipCommand(warm), false, warm)
  }
})

test('the reason never contradicts the feeling, whichever event weighed most', () => {
  const glad = /happy|hyped|yay|pumped|warmed|brightened|cheered|floating|made my day|favorite|giggle/i
  const hurt = /sulk|sulky|sad|grumpy|bummed|missing you/i
  for (const top of FEELING_EMOTIONS) {
    const p = Object.fromEntries(FEELING_EMOTIONS.map((e) => [e, e === top ? 0.9 : 0.02]))
    const feelings = { p, valence: 0, arousal: 0.5, top, second: top === 'happy' ? 'shy' : 'happy' }
    for (const event of FEELING_EVENTS) {
      for (const ageSec of [5, 100]) {
        const { en } = reasonFor(feelings, { event, ageSec, share: 0.5 }, { t: 200, energy: 0.8, asleep: false, familiarity: 0.3, hour: 15 })
        if (top === 'sad' || top === 'sulky') assert.doesNotMatch(en, glad, `${top} after ${event}`)
        else assert.doesNotMatch(en, hurt, `${top} after ${event}`)
      }
    }
  }
})

test("'pip feel' shows all six feelings, strongest first, with the reason, and does not change them", () => {
  const engine = new PipEmotionEngine(0, { hourOf: () => 15 })
  const internal = new PipInternalStateController().getState()
  engine.recordActivity({ kind: 'room_enter', nowMs: 1_000 }, internal)
  engine.recordActivity({ kind: 'poke_spam', nowMs: 5_000 }, internal)
  const pip = { mood: engine.getState(), snapshot: {} }
  const lines = executePipCommand(['feel'], 'en', pip).map((l) => l.text)
  const bars = lines.filter((l) => /%$/.test(l))
  assert.equal(bars.length, 6)
  assert.match(bars[0], /sulky/)
  const shares = bars.map((l) => Number(l.match(/(\d+)%/)[1]))
  assert.deepEqual(shares, [...shares].sort((a, b) => b - a))
  assert.ok(lines.some((l) => /poked me/i.test(l)))
  assert.match(executePipCommand(['interact', 'feel'], 'vi', pip).map((l) => l.text).join('\n'), /dỗi/)
  assert.equal(isUnfeltPipCommand('pip feel'), true)
  assert.equal(engine.feltCount, 2)
})
