import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { build } from 'esbuild'

/**
 * Tiny synchronous React hooks harness for testing provider hooks in Node
 * without jsdom or react-dom/server open handles.
 */
const FAKE_REACT_SOURCE = `
let hooks = []
let idx = 0
let effects = []
let cleanups = new Map()
let rerenderCb = null

export function __resetHooks(onRerender = null) {
  for (const fn of cleanups.values()) {
    try { fn?.() } catch {}
  }
  hooks = []
  idx = 0
  effects = []
  cleanups = new Map()
  rerenderCb = onRerender
}

export function __beginRender() {
  idx = 0
  effects = []
}

export function __flushEffects() {
  const pending = effects.splice(0)
  for (const { slot, fn } of pending) {
    const prev = cleanups.get(slot)
    if (typeof prev === 'function') prev()
    const next = fn()
    if (typeof next === 'function') cleanups.set(slot, next)
    else cleanups.delete(slot)
  }
}

export function __unmount() {
  for (const fn of cleanups.values()) {
    try { fn?.() } catch {}
  }
  cleanups.clear()
}

function depsChanged(prev, next) {
  if (!prev || !next || prev.length !== next.length) return true
  for (let i = 0; i < prev.length; i++) {
    if (!Object.is(prev[i], next[i])) return true
  }
  return false
}

export function useState(init) {
  const slot = idx++
  if (!(slot in hooks)) {
    const entry = {
      value: typeof init === 'function' ? init() : init,
      setState: val => {
        const next = typeof val === 'function' ? val(entry.value) : val
        if (!Object.is(entry.value, next)) {
          entry.value = next
          rerenderCb?.()
        }
      },
    }
    hooks[slot] = entry
  }
  return [hooks[slot].value, hooks[slot].setState]
}

export function useRef(init) {
  const slot = idx++
  if (!(slot in hooks)) hooks[slot] = { current: init }
  return hooks[slot]
}

export function useCallback(fn, deps) {
  const slot = idx++
  const prev = hooks[slot]
  if (!prev || depsChanged(prev.deps, deps)) {
    hooks[slot] = { fn, deps }
  }
  return hooks[slot].fn
}

export function useMemo(factory, deps) {
  const slot = idx++
  const prev = hooks[slot]
  if (!prev || depsChanged(prev.deps, deps)) {
    hooks[slot] = { value: factory(), deps }
  }
  return hooks[slot].value
}

export function useEffect(fn, deps) {
  const slot = idx++
  const prev = hooks[slot]
  if (!prev || deps === undefined || depsChanged(prev.deps, deps)) {
    hooks[slot] = { deps }
    effects.push({ slot, fn })
  }
}

export function createContext(defaultValue) { return { _default: defaultValue, Provider: () => null } }
export function useContext(ctx) { return ctx?._default }
export function createElement() { return null }
export function useSyncExternalStore(_sub, getSnap) { return getSnap() }
`

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * as FakeReact from 'react';
      export { usePipMotion } from './src/pip/provider/usePipMotion';
      export { usePipCare } from './src/pip/provider/usePipCare';
      export { usePipTerminalBridge } from './src/pip/provider/usePipTerminalBridge';
      export { usePipLearning } from './src/pip/provider/usePipLearning';
      export { usePipRoomObserver } from './src/pip/provider/usePipRoomObserver';
      export { useRoomAmbient } from './src/room3d/scene/hooks/useRoomAmbient';
      export { useRoomPicking } from './src/room3d/scene/hooks/useRoomPicking';
      export { createDeskBuddy } from './src/pip/body/deskBuddy';
      export { CHAIR_POSES } from './src/room3d/scene/roomMotion';
      export * as buddyMap from './src/room3d/scene/buddyMap';
      export * as workstationLayout from './src/room3d/scene/workstationLayout';
      export * as THREE from 'three';
      export { executePipCommand } from './src/pip/commands/pipCommands';
      export { createPipEngines } from './src/pip/provider/engines';
      export { softlabCore } from './src/shared/core';
      export { reportMischief } from './src/pip/room/labMischief';
      export { PipDialogue } from './src/pip/autonomy/dialogue';
      export { PipEmotionEngine } from './src/pip/autonomy/emotionEngine';
      export { DEFAULT_INTERNAL_STATE, recoverOfflineEnergy } from './src/pip/autonomy/internalState';
      export { PipLongTermMemory } from './src/pip/autonomy/memory';
      export { apologyStageFor } from './src/pip/feelings/voice';
      export { FEELING_EMOTIONS } from './src/pip/feelings/feelingsModel';
      export { updatePipPresence, getPipPresence, rousePip } from './src/pip/presence';
      export * as moodBridge from './src/pip/moodBridge';
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  plugins: [
    {
      name: 'fake-react',
      setup(b) {
        b.onResolve({ filter: /^react$/ }, () => ({ path: 'fake-react', namespace: 'fake-react' }))
        b.onLoad({ filter: /.*/, namespace: 'fake-react' }, () => ({
          contents: FAKE_REACT_SOURCE,
          loader: 'js',
        }))
      },
    },
  ],
  write: false,
  format: 'esm',
})

