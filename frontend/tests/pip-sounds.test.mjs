import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/ui/pipVoice'
      export * from './src/pip/body/buddySounds'
      export * from './src/pip/presence'
      export * from './src/pip/moodBridge'
      export { PIP_3D_EMOTION_IDS } from './src/pip/autonomy/emotionEngine'
      export { createDeskBuddy } from './src/pip/body/deskBuddy'
      export { musicEngine } from './src/room3d/lab/music/musicEngine'
      export * as map from './src/room3d/scene/buddyMap'
      export * as layout from './src/room3d/scene/workstationLayout'
      export { CHAIR_POSES } from './src/room3d/scene/roomMotion'
    `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false}' },
  bundle: true,
  platform: 'node',
  write: false,
  format: 'esm',
})

const bundleSource = outputFiles[0].text
let loadCounter = 0

function createFakeAudioEnv({ initialState = 'running' } = {}) {
  const contexts = []
  const listeners = new Map()

  class FakeAudioParam {
    constructor(initial = 0) {
      this.value = initial
      this.events = []
    }
    setValueAtTime(value, at) {
      this.value = value
      this.events.push({ kind: 'set', value, at })
    }
    linearRampToValueAtTime(value, at) {
      this.value = value
      this.events.push({ kind: 'linear', value, at })
    }
    exponentialRampToValueAtTime(value, at) {
      this.value = value
      this.events.push({ kind: 'exp', value, at })
    }
    cancelScheduledValues(at) {
      this.events.push({ kind: 'cancel', at })
    }
  }

  class FakeAudioContext {
    constructor() {
      this.state = initialState
      this.currentTime = 0
      this.destination = { kind: 'destination' }
      this.oscillators = []
      this.gains = []
      this.resumeCalls = 0
      contexts.push(this)
    }
    createOscillator() {
      const node = {
        type: 'sine',
        frequency: new FakeAudioParam(440),
        connectedTo: null,
        startAt: null,
        stopAt: null,
        stopHistory: [],
        connect(dest) {
          this.connectedTo = dest
          return dest
        },
        start(at = 0) {
          this.startAt = at
        },
        stop(at = 0) {
          this.stopAt = at
          this.stopHistory.push(at)
        },
      }
      this.oscillators.push(node)
      return node
    }
    createGain() {
      const node = {
        gain: new FakeAudioParam(1),
        connectedTo: null,
        connect(dest) {
          this.connectedTo = dest
          return dest
        },
      }
      this.gains.push(node)
      return node
    }
    async resume() {
      this.resumeCalls += 1
    }
  }

  const fakeWindow = {
    AudioContext: FakeAudioContext,
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(fn)
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn)
    },
    dispatchGesture(type = 'pointerdown') {
      for (const fn of [...(listeners.get(type) ?? [])]) fn()
    },
  }

  return { FakeAudioContext, fakeWindow, contexts }
}

async function loadFresh({ withAudio = true, initialState = 'running' } = {}) {
  const env = createFakeAudioEnv({ initialState })
  const win = withAudio
    ? env.fakeWindow
    : {
        localStorage: { getItem: () => null, setItem: () => {} },
        addEventListener: () => {},
        removeEventListener: () => {},
      }
  globalThis.window = win
  const mod = await import(
    `data:text/javascript;base64,${Buffer.from(`${bundleSource}\n// load ${++loadCounter}`).toString('base64')}`
  )
  return { mod, env }
}

/** Extracts recorded note details (start, stop, wave, frequencies, peak gain, master gain node) from a FakeAudioContext. */
function readNotes(ctx, fromIndex = 0) {
  return ctx.oscillators.slice(fromIndex).map(osc => {
    const noteGain = osc.connectedTo
    const masterGain = noteGain?.connectedTo ?? null
    const freqs = osc.frequency.events.map(e => e.value)
    const peak = Math.max(0, ...(noteGain?.gain.events.map(e => e.value) ?? [0]))
    return {
      start: osc.startAt,
      stop: osc.stopAt,
      wave: osc.type,
      freqs,
      peak,
      master: masterGain,
    }
  })
}

/** Groups oscillators belonging to the same scheduled voice (they share one master GainNode). */
function groupByVoice(notes) {
  const map = new Map()
  for (const n of notes) {
    if (!map.has(n.master)) map.set(n.master, [])
    map.get(n.master).push(n)
  }
  return [...map.values()]
}

/** Signature of a voice's acoustic shape for checking that two sounds are genuinely distinct. */
function soundSignature(notes) {
  const firstStart = Math.min(...notes.map(n => n.start))
  return notes
    .map(n => {
      const f = n.freqs.map(v => Math.round(v)).join('->')
      const dur = Math.round((n.stop - n.start) * 1000)
      const rel = Math.round((n.start - firstStart) * 1000)
      return `${n.wave}:${f}@${rel}+${dur}ms@${Math.round(n.peak * 10000)}`
    })
    .join('|')
}

test('no AudioContext on page makes no sound and never throws', async () => {
  const { mod } = await loadFresh({ withAudio: false })
  const tracker = mod.createPipTalkTracker()
  assert.equal(tracker.advance('Hello!', 0, 1, 'happy'), false)
  assert.equal(mod.playPipEmotionSound('happy', 1000), false)
  mod.playPipBeat(0)
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'fall', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'knock', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
  mod.emitBuddySound({ kind: 'wake', startled: true, emotion: 'happy' })
})

test('steps and talking beeps never create or resume AudioContext before a gesture, and suspended contexts skip without piling up', async () => {
  const { mod, env } = await loadFresh({ initialState: 'suspended' })
  const tracker = mod.createPipTalkTracker()

  // Before any visitor press: passive sounds must not construct an AudioContext.
  assert.equal(tracker.advance('Hello', 0, 1, 'happy'), false)
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
  assert.equal(env.contexts.length, 0, 'passive sounds must not create AudioContext before a gesture')

  // Active sound creates the context via chime, sees it is suspended, and schedules zero oscillators.
  assert.equal(mod.playPipEmotionSound('happy', 1000), false)
  assert.equal(env.contexts.length, 1)
  const ctx = env.contexts[0]
  assert.equal(ctx.oscillators.length, 0, 'suspended context must not pile up oscillators')
  const resumesBefore = ctx.resumeCalls

  // Subsequent passive sounds must not call resume() on a suspended context.
  tracker.reset()
  assert.equal(tracker.advance('World', 0, 1, 'happy'), false)
  mod.emitBuddySound({ kind: 'step', foot: 'right', emotion: 'happy' })
  assert.equal(ctx.resumeCalls, resumesBefore, 'passive sounds must not resume a suspended AudioContext')
  assert.equal(ctx.oscillators.length, 0)

  // Once the visitor presses something and the context is running, passive sounds work.
  ctx.state = 'running'
  env.fakeWindow.dispatchGesture('pointerdown')
  tracker.reset()
  assert.equal(tracker.advance('Hi', 0, 1, 'happy'), true)
  assert.ok(ctx.oscillators.length > 0, 'talking beep plays after gesture + running context')
})

test('every sound event produces distinct audio within gain limits, and all six emotions change tone', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  // Prime context via a beat so we can inspect ctx.currentTime cleanly.
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 5

  const capture = fn => {
    const startIdx = ctx.oscillators.length
    fn()
    const notes = readNotes(ctx, startIdx)
    ctx.currentTime += 5
    return notes
  }

  // 1. Every event produces sound and respects gain limits.
  const tracker = mod.createPipTalkTracker()
  const talkNotes = capture(() => assert.equal(tracker.advance('Hello', 0, 1, 'happy'), true))
  const stepNotes = capture(() => mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' }))
  const fallNotes = capture(() => mod.emitBuddySound({ kind: 'fall', emotion: 'happy' }))
  const knockNotes = capture(() => mod.emitBuddySound({ kind: 'knock', emotion: 'happy' }))
  const pokeClick = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' }))
  const pokeTickle = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'tickle', emotion: 'happy' }))
  const pokeAnnoyed = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'annoyed', emotion: 'happy' }))
  const yawnNotes = capture(() => mod.emitBuddySound({ kind: 'yawn', emotion: 'happy' }))
  const wakeOrdinary = capture(() => mod.emitBuddySound({ kind: 'wake', startled: false, emotion: 'happy' }))
  const wakeStartled = capture(() => mod.emitBuddySound({ kind: 'wake', startled: true, emotion: 'happy' }))
  const emotionNotes = capture(() => assert.equal(mod.playPipEmotionSound('happy', 10_000), true))
  const beatNotes = capture(() => mod.playPipBeat(2))

  for (const [label, notes] of [
    ['talk', talkNotes],
    ['step', stepNotes],
    ['fall', fallNotes],
    ['knock', knockNotes],
    ['poke click', pokeClick],
    ['poke tickle', pokeTickle],
    ['poke annoyed', pokeAnnoyed],
    ['yawn', yawnNotes],
    ['wake ordinary', wakeOrdinary],
    ['wake startled', wakeStartled],
    ['emotion', emotionNotes],
    ['beat', beatNotes],
  ]) {
    assert.ok(notes.length > 0, `${label} must create at least one oscillator`)
  }

  // Distinct sounds for paired actions
  assert.notEqual(soundSignature(fallNotes), soundSignature(knockNotes), 'fall and knock must differ')
  assert.equal(new Set([pokeClick, pokeTickle, pokeAnnoyed].map(soundSignature)).size, 3, 'click, tickle, annoyed must all differ')
  assert.notEqual(soundSignature(wakeOrdinary), soundSignature(wakeStartled), 'ordinary and startled wake must differ')

  // 2. All 6 emotions produce distinct tones on the same event, and stay within gain caps across every category.
  const talkSigs = new Set()
  const stepSigs = new Set()
  const pokeSigs = new Set()
  for (const em of mod.PIP_3D_EMOTION_IDS) {
    tracker.reset()
    const tNotes = capture(() => assert.equal(tracker.advance('a', 0, 1, em), true))
    const sNotes = capture(() => mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: em }))
    const pNotes = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: em }))
    const fNotes = capture(() => mod.emitBuddySound({ kind: 'fall', emotion: em }))
    const kNotes = capture(() => mod.emitBuddySound({ kind: 'knock', emotion: em }))
    const yNotes = capture(() => mod.emitBuddySound({ kind: 'yawn', emotion: em }))
    const wNotes = capture(() => mod.emitBuddySound({ kind: 'wake', startled: true, emotion: em }))

    for (const n of tNotes) assert.ok(n.peak > 0 && n.peak <= 0.03, `talk gain ${n.peak} exceeded 0.03 for ${em}`)
    for (const n of sNotes) assert.ok(n.peak > 0 && n.peak <= 0.02, `step gain ${n.peak} exceeded 0.02 for ${em}`)
    for (const n of [...pNotes, ...fNotes, ...kNotes, ...yNotes, ...wNotes]) {
      assert.ok(n.peak > 0 && n.peak <= 0.085, `other sound gain ${n.peak} exceeded 0.085 for ${em}`)
    }
    talkSigs.add(soundSignature(tNotes))
    stepSigs.add(soundSignature(sNotes))
    pokeSigs.add(soundSignature(pNotes))
  }
  assert.equal(talkSigs.size, 6, 'all 6 emotions must give distinct talk tones')
  assert.equal(stepSigs.size, 6, 'all 6 emotions must give distinct step tones')
  assert.equal(pokeSigs.size, 6, 'all 6 emotions must give distinct poke tones')

  // 4-mood ids map cleanly to 3D emotions for bubble talking.
  tracker.reset()
  const tiredTalk = capture(() => assert.equal(tracker.advance('a', 0, 1, 'tired'), true))
  tracker.reset()
  const sleepyTalk = capture(() => assert.equal(tracker.advance('a', 0, 1, 'sleepy'), true))
  assert.equal(soundSignature(tiredTalk), soundSignature(sleepyTalk), '4-mood tired should map to sleepy')
})

test('spaces and punctuation make no talking beep; visible letters beep deterministically every 2-3 letters', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 5

  const tracker = mod.createPipTalkTracker()
  const startIdx = ctx.oscillators.length
  const silentText = '   ... , ! ? — () “” \n'
  for (let i = 0; i < silentText.length; i++) {
    ctx.currentTime += 0.1
    assert.equal(tracker.advance(silentText, i, i + 1, 'happy'), false)
  }
  assert.equal(ctx.oscillators.length, startIdx, 'spaces and punctuation must never emit a beep')

  // Reveal a full sentence character by character and check cadence + determinism.
  const runSentence = text => {
    const t = mod.createPipTalkTracker()
    const from = ctx.oscillators.length
    for (let i = 0; i < text.length; i++) {
      ctx.currentTime += 0.08
      t.advance(text, i, i + 1, 'happy')
    }
    return readNotes(ctx, from)
  }

  const line = 'Xin chào, softlab!'
  const firstRun = runSentence(line)
  const secondRun = runSentence(line)
  const visibleLetters = [...line].filter(ch => /[\p{L}\p{N}]/u.test(ch)).length
  assert.ok(firstRun.length >= Math.floor(visibleLetters / 3) && firstRun.length <= Math.ceil(visibleLetters / 2),
    `expected ~1 beep per 2-3 visible letters (${visibleLetters} letters -> ${firstRun.length} beeps)`)
  assert.deepEqual(
    firstRun.map(n => n.freqs),
    secondRun.map(n => n.freqs),
    'talking pitch sequence must be deterministic across identical text',
  )
  assert.ok(new Set(firstRun.map(n => n.freqs[0])).size > 1, 'pitch should vary across different letters')
})

test('priority and non-overlap: poke cuts talking with fast fade, step during talking is skipped, mixed sequence never overlaps, and beats always sound', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 10

  const startIdx = ctx.oscillators.length
  const tracker = mod.createPipTalkTracker()

  // 1. Start talking at t = 10.000
  assert.equal(tracker.advance('Hello', 0, 1, 'sleepy'), true)
  const afterTalk = ctx.oscillators.length
  assert.ok(afterTalk > startIdx)

  // 2. Step during talking at t = 10.010 -> skipped (lower priority)
  ctx.currentTime = 10.01
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'sleepy' })
  assert.equal(ctx.oscillators.length, afterTalk, 'step during talking must be skipped')

  // 3. Poke during talking at t = 10.015 -> cuts talking with a short fade, starts right after fade
  ctx.currentTime = 10.015
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  const afterPoke = ctx.oscillators.length
  assert.ok(afterPoke > afterTalk, 'poke must cut talking and play')

  // Verify the cut talking voice faded smoothly via linearRamp on its master gain and stopped before poke began
  const talkVoice = readNotes(ctx, startIdx).slice(0, afterTalk - startIdx)
  const pokeVoice = readNotes(ctx, afterTalk)
  const fadeRamp = talkVoice[0].master.gain.events.find(e => e.kind === 'linear')
  assert.ok(fadeRamp, 'interrupted voice must fade out linearly to avoid a click')
  assert.ok(fadeRamp.at - 10.015 <= 0.02, 'fade-out should finish within ~15 ms')
  assert.ok(Math.max(...talkVoice.map(n => n.stop)) <= Math.min(...pokeVoice.map(n => n.start)) + 1e-9, 'poke must not overlap cut talk')

  // 4. Emotion cue during poke at t = 10.040 -> skipped (emotion < action)
  ctx.currentTime = 10.04
  assert.equal(mod.playPipEmotionSound('excited', 20_000), false, 'emotion cue during poke must be skipped')
  assert.equal(ctx.oscillators.length, afterPoke)

  // 5. Game beat during poke at t = 10.050 -> beats always win and sound on time
  ctx.currentTime = 10.05
  mod.playPipBeat(1)
  const afterBeat = ctx.oscillators.length
  assert.ok(afterBeat > afterPoke, 'playPipBeat must cut through and sound on time')

  // 6. Mixed sequence across all priorities: verify NO two distinct voices ever overlap in time
  ctx.currentTime = 11.0
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
  ctx.currentTime = 11.005
  tracker.reset()
  tracker.advance('A', 0, 1, 'happy')
  ctx.currentTime = 11.01
  mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
  ctx.currentTime = 11.05
  mod.playPipEmotionSound('excited', 30_000)
  ctx.currentTime = 11.08
  mod.emitBuddySound({ kind: 'knock', emotion: 'sulky' })
  ctx.currentTime = 11.12
  mod.playPipBeat(2)

  const allVoices = groupByVoice(readNotes(ctx, startIdx))
    .map(notes => {
      const audible = notes.filter(n => n.stop > n.start)
      return audible.length
        ? { start: Math.min(...audible.map(n => n.start)), stop: Math.max(...audible.map(n => n.stop)) }
        : null
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start)

  assert.ok(allVoices.length >= 6)
  for (let i = 1; i < allVoices.length; i++) {
    assert.ok(
      allVoices[i - 1].stop <= allVoices[i].start + 1e-9,
      `voice ${i - 1} [${allVoices[i - 1].start}, ${allVoices[i - 1].stop}] overlapped voice ${i} [${allVoices[i].start}, ${allVoices[i].stop}]`,
    )
  }
})

test('music playing lowers PIP sound volume to about 35%', async t => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')

  class FakeAudio {
    constructor(src) {
      this.src = src
      this.volume = 1
      this.loop = false
      this.currentTime = 0
      this.duration = 120
    }
    addEventListener() {}
    removeEventListener() {}
    play() { return Promise.resolve() }
    pause() {}
  }

  const prevAudio = globalThis.Audio
  const prevCreateUrl = URL.createObjectURL
  const prevRevokeUrl = URL.revokeObjectURL
  globalThis.Audio = FakeAudio
  URL.createObjectURL = () => 'blob:fake-track'
  URL.revokeObjectURL = () => {}
  t.after(() => {
    mod.musicEngine.stopAndCleanup()
    if (prevAudio === undefined) delete globalThis.Audio
    else globalThis.Audio = prevAudio
    URL.createObjectURL = prevCreateUrl
    URL.revokeObjectURL = prevRevokeUrl
  })

  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 2

  // Measure peak gain without music
  const beforeQuiet = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  const quietPeak = Math.max(...readNotes(ctx, beforeQuiet).map(n => n.peak))

  // Start real musicEngine playback
  await mod.musicEngine.addLocalFiles([{ name: 'demo.mp3' }])
  mod.musicEngine.togglePlay()
  assert.equal(mod.musicEngine.getSnapshot().playing, true)

  ctx.currentTime = 4
  const beforeMusic = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  const duckedPeak = Math.max(...readNotes(ctx, beforeMusic).map(n => n.peak))

  const ratio = duckedPeak / quietPeak
  assert.ok(ratio > 0.3 && ratio < 0.4, `expected ~35% volume with music playing, got ${(ratio * 100).toFixed(1)}%`)

  // Stop music and verify volume returns to full
  mod.musicEngine.togglePlay()
  ctx.currentTime = 6
  const beforeAfter = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  const restoredPeak = Math.max(...readNotes(ctx, beforeAfter).map(n => n.peak))
  assert.ok(Math.abs(restoredPeak - quietPeak) < 1e-6, 'volume must restore once music stops')
})

test('mute, hide, and sleep silence all sounds and cut a currently playing sound at once', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 2

  for (const patch of [{ muted: true }, { visible: false }, { asleep: true }]) {
    mod.updatePipPresence({ muted: false, visible: true, asleep: false })
    ctx.currentTime += 2

    // Start a long sound (yawn), then silence PIP mid-sound
    const startIdx = ctx.oscillators.length
    mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
    const notes = readNotes(ctx, startIdx)
    assert.ok(notes.length > 0)
    const originalEnd = Math.max(...notes.map(n => n.stop))

    ctx.currentTime += 0.05
    const cutAt = ctx.currentTime
    mod.updatePipPresence(patch)

    const cutNotes = readNotes(ctx, startIdx)
    const newEnd = Math.max(...cutNotes.map(n => n.stop))
    assert.ok(newEnd < originalEnd, `${JSON.stringify(patch)} must cut playing sound early`)
    assert.ok(newEnd <= cutAt + 0.02, `${JSON.stringify(patch)} must stop within ~15 ms`)

    // While silenced, nothing plays
    const countWhileSilent = ctx.oscillators.length
    ctx.currentTime += 1
    const tracker = mod.createPipTalkTracker()
    assert.equal(tracker.advance('Hello', 0, 1, 'happy'), false)
    assert.equal(mod.playPipEmotionSound('happy', 50_000), false)
    mod.playPipBeat(1)
    mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
    mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
    mod.emitBuddySound({ kind: 'fall', emotion: 'happy' })
    mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
    assert.equal(ctx.oscillators.length, countWhileSilent, `${JSON.stringify(patch)} must block all new sounds`)
  }
})

test('real createDeskBuddy emits steps only while walking, and emits nap, room sleep, mischief, zap, and poke events once', async () => {
  const { mod } = await loadFresh({ withAudio: false })
  const { createDeskBuddy, watchBuddySounds, map, layout, CHAIR_POSES } = mod

  const makeBuddy = (seed = 7) => createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed,
  })

  // 1. Walking emits steps only while moving on the ground, never while standing still or airborne.
  {
    const buddy = makeBuddy(11)
    const events = []
    const unsub = watchBuddySounds(e => events.push(e))
    try {
      // Standing in dock: no steps
      for (let t = 0; t <= 1.0; t += 1 / 30) buddy.update(t)
      assert.equal(events.filter(e => e.kind === 'step').length, 0, 'standing still must emit no steps')

      // Walk along the desk from home (0) to stop 3 (same surface, walk legs)
      let t = 1.05
      buddy.visit(3, t)
      let prevPos = buddy.object.position.clone()
      let stepsWhileWalking = 0
      let stepsWhileAirborne = 0
      for (; t <= 15; t += 1 / 30) {
        const before = events.length
        buddy.update(t)
        const cur = buddy.object.position
        const movedHoriz = Math.hypot(cur.x - prevPos.x, cur.z - prevPos.z) > 1e-4
        const ground = map.surfaceBelow(cur.x, cur.z, cur.y)
        // Walking out of the charging dock steps down ~3.3 cm over a plinth surfaceBelow() does not model;
        // require >4 cm above ground so only real flight counts as airborne.
        const airborne = cur.y - ground > 0.04
        for (const ev of events.slice(before)) {
          if (ev.kind === 'step') {
            if (airborne) stepsWhileAirborne += 1
            else if (movedHoriz) stepsWhileWalking += 1
          }
        }
        prevPos = cur.clone()
        if (buddy.standingAt() === 3) break
      }
      assert.ok(stepsWhileWalking >= 3, `expected multiple walking footfalls, got ${stepsWhileWalking}`)
      assert.equal(stepsWhileAirborne, 0, 'must never emit a step while in the air')

      // Jump to a floor stop (NAP_STOP) and verify zero steps while airborne
      const floorStop = map.NAP_STOP
      buddy.visit(floorStop, t)
      let sawAir = false
      let airSteps = 0
      for (const end = t + 30; t <= end; t += 1 / 30) {
        const before = events.length
        buddy.update(t)
        const cur = buddy.object.position
        const ground = map.surfaceBelow(cur.x, cur.z, cur.y)
        const airborne = cur.y - ground > 0.04
        if (airborne) sawAir = true
        for (const ev of events.slice(before)) {
          if (ev.kind === 'step' && airborne) airSteps += 1
        }
        if (buddy.standingAt() === floorStop) break
      }
      assert.ok(sawAir, 'route to floor stop should include an airborne jump')
      assert.equal(airSteps, 0, 'must never emit steps during jump flight')
    } finally {
      unsub()
    }
  }

  // 2. Poke reactions: click, tickle, annoyed emit once each; hover emits nothing.
  {
    const buddy = makeBuddy(19)
    buddy.visit(2, 0)
    let t = 0
    for (; t <= 20 && buddy.standingAt() !== 2; t += 1 / 30) buddy.update(t)
    assert.equal(buddy.standingAt(), 2)

    const pokes = []
    const unsub = watchBuddySounds(e => { if (e.kind === 'poke') pokes.push(e.poke) })
    try {
      buddy.react('hover', t + 0.1)
      buddy.update(t + 0.15)
      buddy.react('click', t + 0.2)
      buddy.react('tickle', t + 0.3)
      buddy.react('annoyed', t + 0.4)
      for (let dt = 0.45; dt < 1.5; dt += 1 / 30) buddy.update(t + dt)
      assert.deepEqual(pokes, ['click', 'tickle', 'annoyed'])
    } finally {
      unsub()
    }
  }

  // 3. Mischief emits 'knock' once at the bumped moment.
  {
    const buddy = makeBuddy(23)
    buddy.visit(2, 0)
    let t = 0
    for (; t <= 20 && buddy.standingAt() !== 2; t += 1 / 30) buddy.update(t)
    const p = buddy.object.position
    const events = []
    let bumps = 0
    const unsub = watchBuddySounds(e => events.push(e))
    try {
      assert.equal(
        buddy.mischief({ target: [p.x + 0.16, p.y, p.z], radius: 0.04, hide: 0, onBump: () => { bumps += 1 } }, t),
        true,
      )
      for (let end = t + 10; t < end; t += 1 / 30) buddy.update(t)
      assert.equal(bumps, 1)
      assert.equal(events.filter(e => e.kind === 'knock').length, 1, 'mischief must emit knock exactly once')
    } finally {
      unsub()
    }
  }

  // 4. Nap emits one yawn and one wake (ordinary on timeout, startled on wake()).
  {
    const runNap = startled => {
      const buddy = makeBuddy(29)
      buddy.visit(map.NAP_STOP, 0)
      let t = 0
      for (; t <= 120 && buddy.standingAt() !== map.NAP_STOP; t += 1 / 30) buddy.update(t)
      assert.equal(buddy.standingAt(), map.NAP_STOP)

      const pose = CHAIR_POSES[0]
      const seat = () => map.chairSeatAt(pose.x, pose.z, pose.yaw)
      const events = []
      const unsub = watchBuddySounds(e => events.push(e))
      try {
        assert.equal(buddy.nap({ seat, spot: map.napSpot, length: startled ? 30 : 2 }, t), true)
        let wokeEarly = false
        for (let end = t + 30; t < end; t += 1 / 30) {
          buddy.update(t)
          if (startled && !wokeEarly && buddy.asleep()) {
            wokeEarly = true
            buddy.wake(t)
          }
          if (buddy.mood() === null && buddy.standingAt() === map.NAP_STOP) break
        }
        return events
      } finally {
        unsub()
      }
    }

    const ordinary = runNap(false)
    assert.equal(ordinary.filter(e => e.kind === 'yawn').length, 1, 'ordinary nap must emit yawn once')
    const ordWakes = ordinary.filter(e => e.kind === 'wake')
    assert.equal(ordWakes.length, 1, 'ordinary nap must emit wake once')
    assert.equal(ordWakes[0].startled, false)

    const startled = runNap(true)
    assert.equal(startled.filter(e => e.kind === 'yawn').length, 1, 'startled nap must emit yawn once')
    const startWakes = startled.filter(e => e.kind === 'wake')
    assert.equal(startWakes.length, 1, 'startled nap must emit wake once')
    assert.equal(startWakes[0].startled, true)
  }

  // 5. Room sleep emits one yawn and room wake emits one ordinary wake.
  {
    const buddy = makeBuddy(31)
    buddy.visit(2, 0)
    let t = 0
    for (; t <= 20 && buddy.standingAt() !== 2; t += 1 / 30) buddy.update(t)
    const events = []
    const unsub = watchBuddySounds(e => events.push(e))
    try {
      buddy.setRoomAsleep(true, t)
      for (let end = t + 45; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.asleep() && buddy.docked()) break
      }
      assert.ok(buddy.asleep() && buddy.docked(), 'room sleep should reach docked sleep')
      assert.equal(events.filter(e => e.kind === 'yawn').length, 1, 'room sleep must emit yawn once')
      buddy.setRoomAsleep(false, t)
      for (let end = t + 3; t < end; t += 1 / 30) buddy.update(t)
      const wakes = events.filter(e => e.kind === 'wake')
      assert.equal(wakes.length, 1, 'room wake must emit wake once')
      assert.equal(wakes[0].startled, false)
    } finally {
      unsub()
    }
  }

  // 6. Zap fall emits 'fall' once when PIP is flung off.
  {
    const buddy = makeBuddy(37)
    const zapStop = map.BUDDY_ZAP.stop
    buddy.visit(zapStop, 0)
    let t = 0
    for (; t <= 120 && buddy.standingAt() !== zapStop; t += 1 / 30) buddy.update(t)
    assert.equal(buddy.standingAt(), zapStop)
    const events = []
    const unsub = watchBuddySounds(e => events.push(e))
    try {
      assert.equal(buddy.zap(map.BUDDY_ZAP, t), true)
      for (let end = t + 25; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.mood() === null && buddy.standingAt() === zapStop) break
      }
      assert.equal(events.filter(e => e.kind === 'fall').length, 1, 'zap must emit fall once')
    } finally {
      unsub()
    }
  }
})