const {
  FakeReact,
  usePipMotion,
  usePipCare,
  usePipTerminalBridge,
  usePipLearning,
  usePipRoomObserver,
  useRoomAmbient,
  useRoomPicking,
  createDeskBuddy,
  CHAIR_POSES,
  buddyMap,
  workstationLayout,
  THREE,
  executePipCommand,
  createPipEngines,
  softlabCore,
  reportMischief,
  PipDialogue,
  PipEmotionEngine,
  DEFAULT_INTERNAL_STATE,
  recoverOfflineEnergy,
  PipLongTermMemory,
  apologyStageFor,
  FEELING_EMOTIONS,
  updatePipPresence,
  getPipPresence,
  rousePip,
  moodBridge,
} = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`)
const { isMoodVisiblyUnchanged, getPipMood, publishPipBattery, resetPipMoodBridge, watchPipMood } = moodBridge

function makeRefs() {
  return {
    spatialMap: { current: null },
    commandRunner: { current: null },
    speechId: { current: 0 },
    lastKeystrokeMs: { current: 0 },
    lastActivityMs: { current: Date.now() },
    recentErrorCount: { current: 0 },
    recentSuccessCount: { current: 0 },
    recentClickTimestamps: { current: [] },
    errorHintAt: { current: 0 },
    nextPoke: { current: 0 },
    pointerNear: { current: false },
    roomOnline: { current: false },
    introActive: { current: false },
    feltBeforeCommand: { current: 0 },
  }
}

async function withFakeWindow(fn) {
  const prevWindow = globalThis.window
  const timers = new Map()
  let nextId = 1
  globalThis.window = {
    setTimeout(cb, ms) {
      const id = nextId++
      timers.set(id, { cb, ms, kind: 'timeout' })
      return id
    },
    clearTimeout(id) {
      timers.delete(id)
    },
    setInterval(cb, ms) {
      const id = nextId++
      timers.set(id, { cb, ms, kind: 'interval' })
      return id
    },
    clearInterval(id) {
      timers.delete(id)
    },
  }
  const flushTimeouts = () => {
    for (const [id, t] of [...timers.entries()]) {
      if (t.kind === 'timeout') {
        timers.delete(id)
        t.cb()
      }
    }
  }
  const activeTimeouts = () => [...timers.values()].filter(t => t.kind === 'timeout')
  try {
    return await fn({ flushTimeouts, activeTimeouts })
  } finally {
    globalThis.window = prevWindow
  }
}

test('Finding 1: focused and confused auto-reset to neutral, and nothing resets while PIP is asleep', async () => {
  await withFakeWindow(({ flushTimeouts, activeTimeouts }) => {
    updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
    const engines = createPipEngines()
    const refs = makeRefs()
    let asleep = false
    let latest = null

    const render = () => {
      FakeReact.__beginRender()
      latest = usePipMotion(engines, refs, asleep)
      FakeReact.__flushEffects()
    }

    FakeReact.__resetHooks()
    render()

    // focused resets to neutral after timer
    latest.setExpression('focused')
    render()
    assert.equal(latest.currentExpression, 'focused')
    assert.equal(activeTimeouts().length, 1, 'focused must schedule an auto-reset timer')
    flushTimeouts()
    render()
    assert.equal(latest.currentExpression, 'neutral', 'focused must reset to neutral')

    // confused resets to neutral after timer
    latest.setExpression('confused')
    render()
    assert.equal(latest.currentExpression, 'confused')
    assert.equal(activeTimeouts().length, 1, 'confused must schedule an auto-reset timer')
    flushTimeouts()
    render()
    assert.equal(latest.currentExpression, 'neutral', 'confused must reset to neutral')

    // while asleep, nothing resets
    latest.setExpression('focused')
    asleep = true
    updatePipPresence({ asleep: true })
    render()
    assert.equal(activeTimeouts().length, 0, 'no expression reset timer should run while asleep')
    flushTimeouts()
    render()
    assert.equal(latest.currentExpression, 'focused', 'expression must not reset while asleep')

    // also when playing sleep animation autonomously
    asleep = false
    updatePipPresence({ asleep: false })
    latest.playAnimation('sleep')
    latest.setExpression('angry')
    render()
    assert.equal(activeTimeouts().length, 0, 'no expression reset timer should run while sleep animation is active')

    FakeReact.__unmount()
    updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
  })
})

test('Finding 8 (hover): handleHoverPip syncs snapshot so feelings publish', () => {
  const engines = createPipEngines()
  const refs = makeRefs()
  const dialogue = new PipDialogue()
  let synced = 0
  let latest = null

  FakeReact.__resetHooks()
  FakeReact.__beginRender()
  latest = usePipCare(engines, refs, {
    interfaceLang: 'en',
    dialogue,
    paused: false,
    setPausedState: () => {},
    setActiveSuggestion: () => {},
    setSpeechBubble: () => {},
    playAnimation: () => {},
    setExpression: () => {},
    quip: () => {},
    navigateToAnchor: () => {},
    moveToAndSpeak: () => {},
    flashNote: () => {},
    persistModel: () => {},
    syncSnapshot: () => { synced += 1 },
  })
  FakeReact.__flushEffects()

  latest.handleHoverPip()
  assert.equal(synced, 1, 'handleHoverPip must call syncSnapshot to publish updated feelings')
  FakeReact.__unmount()
})

test('Finding 2 (bridge): forgiven apology in observeTerminalResult follows spoken face for expression and animation', () => {
  const engines = createPipEngines()
  const refs = makeRefs()
  const dialogue = new PipDialogue()
  const forgivenSulky = {
    p: { sulky: 0.42, happy: 0.20, sad: 0.14, shy: 0.08, sleepy: 0.08, excited: 0.08 },
    valence: 0.12,
    arousal: 0.45,
    top: 'sulky',
    second: 'happy',
  }
  assert.equal(apologyStageFor(forgivenSulky), 'fine')
  // Return a post-apology state where top is still sulky but apology stage is fine.
  engines.emotion.recordActivity = () => ({
    mood: 'bored',
    intensity: 0.5,
    scores: { happy: 0.35, bored: 0.5, tired: 0.05, curious: 0.1 },
    reason: { vi: '', en: '' },
    sinceMs: 1,
    emotion3d: { emotion: 'sulky', reason: { vi: '', en: '' }, sinceMs: 1 },
    feelings: forgivenSulky,
  })
  // Pretend the error corrector recognized small talk 'say:sorry'
  engines.tutor.observeTerminalExecution = () => ({
    lessonCompleted: null,
    correction: {
      kind: 'unsupported',
      suggestedCommand: null,
      smallTalkTopic: 'say:sorry',
      reason: { vi: 'Không sao', en: "It's fine" },
    },
    feedbackLines: [],
    animation: 'head_tilt',
  })

  const expressions = []
  const anims = []
  FakeReact.__resetHooks()
  FakeReact.__beginRender()
  const bridge = usePipTerminalBridge(engines, refs, {
    interfaceLang: 'en',
    dialogue,
    visible: true,
    asleep: false,
    paused: false,
    muted: false,
    autoMode: true,
    activeSuggestion: null,
    setActiveSuggestion: () => {},
    noteTyping: () => {},
    noteCommand: () => {},
    playAnimation: a => anims.push(a),
    setExpression: e => expressions.push(e),
    quip: () => {},
    speakVoice: () => {},
    navigateToAnchor: () => {},
    moveToAndSpeak: () => {},
    persistModel: () => {},
  })
  FakeReact.__flushEffects()

  bridge.observeTerminalResult('sorry', true, 'en')
  assert.equal(expressions.at(-1), 'happy', 'forgiven apology in bridge must set happy expression')
  assert.equal(anims.at(-1), 'head_tilt', 'forgiven apology in bridge must keep head_tilt animation')
  FakeReact.__unmount()
})

test('Finding 3: 2D hide-and-seek discovery records found_hiding (not lesson_pass) and adds no lesson streak', () => {
  const engines = createPipEngines()
  const refs = makeRefs()
  const dialogue = new PipDialogue()
  engines.movement.getCurrentAnchor = () => 'behind_edge'

  const recordedActivities = []
  const origRecord = engines.emotion.recordActivity.bind(engines.emotion)
  engines.emotion.recordActivity = (sig, internal) => {
    recordedActivities.push(sig.kind)
    return origRecord(sig, internal)
  }
  const recordedInteractions = []
  const origInteract = engines.internal.onInteraction.bind(engines.internal)
  engines.internal.onInteraction = kind => {
    recordedInteractions.push(kind)
    return origInteract(kind)
  }

  FakeReact.__resetHooks()
  FakeReact.__beginRender()
  const care = usePipCare(engines, refs, {
    interfaceLang: 'en',
    dialogue,
    paused: false,
    setPausedState: () => {},
    setActiveSuggestion: () => {},
    setSpeechBubble: () => {},
    playAnimation: () => {},
    setExpression: () => {},
    quip: () => {},
    navigateToAnchor: () => {},
    moveToAndSpeak: () => {},
    flashNote: () => {},
    persistModel: () => {},
    syncSnapshot: () => {},
  })
  FakeReact.__flushEffects()

  care.handlePetClick()
  assert.deepEqual(recordedActivities, ['found_hiding'], '2D hide-and-seek discovery must record found_hiding')
  assert.deepEqual(recordedInteractions, ['click'], '2D hide-and-seek discovery must use click interaction, not lesson_pass')
  const reason = engines.emotion.getState().reason.en
  assert.doesNotMatch(reason, /lesson/i, `hide-and-seek reason must not claim a passed lesson: ${reason}`)
  FakeReact.__unmount()
})

test('Finding 4: damaged saved numbers fall back to defaults while healthy fields stay, and emotionEngine gets clean state', async () => {
  // 1) memory.importState checks saved numbers once where read back
  const mem = new PipLongTermMemory(10_000)
  mem.importState({
    internalState: {
      energy: Number.NaN,
      curiosity: Number.POSITIVE_INFINITY,
      playfulness: 'corrupt',
      familiarity: 0.65,
      boredom: 0.3,
    },
    interactionPatterns: {
      headPats: Number.NaN,
      clicks: 7,
      hovers: 'bad',
    },
    lastInteractionMs: 50_000,
    energyAtMs: Number.NaN,
    room01: { totalObservations: Number.NaN, workspaceVisits: { cv_library: 3, bad: Number.NaN } },
  })
  const st = mem.getState()
  assert.equal(st.internalState.energy, DEFAULT_INTERNAL_STATE.energy)
  assert.equal(st.internalState.curiosity, DEFAULT_INTERNAL_STATE.curiosity)
  assert.equal(st.internalState.playfulness, DEFAULT_INTERNAL_STATE.playfulness)
  assert.equal(st.internalState.familiarity, 0.65, 'healthy familiarity must stay')
  assert.equal(st.internalState.boredom, 0.3, 'healthy boredom must stay')
  assert.equal(st.interactionPatterns.headPats, 0)
  assert.equal(st.interactionPatterns.clicks, 7, 'healthy clicks must stay')
  assert.equal(st.interactionPatterns.hovers, 0)
  assert.equal(st.energyAtMs, 50_000, 'damaged energyAtMs must fall back to lastInteractionMs')
  assert.equal(st.room01.totalObservations, 0)

  // 2) recoverOfflineEnergy guards non-finite energy and leftAtMs
  assert.equal(recoverOfflineEnergy(0.5, Number.NaN, 100_000), 0.5, 'healthy energy stays when leftAtMs is NaN')
  assert.equal(recoverOfflineEnergy(Number.NaN, 0, 100_000), DEFAULT_INTERNAL_STATE.energy, 'NaN energy falls back to default')
  assert.ok(Number.isFinite(recoverOfflineEnergy(Number.NaN, 10_000, 70_000)))

  // 3) usePipLearning passes cleaned state to emotion engine without NaN
  const prevDoc = globalThis.document
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  }
  await withFakeWindow(async () => {
    const engines = createPipEngines()
    engines.storage = {
      backend: 'memory',
      async load() {
        return {
          longTermMemory: {
            internalState: { energy: Number.NaN, curiosity: Number.NaN, familiarity: 0.72 },
            interactionPatterns: { headPats: Number.NaN, clicks: 4 },
            energyAtMs: Number.NaN,
            lastInteractionMs: 1000,
          },
        }
      },
      async save() {},
      async clear() {},
    }

    let latest = null
    const render = () => {
      FakeReact.__beginRender()
      latest = usePipLearning(engines)
      FakeReact.__flushEffects()
    }
    FakeReact.__resetHooks()
    render()
    await new Promise(r => setTimeout(r, 0))
    render()

    assert.ok(Number.isFinite(latest.mood.intensity), `mood.intensity must be finite, got ${latest.mood.intensity}`)
    for (const [k, v] of Object.entries(latest.mood.scores)) {
      assert.ok(Number.isFinite(v), `mood.scores.${k} must be finite, got ${v}`)
    }
    assert.equal(isMoodVisiblyUnchanged(latest.mood, latest.mood), true, 'moodBridge deduplication must not break on NaN')
    assert.equal(latest.internalState.familiarity, 0.72, 'healthy familiarity must survive hydration')
    FakeReact.__unmount()
  })
  globalThis.document = prevDoc
})

test('Finding 9: nothing saves before hydration, early events replay in order after restore, and failed load still enables saving', async () => {
  const prevDoc = globalThis.document
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  }

  // Build a saved sulky snapshot from a prior session 10s ago
  const baseNow = Date.now()
  const priorNow = baseNow - 10_000
  const prior = new PipEmotionEngine(priorNow - 30_000)
  const internal = { ...DEFAULT_INTERNAL_STATE }
  prior.recordActivity({ kind: 'poke_spam', nowMs: priorNow - 5_000 }, internal)
  prior.recordActivity({ kind: 'say_insult', nowMs: priorNow }, internal)
  const savedSnap = prior.exportFeelingsSnapshot(priorNow)

  await withFakeWindow(async () => {
    // Part A: early events before load resolves
    let resolveLoad = null
    const saves = []
    const engines = createPipEngines()
    engines.storage = {
      backend: 'memory',
      load() {
        return new Promise(res => { resolveLoad = res })
      },
      async save(payload) {
        saves.push(payload)
      },
      async clear() {},
    }

    let latest = null
    const render = () => {
      FakeReact.__beginRender()
      latest = usePipLearning(engines)
      FakeReact.__flushEffects()
    }
    FakeReact.__resetHooks()
    render()

    // Two early events arrive before IndexedDB load resolves
    const t1 = baseNow + 100
    const t2 = baseNow + 200
    engines.emotion.recordActivity({ kind: 'say_sorry', nowMs: t1 }, engines.internal.getState())
    latest.persistModel()
    engines.emotion.recordActivity({ kind: 'head_pat', nowMs: t2 }, engines.internal.getState())
    latest.persistModel()

    assert.equal(saves.length, 0, 'nothing must be saved before storage.load() finishes')

    // Now saved state resolves
    resolveLoad({ feelingsSnapshot: savedSnap })
    await new Promise(r => setTimeout(r, 0))
    render()

    // Reference: restore first, then feel the same early events in order
    const ref = new PipEmotionEngine(baseNow)
    assert.equal(ref.restoreFeelingsSnapshot(savedSnap, baseNow), true)
    ref.evaluate(engines.internal.getState(), { nowMs: baseNow })
    ref.recordActivity({ kind: 'say_sorry', nowMs: t1 }, engines.internal.getState())
    ref.recordActivity({ kind: 'head_pat', nowMs: t2 }, engines.internal.getState())

    const actualF = engines.emotion.getState().feelings
    const expectedF = ref.getState().feelings
    for (const em of FEELING_EMOTIONS) {
      assert.ok(
        Math.abs(actualF.p[em] - expectedF.p[em]) < 0.02,
        `replayed feeling ${em} should match restore-then-replay (${actualF.p[em]} vs ${expectedF.p[em]})`,
      )
    }
    assert.ok(saves.length >= 1, 'deferred early changes must save once hydration finishes')
    FakeReact.__unmount()

    // Part B: load fails -> saving starts anyway
    const failSaves = []
    const engines2 = createPipEngines()
    engines2.storage = {
      backend: 'memory',
      async load() {
        throw new Error('IDB blocked')
      },
      async save(payload) {
        failSaves.push(payload)
      },
      async clear() {},
    }
    let latest2 = null
    const render2 = () => {
      FakeReact.__beginRender()
      latest2 = usePipLearning(engines2)
      FakeReact.__flushEffects()
    }
    FakeReact.__resetHooks()
    render2()
    await new Promise(r => setTimeout(r, 0))
    render2()
    latest2.persistModel()
    assert.equal(failSaves.length, 1, 'saving must start anyway when storage.load() rejects')
    FakeReact.__unmount()
  })

  globalThis.document = prevDoc
})

test('Finding 5 (observer): nap end emits wake once, and leaving room during a nap wakes PIP without leaving it asleep', async () => {
  await withFakeWindow(() => {
    const engines = createPipEngines()
    const refs = makeRefs()
    const recorded = []
    const origRecord = engines.emotion.recordActivity.bind(engines.emotion)
    engines.emotion.recordActivity = (sig, internal) => {
      recorded.push(sig.kind)
      return origRecord(sig, internal)
    }

    FakeReact.__resetHooks()
    FakeReact.__beginRender()
    usePipRoomObserver(engines, refs, () => {}, () => {}, () => {})
    FakeReact.__flushEffects()

    // 1) Normal nap -> woke
    reportMischief({ kind: 'antic', antic: 'nap', source: 'stroll' })
    assert.equal(engines.emotion.isSleeping(), true)
    reportMischief({ kind: 'woke' })
    assert.deepEqual(recorded, ['rest', 'wake'], 'woke event must record wake once')
    assert.equal(engines.emotion.isSleeping(), false)
    engines.emotion.recordActivity({ kind: 'tick', nowMs: Date.now() + 1000 }, engines.internal.getState())
    assert.doesNotMatch(engines.emotion.getState().reason.en, /nap|zzz/i, 'after wake, tick must not report napping')

    // 2) Nap broken off by leaving the room (room.exit + unmount woke) -> wake recorded once, not left asleep
    recorded.length = 0
    reportMischief({ kind: 'antic', antic: 'nap', source: 'stroll' })
    assert.equal(engines.emotion.isSleeping(), true)
    softlabCore.events.emit('room.exit', { roomId: 'node_01' })
    reportMischief({ kind: 'woke' })
    assert.equal(recorded.filter(k => k === 'wake').length, 1, 'leaving room during nap must record wake exactly once')
    assert.equal(engines.emotion.isSleeping(), false)
    engines.emotion.recordActivity({ kind: 'tick', nowMs: Date.now() + 2000 }, engines.internal.getState())
    assert.doesNotMatch(engines.emotion.getState().reason.en, /nap|zzz/i, 'leaving room during nap must not leave PIP asleep')

    FakeReact.__unmount()
  })
})

test('Finding 6: tab return evaluates feelings at present time before anything is published or said in either listener order, and reload while asleep keeps asleep=true until wake', async () => {
  const prevDoc = globalThis.document
  const prevDateNow = Date.now

  const listeners = []
  let fakeNow = 1_700_000_000_000
  Date.now = () => fakeNow
  globalThis.document = {
    hidden: false,
    addEventListener(ev, fn) { if (ev === 'visibilitychange') listeners.push(fn) },
    removeEventListener(ev, fn) {
      const i = listeners.indexOf(fn)
      if (i >= 0) listeners.splice(i, 1)
    },
  }

  try {
    await withFakeWindow(async () => {
      for (const roomListenerFirst of [false, true]) {
        listeners.length = 0
        resetPipMoodBridge()
        updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })

        let roomSawFeelings = null
        const roomVisListener = () => {
          if (globalThis.document.hidden) return
          roomSawFeelings = (moodBridge.refreshPipMood ? moodBridge.refreshPipMood(Date.now()) : getPipMood()).feelings
        }
        if (roomListenerFirst) globalThis.document.addEventListener('visibilitychange', roomVisListener)

        const engines = createPipEngines()
        engines.storage = { backend: 'memory', async load() { return null }, async save() {}, async clear() {} }

        let latest = null
        const render = () => {
          FakeReact.__beginRender()
          latest = usePipLearning(engines)
          FakeReact.__flushEffects()
        }
        FakeReact.__resetHooks()
        render()
        await new Promise(r => setTimeout(r, 0))
        render()

        if (!roomListenerFirst) globalThis.document.addEventListener('visibilitychange', roomVisListener)

        // Make PIP strongly sulky at fakeNow
        engines.emotion.recordActivity({ kind: 'poke_spam', nowMs: fakeNow }, engines.internal.getState())
        engines.emotion.recordActivity({ kind: 'say_insult', nowMs: fakeNow + 100 }, engines.internal.getState())
        latest.persistModel()
        const sulkyBefore = getPipMood().feelings.p.sulky
        assert.ok(sulkyBefore > 0.45, `setup should be sulky, got ${sulkyBefore}`)

        // Hide tab, wait 10 minutes, return
        globalThis.document.hidden = true
        for (const fn of [...listeners]) fn()
        fakeNow += 10 * 60_000
        globalThis.document.hidden = false

        const publishedOnReturn = []
        const unsubWatch = watchPipMood(st => publishedOnReturn.push(st.feelings.p.sulky))
        for (const fn of [...listeners]) fn()
        unsubWatch()

        assert.ok(roomSawFeelings, 'room listener must see feelings on return')
        assert.ok(
          roomSawFeelings.p.sulky < sulkyBefore - 0.15,
          `order=${roomListenerFirst ? 'room-first' : 'learning-first'}: feelings must decay on tab return before saying anything (${roomSawFeelings.p.sulky} vs ${sulkyBefore})`,
        )
        assert.ok(
          publishedOnReturn.every(s => s < sulkyBefore - 0.15),
          'nothing stale may be published on tab return before evaluating at present time',
        )
        FakeReact.__unmount()
      }

      // Reload while asleep -> network is asked with asleep=true until PIP wakes
      listeners.length = 0
      resetPipMoodBridge()
      updatePipPresence({ visible: true, asleep: true, muted: false, autoMode: true })

      const enginesSleep = createPipEngines()
      enginesSleep.storage = {
        backend: 'memory',
        async load() {
          return {
            longTermMemory: {
              internalState: { ...DEFAULT_INTERNAL_STATE, energy: 0.7 },
              energyAtMs: fakeNow - 1000,
              lastInteractionMs: fakeNow - 1000,
            },
          }
        },
        async save() {},
        async clear() {},
      }
      FakeReact.__resetHooks()
      FakeReact.__beginRender()
      usePipLearning(enginesSleep)
      FakeReact.__flushEffects()
      await new Promise(r => setTimeout(r, 0))

      // After hydration while asleep, network must be asked with asleep=true
      enginesSleep.emotion.evaluate(enginesSleep.internal.getState(), { nowMs: fakeNow + 500 })
      assert.match(enginesSleep.emotion.getState().reason.en, /nap|zzz/i, 'after reload while asleep, emotion engine must evaluate with asleep=true')

      // Once woken, asleep becomes false
      updatePipPresence({ asleep: false })
      enginesSleep.emotion.recordActivity({ kind: 'wake', nowMs: fakeNow + 1000 }, enginesSleep.internal.onInteraction('return_wake'))
      enginesSleep.emotion.evaluate(enginesSleep.internal.getState(), { nowMs: fakeNow + 1500 })
      assert.doesNotMatch(enginesSleep.emotion.getState().reason.en, /nap|zzz/i, 'after waking, asleep must be false')

      FakeReact.__unmount()
      updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
    })
  } finally {
    Date.now = prevDateNow
    globalThis.document = prevDoc
  }
})

test('Finding 11 (3D reduced motion): live reducedMotion changes toggle useRoomAmbient both ways from PipContext', async () => {
  const prevDoc = globalThis.document
  globalThis.document = {
    hidden: false,
    addEventListener() {},
    removeEventListener() {},
  }
  try {
    await withFakeWindow(() => {
      // Simulate OS starting with reducedMotion = false even if matchMedia is static
      globalThis.window.matchMedia = () => ({ matches: false })
      const canopy = { rotation: { set() {}, x: 0, z: 0 } }
      const parts = {
        clockFace: { show() {} },
        steamGroup: { children: [] },
        canopies: [canopy],
        statusLedMat: { emissiveIntensity: 0.75 },
        updateWindow() {},
        laptopScreenCtrl: { update() {} },
      }
      const vision = { timer: { mode: 'idle', endMs: null, leftMs: 0 }, openedObject: null, daypart: 'day' }
      const pipMetaRef = { current: { obs: 0, rewards: 0, anim: 'idle' } }
      const buddyLiveRef = { current: false }
      let invalidations = 0
      const invalidate = () => { invalidations += 1 }
      const drawSoon = () => {}

      let reduced = false
      const render = () => {
        FakeReact.__beginRender()
        useRoomAmbient({
          visible: true,
          paused: false,
          reducedMotion: reduced,
          vision,
          parts,
          pipMetaRef,
          buddyLiveRef,
          invalidate,
          drawSoon,
        })
        FakeReact.__flushEffects()
      }

      FakeReact.__resetHooks()
      render()
      assert.equal(buddyLiveRef.current, true, 'starts live when reducedMotion is false')

      // Toggle reducedMotion ON -> stops ambient loop and freezes 3D PIP
      reduced = true
      render()
      assert.equal(buddyLiveRef.current, false, 'live reducedMotion ON must stop 3D PIP immediately')

      // Toggle reducedMotion OFF -> resumes ambient loop and unfreezes 3D PIP
      reduced = false
      render()
      assert.equal(buddyLiveRef.current, true, 'live reducedMotion OFF must resume 3D PIP immediately')
      assert.ok(invalidations > 0)
      FakeReact.__unmount()
    })
  } finally {
    globalThis.document = prevDoc
  }
})

test('Finding 7 & 10 & 11 (room wiring): speech gate blocks during tour/out-of-view, charging click skips pat/reward and avoids double trigger, reducedMotion flows from PipContext', async () => {
  const visionSrc = await readFile(new URL('../src/room3d/lab/VisionRoom.tsx', import.meta.url), 'utf8')
  const sceneSrc = await readFile(new URL('../src/room3d/scene/RoomScene.tsx', import.meta.url), 'utf8')
  const pickingSrc = await readFile(new URL('../src/room3d/scene/hooks/useRoomPicking.ts', import.meta.url), 'utf8')

  // Finding 7: emitPipSequence drops lines while tour is active or room is out of view; heldLineRef waits until safe
  const emitBlock = visionSrc.slice(visionSrc.indexOf('const emitPipSequence'), visionSrc.indexOf('const { focusMoment }'))
  assert.match(emitBlock, /!speakGateRef\.current\s*\|\|\s*tourActiveRef\.current/, 'emitPipSequence must drop lines while tour runs or room is out of view')
  const heldIdx = visionSrc.indexOf('const line = heldLineRef.current')
  const heldBlock = visionSrc.slice(heldIdx, heldIdx + 300)
  assert.match(heldBlock, /tour\.active/, 'heldLineRef flush must wait until tour is inactive')

  // Finding 10: RoomScene does not pre-call handleHeadPat/handlePokeAnnoy; VisionRoom gates charging first and guards watchPipMood
  assert.doesNotMatch(sceneSrc, /pip\.handleHeadPat\(/, 'RoomScene must not call handleHeadPat before charging check')
  assert.doesNotMatch(sceneSrc, /pip\.handlePokeAnnoy\(/, 'RoomScene must not call handlePokeAnnoy before charging check')
  assert.match(visionSrc, /pettingPipRef/, 'VisionRoom must guard watchPipMood during handlePetPip so one click gives one line and one sound')
  const petBlock = visionSrc.slice(visionSrc.indexOf('const handlePetPip'), visionSrc.indexOf('const handleSelectInteractive'))
  assert.ok(
    petBlock.indexOf('charging_grumble') < petBlock.indexOf('handleHeadPat'),
    'charging click must return with grumble before calling handleHeadPat',
  )

  // Finding 11: single source of reducedMotion from PipContext across VisionRoom, RoomScene, and picking
  assert.doesNotMatch(visionSrc, /matchMedia\(['"]\(prefers-reduced-motion: reduce\)['"]\)/, 'VisionRoom must use PipContext reducedMotion, not one-shot matchMedia')
  assert.doesNotMatch(sceneSrc, /matchMedia\(['"]\(prefers-reduced-motion: reduce\)['"]\)/, 'RoomScene must use PipContext reducedMotion, not static motionQuery')
  assert.doesNotMatch(pickingSrc, /motionQuery/, 'useRoomPicking must take reactive reducedMotion boolean')
})

let promptBundleSeq = 0
/**
 * Builds a fresh isolated bundle of useTerminalExecute + usePipTerminalBridge with the fake React harness,
 * so the lazy intent model starts unloaded ('idle') and can be made to succeed, fail, or wait on a gate.
 */
async function loadPromptHarness({ mode = 'normal', gateKey = null } = {}) {
  const realModelPath = new URL('../src/pip/tutor/intentModel.json', import.meta.url)
  const plugins = [
    {
      name: 'fake-react',
      setup(b) {
        b.onResolve({ filter: /^react$/ }, () => ({ path: 'fake-react', namespace: 'fake-react' }))
        b.onLoad({ filter: /.*/, namespace: 'fake-react' }, () => ({
          contents: FAKE_REACT_SOURCE,
          loader: 'js',
        }))
      },
    },
  ]
  if (mode === 'fail') {
    plugins.push({
      name: 'fail-intent-model',
      setup(b) {
        b.onLoad({ filter: /intentModel\.json$/ }, () => ({
          contents: "throw new Error('network down')",
          loader: 'js',
        }))
      },
    })
  } else if (mode === 'slow') {
    const rawJson = await readFile(realModelPath, 'utf8')
    plugins.push({
      name: 'slow-intent-model',
      setup(b) {
        b.onLoad({ filter: /intentModel\.json$/ }, () => ({
          contents: `await globalThis[${JSON.stringify(gateKey)}]; export default ${rawJson};`,
          loader: 'js',
        }))
      },
    })
  }

  const { outputFiles } = await build({
    stdin: {
      contents: `
        export * as FakeReact from 'react';
        export { usePipTerminalBridge } from './src/pip/provider/usePipTerminalBridge';
        export { useTerminalExecute } from './src/web/terminal/useTerminalExecute';
        export { usePressedCommand } from './src/web/terminal/usePressedCommand';
        export { createPipEngines } from './src/pip/provider/engines';
        export { PipDialogue } from './src/pip/autonomy/dialogue';
        export { getIntentModelLoadState, isIntentModelReady, loadIntentModel } from './src/pip/tutor/intentClassifier';
        export { ROOM_REGISTRY } from './src/room3d/registry';
      `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: 'node',
    splitting: false,
    plugins,
    write: false,
    format: 'esm',
  })
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${outputFiles[0].text}\n// ${++promptBundleSeq}`).toString('base64')}`,
  )
  return mod
}

function mountPromptSession(mod, overrides = {}) {
  const engines = mod.createPipEngines()
  const refs = makeRefs()
  const dialogue = new mod.PipDialogue()
  const state = {
    visible: overrides.visible ?? true,
    asleep: overrides.asleep ?? false,
    paused: overrides.paused ?? false,
    muted: overrides.muted ?? false,
    autoMode: overrides.autoMode ?? true,
    lang: overrides.lang ?? 'en',
    isLocked: overrides.isLocked ?? false,
  }
  if (overrides.tutorEnabled === false) engines.tutor.setTutorEnabled(false)

  let lines = []
  let input = ''
  let nextLineId = 0
  const history = []
  const expressions = []
  const animations = []
  const bubbles = []
  const feltKinds = []

  const origRecord = engines.emotion.recordActivity.bind(engines.emotion)
  engines.emotion.recordActivity = (sig, internal) => {
    feltKinds.push(sig.kind)
    return origRecord(sig, internal)
  }

  const makeLines = items => items.map(item => ({ ...item, id: `ln-${++nextLineId}` }))
  const setLines = updater => {
    lines = typeof updater === 'function' ? updater(lines) : updater
  }
  const setInput = val => { input = val }
  const config = {
    state: 'ready',
    controls: {},
    health: { mode: 'lite', api: 'offline', adminAvailable: false, frontend: 'online', pipMl: 'online', database: 'unconfigured', supabase: 'unconfigured', analytics: 'unconfigured', consecutiveFailures: 0, nextRetryMs: 0, lastErrorKind: null },
  }

  let bridge = null
  let terminal = null
  const render = () => {
    mod.FakeReact.__beginRender()
    bridge = mod.usePipTerminalBridge(engines, refs, {
      interfaceLang: state.lang,
      dialogue,
      visible: state.visible,
      asleep: state.asleep,
      paused: state.paused,
      muted: state.muted,
      autoMode: state.autoMode,
      activeSuggestion: null,
      setActiveSuggestion: () => {},
      noteTyping: () => {},
      noteCommand: () => {},
      playAnimation: a => animations.push(a),
      setExpression: e => expressions.push(e),
      quip: () => {},
      speakVoice: () => {},
      navigateToAnchor: () => {},
      moveToAndSpeak: (anchor, text, opts) => bubbles.push({ anchor, text, opts }),
      persistModel: () => {},
    })
    const pip = {
      visible: state.visible,
      asleep: state.asleep,
      muted: state.muted,
      paused: state.paused,
      autoMode: state.autoMode,
      tutor: engines.tutor,
      mood: engines.emotion.getState(),
      observeTerminalResult: bridge.observeTerminalResult,
      recordTerminalCommand: bridge.recordTerminalCommand,
      notifyClearCommand: bridge.notifyClearCommand,
    }
    terminal = mod.useTerminalExecute({
      isLocked: state.isLocked,
      config,
      soundEnabled: false,
      onToggleSound: () => {},
      history,
      lang: state.lang,
      selectingRoom: false,
      rooms: mod.ROOM_REGISTRY,
      pushCommand: cmd => history.push(cmd),
      makeLines,
      setLines,
      setInput,
      closeOptions: () => {},
      setVisibleBootCount: () => {},
      inputRef: { current: null },
      onOpenSelector: () => {},
      onCloseSelector: () => {},
      setLang: l => { state.lang = l },
      onSelectRoom: () => {},
      pip,
    })
    mod.FakeReact.__flushEffects()
  }

  mod.FakeReact.__resetHooks()
  render()

  return {
    engines,
    refs,
    state,
    render,
    execute: raw => {
      input = raw
      terminal.execute(raw)
    },
    getLines: () => lines,
    getInput: () => input,
    getPipLines: () => lines.filter(l => l.text.startsWith('PIP:')),
    expressions,
    animations,
    bubbles,
    feltKinds,
    unmount: () => mod.FakeReact.__unmount(),
  }
}

async function flushMicrotasks(rounds = 8) {
  for (let i = 0; i < rounds; i++) await Promise.resolve()
}

test('Prompt talk (cold start): first sentence is understood, felt as what it is, and answered exactly once', async () => {
  const cases = [
    ['i love you', 'say_love', null],
    ['you are stupid', 'say_insult', null],
    ['sorry', 'say_sorry', null],
    ['how do i enter room 01', 'pip_command', 'join lab'],
  ]

  for (const [sentence, expectedKind, expectedCmd] of cases) {
    const mod = await loadPromptHarness({ mode: 'normal' })
    assert.equal(mod.getIntentModelLoadState(), 'idle')
    const session = mountPromptSession(mod)

    session.execute(sentence)
    assert.equal(session.getInput(), '', `${sentence}: prompt must clear immediately`)
    await flushMicrotasks()

    assert.equal(mod.isIntentModelReady(), true, `${sentence}: model must load on demand`)
    assert.deepEqual(session.feltKinds, [expectedKind], `${sentence}: must be felt once as ${expectedKind}`)
    assert.equal(session.engines.emotion.feltCount, 1, `${sentence}: emotion engine must feel it once`)
    assert.equal(session.getPipLines().length, 1, `${sentence}: must be answered once in Terminal`)
    assert.doesNotMatch(session.getPipLines()[0].text, /I don't know/, `${sentence}: must not fall back to unknown`)
    assert.equal(session.bubbles.length, 1, `${sentence}: must be said once in the bubble`)
    if (expectedCmd) {
      assert.equal(session.bubbles[0].opts?.command, expectedCmd, `${sentence}: bubble must suggest ${expectedCmd}`)
      assert.ok(session.getPipLines()[0].text.includes(expectedCmd), `${sentence}: Terminal reply must name ${expectedCmd}`)
      assert.equal(session.expressions.at(-1), 'happy', `${sentence}: question face must follow PIP feeling`)
    }
    assert.equal(session.refs.recentErrorCount.current, 0, `${sentence}: must not count as a command error`)
    assert.equal(session.engines.tutor.getBktSnapshot().skills.error_recovery.errorCount, 0)
    session.unmount()
  }
})

test('Prompt talk: mistyped commands and muted/hidden/asleep/tutor-off PIP load nothing', async () => {
  for (const slip of ['hlep', 'jion lab']) {
    const mod = await loadPromptHarness({ mode: 'normal' })
    const session = mountPromptSession(mod)
    session.execute(slip)
    await flushMicrotasks()
    assert.equal(mod.getIntentModelLoadState(), 'idle', `slip "${slip}" must not fetch the intent model`)
    assert.deepEqual(session.feltKinds, ['command_err'], `slip "${slip}" stays a command error`)
    assert.equal(session.getPipLines().length, 1)
    session.unmount()
  }

  for (const [label, overrides] of [
    ['muted', { muted: true }],
    ['hidden', { visible: false }],
    ['asleep', { asleep: true }],
    ['tutor off', { tutorEnabled: false }],
  ]) {
    const mod = await loadPromptHarness({ mode: 'normal' })
    const session = mountPromptSession(mod, overrides)
    session.execute('i love you')
    await flushMicrotasks()
    assert.equal(mod.getIntentModelLoadState(), 'idle', `${label}: must not fetch the intent model`)
    session.unmount()
  }
})

test('Prompt talk: failed model load answers as today once without waiting', async () => {
  const mod = await loadPromptHarness({ mode: 'fail' })
  const session = mountPromptSession(mod)

  session.execute('i love you')
  await flushMicrotasks()

  assert.equal(mod.getIntentModelLoadState(), 'failed')
  assert.deepEqual(session.feltKinds, ['command_err'])
  assert.equal(session.getPipLines().length, 1)
  assert.match(session.getPipLines()[0].text, /I don't know 'i love you'/)
  assert.equal(session.bubbles.length, 1)
  session.unmount()
})

test('Prompt talk: slow model load falls back after timeout and ignores late completion; typing/duplicates/unmount while waiting are safe', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })

  // 1) Timeout after 2.5s falls back once; late load never double-fires
  const gate1 = '__slowIntentGate1'
  let resolveGate1 = null
  globalThis[gate1] = new Promise(r => { resolveGate1 = r })
  try {
    const mod = await loadPromptHarness({ mode: 'slow', gateKey: gate1 })
    const session = mountPromptSession(mod)

    session.execute('i love you')
    await flushMicrotasks()
    assert.equal(session.feltKinds.length, 0, 'must wait before feeling while model is loading')
    assert.equal(session.getPipLines().length, 0)

    t.mock.timers.tick(2500)
    assert.deepEqual(session.feltKinds, ['command_err'], 'slow load must fall back to command_err after 2.5s')
    assert.equal(session.getPipLines().length, 1)
    assert.match(session.getPipLines()[0].text, /I don't know 'i love you'/)
    assert.equal(session.bubbles.length, 1)

    // Late arrival must not judge or answer the timed-out line a second time
    resolveGate1()
    await flushMicrotasks()
    assert.equal(mod.isIntentModelReady(), true)
    assert.equal(session.feltKinds.length, 1, 'late model load must not feel the old line twice')
    assert.equal(session.getPipLines().length, 1, 'late model load must not answer the old line twice')
    assert.equal(session.bubbles.length, 1, 'late model load must not speak a second bubble')
    session.unmount()
  } finally {
    delete globalThis[gate1]
  }

  // 2) Duplicate submit ignored meanwhile; typing another command runs immediately and line keeps its place
  const gate2 = '__slowIntentGate2'
  let resolveGate2 = null
  globalThis[gate2] = new Promise(r => { resolveGate2 = r })
  try {
    const mod = await loadPromptHarness({ mode: 'slow', gateKey: gate2 })
    const session = mountPromptSession(mod)

    session.execute('i love you')
    session.execute('i love you')
    assert.equal(
      session.getLines().filter(l => l.text.includes('command not found: i love you')).length,
      1,
      'same waiting line must not be accepted twice meanwhile',
    )

    session.execute('about')
    assert.ok(session.getLines().some(l => l.text.includes('~$ about')), 'Terminal must not lock up while loading')

    resolveGate2()
    await flushMicrotasks()
    const texts = session.getLines().map(l => l.text)
    const errIdx = texts.findIndex(line => line.includes('command not found: i love you'))
    const pipIdx = texts.findIndex(line => line.startsWith('PIP:'))
    const aboutIdx = texts.findIndex(line => line.includes('~$ about'))
    assert.ok(errIdx >= 0 && pipIdx === errIdx + 1 && pipIdx < aboutIdx, `PIP reply must stay in place before 'about' (err=${errIdx}, pip=${pipIdx}, about=${aboutIdx})`)
    assert.deepEqual(session.feltKinds, ['command_ok', 'say_love'])
    session.unmount()
  } finally {
    delete globalThis[gate2]
  }

  // 3) Leaving the page (unmount) while waiting cancels timer and drops late completion safely
  const gate3 = '__slowIntentGate3'
  let resolveGate3 = null
  globalThis[gate3] = new Promise(r => { resolveGate3 = r })
  try {
    const mod = await loadPromptHarness({ mode: 'slow', gateKey: gate3 })
    const session = mountPromptSession(mod)

    session.execute('how do i enter room 01')
    session.unmount()
    t.mock.timers.tick(5000)
    resolveGate3()
    await flushMicrotasks()
    assert.equal(session.feltKinds.length, 0, 'unmounted session must not feel late results')
    assert.equal(session.getPipLines().length, 0, 'unmounted session must not write lines')
    assert.equal(session.bubbles.length, 0, 'unmounted session must not speak after unmount')
  } finally {
    delete globalThis[gate3]
  }
})

test('Prompt talk: two questions in a row are both answered without making PIP sulkier, while real unknown stays an error', async () => {
  const mod = await loadPromptHarness({ mode: 'normal' })
  await mod.loadIntentModel()
  const session = mountPromptSession(mod)

  const sulkyBefore = session.engines.emotion.getState().feelings.p.sulky
  session.execute('how do i enter room 01')
  session.execute('where is the camera')

  assert.equal(session.getPipLines().length, 2, 'both questions within 12s must be answered in Terminal')
  assert.equal(session.bubbles.length, 2, 'both questions within 12s must be answered in the bubble')
  assert.deepEqual(session.feltKinds, ['pip_command', 'pip_command'])
  assert.equal(session.refs.recentErrorCount.current, 0, 'understood questions must not add to recentErrorCount')
  assert.equal(session.engines.tutor.getBktSnapshot().skills.error_recovery.errorCount, 0, 'understood questions must not add BKT errorCount')
  assert.equal(session.engines.tutor.exportState().recentOutcomes.length, 0, 'understood questions must not add failed outcomes')
  assert.deepEqual(session.expressions, ['happy', 'happy'], 'question face must follow PIP feeling, never confused/annoyed')

  const sulkyAfterQuestions = session.engines.emotion.getState().feelings.p.sulky
  assert.ok(
    sulkyAfterQuestions <= sulkyBefore + 0.01,
    `two questions must not make PIP sulkier (before=${sulkyBefore.toFixed(4)}, after=${sulkyAfterQuestions.toFixed(4)})`,
  )

  // A real unknown word is still an error, raises sulky share, and starts the 12s cooldown
  session.execute('foobar')
  assert.equal(session.feltKinds.at(-1), 'command_err')
  assert.equal(session.refs.recentErrorCount.current, 1)
  assert.equal(session.engines.tutor.getBktSnapshot().skills.error_recovery.errorCount, 1)
  assert.equal(session.getPipLines().length, 3)
  assert.match(session.getPipLines()[2].text, /I don't know 'foobar'/)
  const sulkyAfterUnknown = session.engines.emotion.getState().feelings.p.sulky
  assert.ok(
    sulkyAfterUnknown > sulkyAfterQuestions + 0.1,
    `real unknown word must still feel like command_err and raise sulky (${sulkyAfterUnknown.toFixed(4)} vs ${sulkyAfterQuestions.toFixed(4)})`,
  )

  // Second real unknown within 12s stays throttled, while a question within the same 12s is still answered
  session.execute('bitcoin')
  assert.equal(session.feltKinds.at(-1), 'command_err')
  assert.equal(session.refs.recentErrorCount.current, 2)
  assert.equal(session.getPipLines().length, 3, 'second real error within 12s must stay throttled')

  session.execute('how do i enter room 01')
  assert.equal(session.feltKinds.at(-1), 'pip_command')
  assert.equal(session.getPipLines().length, 4, 'understood question must still be answered during the 12s error cooldown')
  assert.equal(session.bubbles.length, 4)

  // While PIP is sulky, an answered question follows that sulky feeling for its face
  const sulkySession = mountPromptSession(mod)
  const now = Date.now()
  sulkySession.engines.emotion.recordActivity({ kind: 'poke_spam', nowMs: now }, sulkySession.engines.internal.getState())
  sulkySession.engines.emotion.recordActivity({ kind: 'say_insult', nowMs: now + 100 }, sulkySession.engines.internal.getState())
  assert.equal(sulkySession.engines.emotion.getState().feelings.top, 'sulky')
  sulkySession.execute('how do i enter room 01')
  assert.equal(sulkySession.expressions.at(-1), 'annoyed', 'sulky PIP answering a question keeps its sulky face')
  sulkySession.unmount()
  session.unmount()
})

test('Review #1 & #6: visitor-set sleep ignores commands/room events until woken, and waking evaluates and publishes feelings at once', async () => {
  const prevDoc = globalThis.document
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {} }
  try {
    await withFakeWindow(async () => {
      resetPipMoodBridge()
      updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })

      const engines = createPipEngines()
      engines.storage = { backend: 'memory', async load() { return null }, async save() {}, async clear() {} }
      const refs = makeRefs()
      const dialogue = new PipDialogue()
      const animations = []
      const expressions = []
      const bubbles = []

      let learning = null
      let care = null
      let bridge = null
      const render = () => {
        const presence = getPipPresence()
        FakeReact.__beginRender()
        learning = usePipLearning(engines, dialogue)
        usePipRoomObserver(engines, refs, learning.persistModel, learning.syncSnapshot, learning.setLongTermMemory)
        care = usePipCare(engines, refs, {
          interfaceLang: 'en',
          dialogue,
          paused: false,
          setPausedState: () => {},
          setActiveSuggestion: () => {},
          setSpeechBubble: () => {},
          playAnimation: a => {
            if (getPipPresence().asleep && a !== 'sleep') return
            engines.machine.play(a, true)
            animations.push(a)
          },
          setExpression: e => expressions.push(e),
          quip: () => {},
          navigateToAnchor: () => {},
          moveToAndSpeak: (anchor, text, opts) => bubbles.push({ anchor, text, opts }),
          flashNote: () => {},
          persistModel: learning.persistModel,
          syncSnapshot: learning.syncSnapshot,
        })
        bridge = usePipTerminalBridge(engines, refs, {
          interfaceLang: 'en',
          dialogue,
          visible: presence.visible,
          asleep: presence.asleep,
          paused: false,
          muted: presence.muted,
          autoMode: presence.autoMode,
          activeSuggestion: null,
          setActiveSuggestion: () => {},
          noteTyping: () => {},
          noteCommand: () => {},
          playAnimation: a => {
            if (getPipPresence().asleep && a !== 'sleep') return
            engines.machine.play(a, true)
            animations.push(a)
          },
          setExpression: e => expressions.push(e),
          quip: () => {},
          speakVoice: () => {},
          navigateToAnchor: () => {},
          moveToAndSpeak: (anchor, text, opts) => bubbles.push({ anchor, text, opts }),
          persistModel: learning.persistModel,
        })
        FakeReact.__flushEffects()
      }

      FakeReact.__resetHooks()
      render()
      await flushMicrotasks()
      render()

      // Put PIP to sleep as the visitor
      care.sleepPip()
      render()
      assert.equal(getPipPresence().asleep, true)
      assert.equal(engines.emotion.isSleeping(), true)
      const feltWhileAsleep = engines.emotion.feltCount
      const animsBefore = animations.length
      const exprsBefore = expressions.length

      // Commands, typos, hover and Room 01 events while visitor has PIP asleep must neither wake feelings nor react
      bridge.recordTerminalCommand('about', 'ok')
      bridge.observeTerminalResult('about', false, 'en')
      bridge.observeTerminalResult('foobar', true, 'en')
      care.handleHoverPip()
      softlabCore.events.emit('room.enter', 'vision', { roomId: 'node_01' })
      softlabCore.events.emit('room.workspace.opened', 'vision', { workspace: 'cv_library' })
      softlabCore.events.emit('camera.started', 'vision', {})
      render()

      assert.equal(engines.emotion.isSleeping(), true, 'commands and room events must not clear sleeping while visitor has PIP asleep')
      assert.equal(engines.emotion.feltCount, feltWhileAsleep, 'no awake event may be stepped into the network while asleep')
      assert.equal(learning.mood.mood, 'tired', 'mood must stay tired while asleep')
      assert.equal(learning.mood.emotion3d?.emotion, 'sleepy', '3D emotion must stay sleepy while asleep')
      assert.match(learning.mood.reason.en, /sleepy|recharge|nap|zzz/i, 'mood reason (and button aria-label) must stay sleeping')
      assert.equal(animations.length, animsBefore, 'asleep PIP must not play awake animations')
      assert.equal(expressions.length, exprsBefore, 'asleep PIP must not change expression')
      assert.equal(bubbles.length, 0, 'asleep PIP must not open speech bubbles')

      const fakePipCtx = {
        visible: true,
        asleep: true,
        muted: false,
        autoMode: true,
        paused: false,
        reducedMotion: false,
        theme: 'day',
        currentAnimation: 'sleep',
        currentExpression: 'sleeping',
        mood: learning.mood,
        snapshot: learning.snapshot,
        longTermMemory: learning.longTermMemory,
        roomObserveEnabled: true,
        tutor: engines.tutor,
      }
      const feelLines = executePipCommand(['interact', 'feel'], 'en', fakePipCtx).map(l => l.text).join('\n')
      const statusLines = executePipCommand(['dev', 'status'], 'en', fakePipCtx).map(l => l.text).join('\n')
      assert.match(feelLines, /sleepy|recharge|nap|zzz/i, 'pip interact feel must say it sleeps')
      assert.match(statusLines, /mood\s+tired/i, 'pip dev status must report tired mood while asleep')
      assert.match(statusLines, /sleepy|recharge|nap|zzz/i, 'pip dev status mood note must say it sleeps')

      FakeReact.__unmount()

      // Review #6: after reload while asleep, waking via rousePip / showPip evaluates feelings and publishes them immediately
      resetPipMoodBridge()
      updatePipPresence({ visible: false, asleep: true, muted: false, autoMode: false })
      const engines2 = createPipEngines()
      engines2.storage = { backend: 'memory', async load() { return null }, async save() {}, async clear() {} }
      let learning2 = null
      let care2 = null
      const render2 = () => {
        FakeReact.__beginRender()
        learning2 = usePipLearning(engines2, dialogue)
        care2 = usePipCare(engines2, makeRefs(), {
          interfaceLang: 'en',
          dialogue,
          paused: false,
          setPausedState: () => {},
          setActiveSuggestion: () => {},
          setSpeechBubble: () => {},
          playAnimation: () => {},
          setExpression: () => {},
          quip: () => {},
          navigateToAnchor: () => {},
          moveToAndSpeak: () => {},
          flashNote: () => {},
          persistModel: learning2.persistModel,
          syncSnapshot: learning2.syncSnapshot,
        })
        FakeReact.__flushEffects()
      }
      FakeReact.__resetHooks()
      render2()
      await flushMicrotasks()
      render2()

      assert.equal(getPipMood().mood, 'tired')
      assert.match(getPipMood().reason.en, /nap|zzz/i)

      const published = []
      const unsub = watchPipMood(st => published.push(st))
      care2.showPip()
      render2()
      unsub()

      assert.equal(engines2.emotion.isSleeping(), false, 'showPip must clear sleeping')
      assert.ok(published.length >= 1, 'waking via rousePip/showPip must immediately publish updated feelings')
      assert.notEqual(getPipMood().mood, 'tired', 'published mood must no longer be stuck on tired after waking')
      assert.doesNotMatch(getPipMood().reason.en, /nap|zzz/i, 'published reason must no longer say sleeping after waking')
      assert.notEqual(learning2.mood.mood, 'tired', 'React mood state must update immediately on wake')

      FakeReact.__unmount()

      // Regression: waking from visitor-set sleep at late night (02:00) must also leave tired/sleepy,
      // because the network itself rates awake 82%-battery PIP as happy rather than sleepy.
      resetPipMoodBridge()
      updatePipPresence({ visible: false, asleep: true, muted: false, autoMode: false })
      const nightMs = new Date(2026, 5, 15, 2, 0, 0).getTime()
      const prevNow = Date.now
      Date.now = () => nightMs
      try {
        const enginesNight = createPipEngines()
        enginesNight.storage = { backend: 'memory', async load() { return null }, async save() {}, async clear() {} }
        let learningNight = null
        let careNight = null
        const renderNight = () => {
          FakeReact.__beginRender()
          learningNight = usePipLearning(enginesNight, dialogue)
          careNight = usePipCare(enginesNight, makeRefs(), {
            interfaceLang: 'en',
            dialogue,
            paused: false,
            setPausedState: () => {},
            setActiveSuggestion: () => {},
            setSpeechBubble: () => {},
            playAnimation: () => {},
            setExpression: () => {},
            quip: () => {},
            navigateToAnchor: () => {},
            moveToAndSpeak: () => {},
            flashNote: () => {},
            persistModel: learningNight.persistModel,
            syncSnapshot: learningNight.syncSnapshot,
          })
          FakeReact.__flushEffects()
        }
        FakeReact.__resetHooks()
        renderNight()
        await flushMicrotasks()
        renderNight()
        assert.equal(getPipMood().mood, 'tired')
        careNight.showPip()
        renderNight()
        assert.equal(enginesNight.emotion.isSleeping(), false)
        assert.notEqual(getPipMood().mood, 'tired', 'waking at 02:00 must not stay stuck on tired due to sleep hysteresis')
        assert.notEqual(learningNight.mood.mood, 'tired')
        FakeReact.__unmount()
      } finally {
        Date.now = prevNow
      }

      updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
    })
  } finally {
    globalThis.document = prevDoc
  }
})

test('Review #2: waking 2D PIP opens closed eyes at once regardless of how it was woken', async () => {
  await withFakeWindow(({ activeTimeouts }) => {
    updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
    const engines = createPipEngines()
    const refs = makeRefs()
    let latest = null

    const render = () => {
      FakeReact.__beginRender()
      latest = usePipMotion(engines, refs, getPipPresence().asleep)
      FakeReact.__flushEffects()
    }

    FakeReact.__resetHooks()
    render()

    const putToSleepLikeRequestRest = () => {
      latest.setExpression('sleeping')
      updatePipPresence({ asleep: true })
      latest.playAnimation('sleep')
      render()
      assert.equal(latest.currentExpression, 'sleeping')
      assert.equal(latest.currentAnimation, 'sleep')
    }

    // 1) Woken via wakePip (rousePip + wake_up)
    putToSleepLikeRequestRest()
    rousePip()
    latest.playAnimation('wake_up')
    render()
    render()
    assert.equal(latest.currentExpression, 'neutral', 'wake_up must clear sleeping expression immediately without waiting 3.2s')
    assert.equal(activeTimeouts().length, 0)

    // 2) Woken via showPip / play dance (rousePip + dance)
    putToSleepLikeRequestRest()
    rousePip()
    latest.playAnimation('dance')
    render()
    render()
    assert.equal(latest.currentExpression, 'neutral', 'waking into dance must clear sleeping expression immediately')

    // 3) Woken via rousePip alone (e.g. Room 01 dock or tour without calling playAnimation)
    putToSleepLikeRequestRest()
    rousePip()
    render()
    render()
    assert.notEqual(latest.currentAnimation, 'sleep', 'waking via rousePip alone must exit sleep animation')
    assert.equal(latest.currentExpression, 'neutral', 'waking via rousePip alone must open eyes immediately')

    FakeReact.__unmount()
    updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
  })
})

test('Review #3: chair nap and stepped-off dock clicks pat/poke without plugged-in grumble; live docked charging grumbles', async () => {
  const visionSrc = await readFile(new URL('../src/room3d/lab/VisionRoom.tsx', import.meta.url), 'utf8')
  const sceneSrc = await readFile(new URL('../src/room3d/scene/RoomScene.tsx', import.meta.url), 'utf8')
  // Nap still charges battery as before in RoomScene
  assert.match(sceneSrc, /const isCharging = isSleeping \|\| buddy\.docked\(\)/, 'chair nap must keep charging battery')

  await withFakeWindow(() => {
    globalThis.window.matchMedia = () => ({ matches: false })
    updatePipPresence({ visible: true, asleep: false, muted: false, autoMode: true })
    resetPipMoodBridge()

    const buddy = createDeskBuddy({
      stops: buddyMap.buddyStops,
      paths: buddyMap.buddyPaths,
      surfaceBelow: buddyMap.surfaceBelow,
      viewYaw: buddyMap.buddyViewYaw,
      height: workstationLayout.buddyHeight,
      dock: { reach: workstationLayout.buddyDockReach },
      seed: 11,
    })
    const room = new THREE.Group()
    room.add(buddy.object)
    const petEvents = []
    const buddyLiveRef = { current: true }
    const gl = { domElement: { style: { cursor: '' }, addEventListener() {}, removeEventListener() {} } }
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 50)
    const parts = { room, buddy, dock: { update: () => false, rest() {} } }

    let picking = null
    FakeReact.__resetHooks()
    FakeReact.__beginRender()
    picking = useRoomPicking({
      visible: true,
      paused: false,
      revealStage: 'active',
      view: 'room',
      activeHotspotId: null,
      parts,
      motion: { hoverDoor() {}, cycleBlind() {}, cycleChair() {}, toggleDrawer() {}, water() {}, flashCar() {}, armSequence() {}, toggleSolder() {}, togglePcb() {}, openDoor() {} },
      reducedMotion: false,
      hoverHighlightRef: { current: null },
      buddyLiveRef,
      controls: { current: null },
      camera,
      size: { width: 800, height: 600 },
      gl,
      events: {},
      invalidate: () => {},
      drawSoon: () => {},
      domHoverSetterRef: { current: null },
      pointerMissedRef: { current: null },
      onPetPip: (stage, chargingInDock) => petEvents.push({ stage, chargingInDock }),
    })
    FakeReact.__flushEffects()

    const clickBuddy = () => {
      picking.roomHandlers.onClick({
        pointerType: 'mouse',
        delta: 0,
        intersections: [{ object: buddy.object }],
        stopPropagation() {},
      })
    }

    // 1) Standing in dock with energy < 1 (even if stale charging flag is false) -> live docked charging grumble
    publishPipBattery(0.6, false)
    assert.equal(buddy.docked(), true)
    clickBuddy()
    assert.equal(petEvents.length, 1)
    assert.equal(petEvents[0].chargingInDock, true, 'standing in dock with battery < 100% must report chargingInDock=true')

    // 2) Standing in dock at 100% full -> not charging, normal pat
    publishPipBattery(1.0, false)
    clickBuddy()
    assert.equal(petEvents.length, 2)
    assert.equal(petEvents[1].chargingInDock, false, 'docked at 100% full must not grumble')

    // 3) Just stepped off dock while stale 3s charging flag is still true -> NOT chargingInDock
    publishPipBattery(0.6, true)
    buddy.toggleDock(1)
    buddy.update(1.1)
    assert.equal(buddy.docked(), false)
    clickBuddy()
    assert.equal(petEvents.length, 3)
    assert.equal(petEvents[2].chargingInDock, false, 'stepping off dock must not grumble even if 3s charging flag is still true')

    // 4) Napping on the chair while 3s charging flag is true -> wakes and is NOT chargingInDock
    let t = 2
    buddy.visit(buddyMap.NAP_STOP, t)
    for (; t < 60 && buddy.standingAt() !== buddyMap.NAP_STOP; t += 0.05) buddy.update(t)
    assert.equal(buddy.standingAt(), buddyMap.NAP_STOP)
    const pose = CHAIR_POSES[0]
    const seat = buddyMap.chairSeatAt(pose.x, pose.z, pose.yaw)
    const started = buddy.nap({ length: 22, seat: () => seat, spot: buddyMap.napSpot }, t)
    assert.equal(started, true)
    for (; t < 90 && !buddy.asleep(); t += 0.05) buddy.update(t)
    assert.equal(buddy.asleep(), true, 'buddy must be asleep on chair')
    assert.equal(buddy.docked(), false, 'chair nap is not docked')
    publishPipBattery(0.6, true)
    clickBuddy()
    assert.equal(petEvents.length, 4)
    assert.equal(petEvents[3].chargingInDock, false, 'clicking chair nap must not grumble')
    buddy.update(t + 0.1)
    assert.equal(buddy.asleep(), false, 'clicking chair nap must wake PIP')

    // VisionRoom handlePetPip must gate on live chargingInDock, not stale getPipBattery().charging
    const petBlock = visionSrc.slice(visionSrc.indexOf('const handlePetPip'), visionSrc.indexOf('const handleSelectInteractive'))
    assert.doesNotMatch(petBlock, /getPipBattery\(\)\.charging|pipRef\.current\.charging/, 'handlePetPip must not use stale 3s charging flag')

    FakeReact.__unmount()
    resetPipMoodBridge()
  })
})

test('Review #4: PipRoomShellContext stays identical across PIP snapshots and VisionRoomShell subscribes only to it', async () => {
  const visionSrc = await readFile(new URL('../src/room3d/lab/VisionRoom.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(visionSrc, /\busePip\(/, 'VisionRoomShell must not subscribe to full usePip() context')
  assert.match(visionSrc, /\busePipRoomShell\(/, 'VisionRoomShell must subscribe to narrow usePipRoomShell() context')

  // Build PipContext with a fake React that records values passed to each Context.Provider
  const PROVIDER_REACT = `
    ${FAKE_REACT_SOURCE}
    export const __providers = []
    export function __clearProviders() { __providers.length = 0 }
    function walk(node) {
      if (!node || typeof node !== 'object') return
      if (node.type && node.type._ctx) {
        __providers.push({ ctx: node.type._ctx, value: node.props.value })
      }
      const ch = node.props?.children
      if (Array.isArray(ch)) ch.forEach(walk)
      else walk(ch)
    }
    export function __renderTree(el) { __clearProviders(); walk(el) }
    export function createContext(defaultValue) {
      const ctx = { _default: defaultValue }
      const Provider = () => null
      Provider._ctx = ctx
      ctx.Provider = Provider
      return ctx
    }
  `
  const { outputFiles: ctxBundle } = await build({
    stdin: {
      contents: `
        export * as FakeReact from 'react';
        export { PipProvider, usePip, usePipRoomShell } from './src/pip/PipContext';
      `,
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: 'node',
    plugins: [
      {
        name: 'fake-react-provider',
        setup(b) {
          b.onResolve({ filter: /^react$/ }, () => ({ path: 'fake-react', namespace: 'fake-react' }))
          b.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({ path: 'fake-jsx', namespace: 'fake-jsx' }))
          b.onResolve({ filter: /\/i18n$/ }, () => ({ path: 'fake-i18n', namespace: 'fake-i18n' }))
          b.onLoad({ filter: /.*/, namespace: 'fake-react' }, () => ({
            // Replace createContext from FAKE_REACT_SOURCE cleanly by appending override via local wrapper
            contents: PROVIDER_REACT.replace('export function createContext(defaultValue) { return { _default: defaultValue, Provider: () => null } }', ''),
            loader: 'js',
          }))
          b.onLoad({ filter: /.*/, namespace: 'fake-jsx' }, () => ({
            contents: `
              export const Fragment = Symbol('Fragment')
              export function jsx(type, props) { return { type, props } }
              export const jsxs = jsx
            `,
            loader: 'js',
          }))
          b.onLoad({ filter: /.*/, namespace: 'fake-i18n' }, () => ({
            contents: `export function useI18n() { return { lang: 'en', setLang() {}, t: {} } }`,
            loader: 'js',
          }))
        },
      },
    ],
    write: false,
    format: 'esm',
  })
  const ctxMod = await import(`data:text/javascript;base64,${Buffer.from(ctxBundle[0].text).toString('base64')}`)

  const prevDoc = globalThis.document
  globalThis.document = { hidden: false, visibilityState: 'visible', addEventListener() {}, removeEventListener() {} }
  let mqMatches = false
  const mqListeners = new Set()
  try {
    await withFakeWindow(async () => {
      globalThis.window.addEventListener = () => {}
      globalThis.window.removeEventListener = () => {}
      globalThis.window.matchMedia = () => ({
        get matches() { return mqMatches },
        addEventListener(_ev, fn) { mqListeners.add(fn) },
        removeEventListener(_ev, fn) { mqListeners.delete(fn) },
      })

      const renderProvider = () => {
        ctxMod.FakeReact.__beginRender()
        const tree = ctxMod.PipProvider({ children: null })
        ctxMod.FakeReact.__renderTree(tree)
        ctxMod.FakeReact.__flushEffects()
        const full = ctxMod.FakeReact.__providers.find(p => p.value && 'snapshot' in p.value)?.value
        const shell = ctxMod.FakeReact.__providers.find(p => p.value && 'reducedMotion' in p.value && !('snapshot' in p.value))?.value
        return { full, shell }
      }

      ctxMod.FakeReact.__resetHooks()
      const first = renderProvider()
      assert.ok(first.full, 'full PipContext must be provided')
      assert.ok(first.shell, 'narrow PipRoomShellContext must be provided')

      // Trigger snapshots (3s room energy ticks & hover) and re-render
      first.full.tickEnergy(3, { isSleeping: false, isMoving: true })
      const second = renderProvider()
      assert.notEqual(second.full, first.full, 'full PipContext value changes on snapshot')
      assert.equal(second.shell, first.shell, 'PipRoomShellContext value must stay identical across tickEnergy snapshot')

      second.full.handleHoverPip()
      const third = renderProvider()
      assert.notEqual(third.full, second.full, 'full PipContext value changes on hover snapshot')
      assert.equal(third.shell, first.shell, 'PipRoomShellContext value must stay identical across hover snapshot')
      assert.equal(third.shell.handleHeadPat, first.shell.handleHeadPat, 'handleHeadPat must be stable')
      assert.equal(third.shell.handlePokeAnnoy, first.shell.handlePokeAnnoy, 'handlePokeAnnoy must be stable')

      // Toggling OS reducedMotion must update PipRoomShellContext while keeping handlers stable
      mqMatches = true
      for (const fn of mqListeners) fn()
      const fourth = renderProvider()
      assert.notEqual(fourth.shell, third.shell, 'PipRoomShellContext must update when reducedMotion changes')
      assert.equal(fourth.shell.reducedMotion, true)
      assert.equal(fourth.shell.handleHeadPat, first.shell.handleHeadPat)
      assert.equal(fourth.shell.handlePokeAnnoy, first.shell.handlePokeAnnoy)

      ctxMod.FakeReact.__unmount()
    })
  } finally {
    globalThis.document = prevDoc
  }
})

test('Review #8: waiting intent sentence is dropped when Terminal locks or a button starts typing a command', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })

  // 1) Locking the Terminal (e.g. clicking a room card) drops a waiting sentence
  const gateLock = '__slowIntentGateLock'
  let resolveLock = null
  globalThis[gateLock] = new Promise(r => { resolveLock = r })
  try {
    const mod = await loadPromptHarness({ mode: 'slow', gateKey: gateLock })
    const session = mountPromptSession(mod)

    session.execute('how do i enter room 01')
    await flushMicrotasks()
    assert.equal(session.getPipLines().length, 0)

    session.state.isLocked = true
    session.render()

    resolveLock()
    await flushMicrotasks()
    t.mock.timers.tick(5000)

    assert.equal(session.feltKinds.length, 0, 'locked Terminal must drop waiting sentence without feeling it')
    assert.equal(session.getPipLines().length, 0, 'locked Terminal must not print PIP lines over loading screen')
    assert.equal(session.bubbles.length, 0, 'locked Terminal must not pop a bubble over loading screen')
    session.unmount()
  } finally {
    delete globalThis[gateLock]
  }

  // 2) Clicking a button that auto-types a command (press('join lab')) drops a waiting sentence immediately
  const gatePress = '__slowIntentGatePress'
  let resolvePress = null
  globalThis[gatePress] = new Promise(r => { resolvePress = r })
  const prevWin = globalThis.window
  globalThis.window = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout }
  try {
    const mod = await loadPromptHarness({ mode: 'slow', gateKey: gatePress })
    const engines = mod.createPipEngines()
    const refs = makeRefs()
    const dialogue = new mod.PipDialogue()
    let lines = []
    let input = ''
    let nextLineId = 0
    const bubbles = []
    const feltKinds = []
    const origRecord = engines.emotion.recordActivity.bind(engines.emotion)
    engines.emotion.recordActivity = (sig, internal) => {
      feltKinds.push(sig.kind)
      return origRecord(sig, internal)
    }
    const makeLines = items => items.map(item => ({ ...item, id: `ln-${++nextLineId}` }))
    const setLines = updater => { lines = typeof updater === 'function' ? updater(lines) : updater }
    const setInput = val => { input = val }
    const config = {
      state: 'ready',
      controls: {},
      health: { mode: 'lite', api: 'offline', adminAvailable: false, frontend: 'online', pipMl: 'online', database: 'unconfigured', supabase: 'unconfigured', analytics: 'unconfigured', consecutiveFailures: 0, nextRetryMs: 0, lastErrorKind: null },
    }
    let terminal = null
    let pressed = null
    const render = () => {
      mod.FakeReact.__beginRender()
      const bridge = mod.usePipTerminalBridge(engines, refs, {
        interfaceLang: 'en',
        dialogue,
        visible: true,
        asleep: false,
        paused: false,
        muted: false,
        autoMode: true,
        activeSuggestion: null,
        setActiveSuggestion: () => {},
        noteTyping: () => {},
        noteCommand: () => {},
        playAnimation: () => {},
        setExpression: () => {},
        quip: () => {},
        speakVoice: () => {},
        navigateToAnchor: () => {},
        moveToAndSpeak: (anchor, text, opts) => bubbles.push({ anchor, text, opts }),
        persistModel: () => {},
      })
      const pip = {
        visible: true,
        asleep: false,
        muted: false,
        paused: false,
        autoMode: true,
        tutor: engines.tutor,
        mood: engines.emotion.getState(),
        observeTerminalResult: bridge.observeTerminalResult,
        recordTerminalCommand: bridge.recordTerminalCommand,
        notifyClearCommand: bridge.notifyClearCommand,
        notifyTyping: bridge.notifyTyping,
        registerCommandRunner: bridge.registerCommandRunner,
      }
      terminal = mod.useTerminalExecute({
        isLocked: false,
        config,
        soundEnabled: false,
        onToggleSound: () => {},
        history: [],
        lang: 'en',
        selectingRoom: false,
        rooms: mod.ROOM_REGISTRY,
        pushCommand: () => {},
        makeLines,
        setLines,
        setInput,
        closeOptions: () => {},
        setVisibleBootCount: () => {},
        inputRef: { current: null },
        onOpenSelector: () => {},
        onCloseSelector: () => {},
        setLang: () => {},
        onSelectRoom: () => {},
        pip,
      })
      pressed = mod.usePressedCommand({
        reducedMotion: false,
        booted: true,
        skipBoot: () => {},
        setInput,
        closeOptions: () => {},
        execute: terminal.execute,
        pip,
        onStart: terminal.cancelPendingIntentWaits,
      })
      mod.FakeReact.__flushEffects()
    }
    mod.FakeReact.__resetHooks()
    render()

    terminal.execute('how do i enter room 01')
    await flushMicrotasks()
    // Button starts auto-typing 'join lab' before the model resolves
    pressed.press('join lab')
    render()
    assert.equal(pressed.locked, true, 'press must begin auto-typing')

    resolvePress()
    await flushMicrotasks()
    // Still mid-auto-typing (~220ms press + ~560ms typing < 1100ms), waiting sentence must already be dropped
    t.mock.timers.tick(300)
    assert.equal(feltKinds.length, 0, 'waiting sentence must be dropped as soon as button starts typing')
    assert.equal(lines.filter(l => l.text.startsWith('PIP:')).length, 0, 'dropped sentence must not print PIP reply')
    assert.equal(bubbles.length, 0, 'dropped sentence must not speak a bubble')
    assert.ok(input.length > 0, 'button auto-typing should still be in progress')

    mod.FakeReact.__unmount()
  } finally {
    globalThis.window = prevWin
    delete globalThis[gatePress]
  }
})

test('Review #9: bare-prompt command questions and misspelled-command sentences answer like pip ask', async () => {
  const cases = [
    ['what does neofetch do', 'en', 'neofetch', /Show Softlab OS version/i],
    ['syntax for joinroom', 'en', 'joinroom', /syntax\s+join lab/i],
    ['giải thích lệnh about', 'vi', 'about', /about:.*Softlab/i],
    ['i typed histroy and it failed', 'en', 'history', /history/i],
    ['mình gõ nhầm neoftech', 'vi', 'neofetch', /neofetch/i],
  ]

  for (const [query, lang, expectedCmd, detailPattern] of cases) {
    const mod = await loadPromptHarness({ mode: 'normal' })
    await mod.loadIntentModel()
    const session = mountPromptSession(mod, { lang })
    const askRef = session.engines.tutor.ask(query, lang)
    assert.equal(askRef.suggestedCommand, expectedCmd, `sanity: pip ask "${query}" suggests ${expectedCmd}`)

    session.execute(query)
    const allTexts = session.getLines().map(l => l.text)
    const errIdx = allTexts.findIndex(line => line.includes(query) && !line.includes('~$'))
    const replyLines = allTexts.slice(errIdx + 1)
    const joined = replyLines.join('\n')

    assert.equal(session.bubbles.length, 1, `"${query}": must show one suggestion bubble`)
    assert.equal(session.bubbles[0].opts?.command, expectedCmd, `"${query}": bubble must suggest ${expectedCmd}, not help`)
    assert.match(joined, detailPattern, `"${query}": bare-prompt reply must include pip ask detail lines, got:\n${joined}`)
    assert.equal(replyLines.length, askRef.lines.length, `"${query}": bare-prompt line count must match pip ask (${replyLines.length} vs ${askRef.lines.length})`)
    // Every detail line after the lead line must match pip ask verbatim
    for (let i = 1; i < askRef.lines.length; i++) {
      assert.equal(replyLines[i], askRef.lines[i].text, `"${query}": detail line ${i} must match pip ask`)
    }
    assert.equal(session.refs.recentErrorCount.current, 0, `"${query}": must not count as a command error`)
    session.unmount()
  }
})

test("a sentence to PIP that is no pip command ('pip, how are you') is felt, even after an earlier pip command", () => {
  const engines = createPipEngines()
  const refs = makeRefs()
  const dialogue = new PipDialogue()
  FakeReact.__resetHooks()
  FakeReact.__beginRender()
  const bridge = usePipTerminalBridge(engines, refs, {
    interfaceLang: 'en', dialogue, visible: true, asleep: false, paused: false, muted: false, autoMode: true,
    activeSuggestion: null, setActiveSuggestion: () => {}, noteTyping: () => {}, noteCommand: () => {},
    playAnimation: () => {}, setExpression: () => {}, quip: () => {}, speakVoice: () => {},
    navigateToAnchor: () => {}, moveToAndSpeak: () => {}, persistModel: () => {},
  })
  FakeReact.__flushEffects()

  // An earlier pip command, felt once its answer is known; then something else PIP feels.
  bridge.recordTerminalCommand('pip status', 'ok')
  bridge.observeTerminalResult('pip status', false, 'en')
  engines.emotion.recordActivity({ kind: 'head_pat', nowMs: Date.now() }, engines.internal.getState())

  // 'pip,' is no command: the prompt says so, and the corrector hears small talk.
  engines.tutor.observeTerminalExecution = () => ({
    lessonCompleted: null,
    correction: { kind: 'unsupported', suggestedCommand: null, smallTalkTopic: 'say:how_are_you', reason: { vi: '', en: '' } },
    feedbackLines: [],
    animation: 'head_tilt',
  })
  const before = engines.emotion.feltCount
  bridge.recordTerminalCommand('pip, how are you', 'error')
  bridge.observeTerminalResult('pip, how are you', true, 'en')
  assert.equal(engines.emotion.feltCount, before + 1, 'the question to PIP must reach its feelings once')
  FakeReact.__unmount()
})
