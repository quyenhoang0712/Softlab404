import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pip/ui/pipVoice'
      export * from './src/pip/body/buddySounds'
      export { BUDDY_MOVE_IDS, BUDDY_MOVES, BUDDY_MOVE_CUES } from './src/pip/body/buddyMoves'
      export * from './src/pip/presence'
      export * from './src/pip/moodBridge'
      export { PIP_3D_EMOTION_IDS } from './src/pip/autonomy/emotionEngine'
      export { createDeskBuddy } from './src/pip/body/deskBuddy'
      export { createStageBuddy } from './src/pip/body/pipStage'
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
      this.sampleRate = 44100
      this.currentTime = 0
      this.destination = { kind: 'destination' }
      this.oscillators = []
      this.noiseSources = []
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
    createBuffer(channels, length) {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { getChannelData: i => data[i] }
    }
    createBiquadFilter() {
      return {
        type: 'bandpass',
        frequency: new FakeAudioParam(1000),
        Q: new FakeAudioParam(1),
        connectedTo: null,
        connect(dest) {
          this.connectedTo = dest
          return dest
        },
      }
    }
    createBufferSource() {
      const node = {
        buffer: null,
        connectedTo: null,
        startAt: null,
        stopAt: null,
        connect(dest) {
          this.connectedTo = dest
          return dest
        },
        start(at = 0) {
          this.startAt = at
        },
        stop(at = 0) {
          this.stopAt = at
        },
      }
      this.noiseSources.push(node)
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

/** Extracts recorded oscillator note details from a FakeAudioContext. */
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

/** Extracts recorded filtered noise burst details from a FakeAudioContext. */
function readNoise(ctx, fromIndex = 0) {
  return ctx.noiseSources.slice(fromIndex).map(src => {
    const filter = src.connectedTo
    const burstGain = filter?.connectedTo ?? null
    const masterGain = burstGain?.connectedTo ?? null
    const freqs = filter?.frequency.events.map(e => e.value) ?? []
    const peak = Math.max(0, ...(burstGain?.gain.events.map(e => e.value) ?? [0]))
    return {
      start: src.startAt,
      stop: src.stopAt,
      freqs,
      peak,
      master: masterGain,
    }
  })
}

/** Groups oscillators and noise bursts belonging to the same scheduled voice (shared master GainNode). */
function groupByVoice(notes, noises = []) {
  const map = new Map()
  for (const n of [...notes, ...noises]) {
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
  assert.equal(mod.playPipGameSound('reveal'), false)
  mod.playPipBeat(0)
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'jump', light: false, emotion: 'happy' })
  mod.emitBuddySound({ kind: 'land', fall: 0.75, emotion: 'happy' })
  mod.emitBuddySound({ kind: 'move', move: 'clap', cue: 'clap', asked: true, emotion: 'happy' })
  mod.emitBuddySound({ kind: 'gesture', gesture: 'wave', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'gesture', gesture: 'whee', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'fall', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'knock', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
  mod.emitBuddySound({ kind: 'wake', startled: true, emotion: 'happy' })
})

test('passive sounds never create or resume AudioContext before a gesture, and suspended contexts skip without piling up', async () => {
  const { mod, env } = await loadFresh({ initialState: 'suspended' })
  const tracker = mod.createPipTalkTracker()

  // Before any visitor press: passive sounds must not construct an AudioContext.
  assert.equal(tracker.advance('Hello', 0, 1, 'happy'), false)
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
  mod.emitBuddySound({ kind: 'jump', light: false, emotion: 'happy' })
  mod.emitBuddySound({ kind: 'land', fall: 0.75, emotion: 'happy' })
  mod.emitBuddySound({ kind: 'move', move: 'clap', cue: 'clap', asked: false, emotion: 'happy' })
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
  mod.emitBuddySound({ kind: 'jump', light: true, emotion: 'happy' })
  assert.equal(ctx.resumeCalls, resumesBefore, 'passive sounds must not resume a suspended AudioContext')
  assert.equal(ctx.oscillators.length, 0)

  // Once the visitor presses something and the context is running, passive sounds work.
  ctx.state = 'running'
  env.fakeWindow.dispatchGesture('pointerdown')
  tracker.reset()
  assert.equal(tracker.advance('Hi', 0, 1, 'happy'), true)
  assert.ok(ctx.oscillators.length > 0, 'talking beep plays after gesture + running context')
})

test('every sound event produces distinct audio within gain limits, all six emotions change tone, steps stay low and soft, and landings audible above 300 Hz', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 5

  const capture = fn => {
    const startOsc = ctx.oscillators.length
    const startNoise = ctx.noiseSources.length
    fn()
    const notes = readNotes(ctx, startOsc)
    const noises = readNoise(ctx, startNoise)
    ctx.currentTime += 5
    return { notes, noises }
  }

  // 1. Every event produces sound.
  const tracker = mod.createPipTalkTracker()
  const talk = capture(() => assert.equal(tracker.advance('Hello', 0, 1, 'happy'), true))
  const step = capture(() => mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' }))
  const jump = capture(() => mod.emitBuddySound({ kind: 'jump', light: false, emotion: 'happy' }))
  const lightJump = capture(() => mod.emitBuddySound({ kind: 'jump', light: true, emotion: 'happy' }))
  const deskLand = capture(() => mod.emitBuddySound({ kind: 'land', fall: 0.75, emotion: 'happy' }))
  const hopLand = capture(() => mod.emitBuddySound({ kind: 'land', fall: 0.05, light: true, emotion: 'happy' }))
  const moveClap = capture(() => mod.emitBuddySound({ kind: 'move', move: 'clap', cue: 'clap', asked: true, emotion: 'happy' }))
  const gestureWave = capture(() => mod.emitBuddySound({ kind: 'gesture', gesture: 'wave', emotion: 'happy' }))
  const fall = capture(() => mod.emitBuddySound({ kind: 'fall', emotion: 'happy' }))
  const knock = capture(() => mod.emitBuddySound({ kind: 'knock', emotion: 'happy' }))
  const pokeClick = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' }))
  const pokeTickle = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'tickle', emotion: 'happy' }))
  const pokeAnnoyed = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'annoyed', emotion: 'happy' }))
  const yawn = capture(() => mod.emitBuddySound({ kind: 'yawn', emotion: 'happy' }))
  const wakeOrdinary = capture(() => mod.emitBuddySound({ kind: 'wake', startled: false, emotion: 'happy' }))
  const wakeStartled = capture(() => mod.emitBuddySound({ kind: 'wake', startled: true, emotion: 'happy' }))
  const emotion = capture(() => assert.equal(mod.playPipEmotionSound('happy', 10_000), true))
  const beat = capture(() => mod.playPipBeat(2))

  for (const [label, cap] of [
    ['talk', talk],
    ['step', step],
    ['jump', jump],
    ['light jump', lightJump],
    ['desk land', deskLand],
    ['hop land', hopLand],
    ['move clap', moveClap],
    ['gesture wave', gestureWave],
    ['fall', fall],
    ['knock', knock],
    ['poke click', pokeClick],
    ['poke tickle', pokeTickle],
    ['poke annoyed', pokeAnnoyed],
    ['yawn', yawn],
    ['wake ordinary', wakeOrdinary],
    ['wake startled', wakeStartled],
    ['emotion', emotion],
    ['beat', beat],
  ]) {
    assert.ok(cap.notes.length > 0, `${label} must create at least one oscillator`)
  }

  // Distinct sounds for paired actions
  assert.notEqual(soundSignature(fall.notes), soundSignature(knock.notes), 'fall and knock must differ')
  assert.notEqual(soundSignature(jump.notes), soundSignature(lightJump.notes), 'normal jump and light hop must differ')
  assert.equal(new Set([pokeClick, pokeTickle, pokeAnnoyed].map(c => soundSignature(c.notes))).size, 3, 'click, tickle, annoyed must all differ')
  assert.notEqual(soundSignature(wakeOrdinary.notes), soundSignature(wakeStartled.notes), 'ordinary and startled wake must differ')

  // Desk landing (~0.75 m) is clearly heavier (louder AND longer) than a 5 cm hop landing
  const deskPeak = Math.max(...deskLand.notes.map(n => n.peak))
  const hopPeak = Math.max(...hopLand.notes.map(n => n.peak))
  const deskDur = Math.max(...deskLand.notes.map(n => n.stop)) - Math.min(...deskLand.notes.map(n => n.start))
  const hopDur = Math.max(...hopLand.notes.map(n => n.stop)) - Math.min(...hopLand.notes.map(n => n.start))
  assert.ok(deskPeak > hopPeak * 1.4, `desk landing peak (${deskPeak.toFixed(4)}) must be heavier than hop (${hopPeak.toFixed(4)})`)
  assert.ok(deskDur > hopDur * 1.8, `desk landing duration (${deskDur.toFixed(3)}s) must be longer than hop (${hopDur.toFixed(3)}s)`)

  // 2. All 6 emotions produce distinct tones, stay within gain caps, and keep landings above 300 Hz and steps low.
  const talkSigs = new Set()
  const stepSigs = new Set()
  const landSigs = new Set()
  const pokeSigs = new Set()
  for (const em of mod.PIP_3D_EMOTION_IDS) {
    tracker.reset()
    const tCap = capture(() => assert.equal(tracker.advance('a', 0, 1, em), true))
    const sLeft = capture(() => mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: em }))
    const sRight = capture(() => mod.emitBuddySound({ kind: 'step', foot: 'right', emotion: em }))
    const lDesk = capture(() => mod.emitBuddySound({ kind: 'land', fall: 0.75, emotion: em }))
    const lHop = capture(() => mod.emitBuddySound({ kind: 'land', fall: 0.05, light: true, emotion: em }))
    const jCap = capture(() => mod.emitBuddySound({ kind: 'jump', light: false, emotion: em }))
    const pCap = capture(() => mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: em }))
    const fCap = capture(() => mod.emitBuddySound({ kind: 'fall', emotion: em }))
    const kCap = capture(() => mod.emitBuddySound({ kind: 'knock', emotion: em }))
    const yCap = capture(() => mod.emitBuddySound({ kind: 'yawn', emotion: em }))
    const wCap = capture(() => mod.emitBuddySound({ kind: 'wake', startled: true, emotion: em }))

    for (const n of tCap.notes) assert.ok(n.peak > 0 && n.peak <= 0.03, `talk gain ${n.peak} exceeded 0.03 for ${em}`)
    for (const cap of [sLeft, sRight]) {
      for (const n of [...cap.notes, ...cap.noises]) {
        assert.ok(n.peak > 0 && n.peak <= 0.01, `step gain ${n.peak} exceeded 0.01 for ${em}`)
        assert.ok(Math.max(...n.freqs) <= 700, `a step is a low pat, not a tick (${n.freqs.join(',')}) for ${em}`)
      }
    }
    for (const cap of [lDesk, lHop]) {
      for (const n of [...cap.notes, ...cap.noises]) {
        assert.ok(n.peak > 0 && n.peak <= 0.0425, `land gain ${n.peak} exceeded 0.0425 for ${em}`)
        assert.ok(Math.max(...n.freqs) >= 300, `landing energy under 300 Hz (${n.freqs.join(',')}) for ${em}`)
      }
    }
    for (const cap of [jCap, pCap, fCap, kCap, yCap, wCap]) {
      for (const n of [...cap.notes, ...cap.noises]) {
        assert.ok(n.peak > 0 && n.peak <= 0.0425, `other sound gain ${n.peak} exceeded 0.0425 for ${em}`)
      }
    }
    talkSigs.add(soundSignature(tCap.notes))
    stepSigs.add(soundSignature(sLeft.notes))
    landSigs.add(soundSignature(lDesk.notes))
    pokeSigs.add(soundSignature(pCap.notes))
  }
  assert.equal(talkSigs.size, 6, 'all 6 emotions must give distinct talk tones')
  assert.equal(stepSigs.size, 6, 'all 6 emotions must give distinct step tones')
  assert.equal(landSigs.size, 6, 'all 6 emotions must give distinct landing tones')
  assert.equal(pokeSigs.size, 6, 'all 6 emotions must give distinct poke tones')

  // 4-mood ids map cleanly to 3D emotions for bubble talking.
  tracker.reset()
  const tiredTalk = capture(() => assert.equal(tracker.advance('a', 0, 1, 'tired'), true))
  tracker.reset()
  const sleepyTalk = capture(() => assert.equal(tracker.advance('a', 0, 1, 'sleepy'), true))
  assert.equal(soundSignature(tiredTalk.notes), soundSignature(sleepyTalk.notes), '4-mood tired should map to sleepy')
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

test('priority order, same-move cutting, talking between cues, and strict non-overlap across all voices', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 10

  const startOsc = ctx.oscillators.length
  const startNoise = ctx.noiseSources.length
  const tracker = mod.createPipTalkTracker()

  // 1. Talking beats step
  assert.equal(tracker.advance('Hello', 0, 1, 'sleepy'), true)
  const afterTalk = ctx.oscillators.length
  ctx.currentTime = 10.01
  mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'sleepy' })
  assert.equal(ctx.oscillators.length, afterTalk, 'step during talking must be skipped')

  // 2. Yawn beats talking
  ctx.currentTime = 10.015
  mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
  const afterYawn = ctx.oscillators.length
  assert.ok(afterYawn > afterTalk, 'yawn must cut talking')
  const talkVoice = readNotes(ctx, startOsc).slice(0, afterTalk - startOsc)
  const yawnVoice = readNotes(ctx, afterTalk)
  const fadeRamp = talkVoice[0].master.gain.events.find(e => e.kind === 'linear')
  assert.ok(fadeRamp && fadeRamp.at - 10.015 <= 0.02, 'interrupted voice must fade linearly within ~15 ms')
  assert.ok(Math.max(...talkVoice.map(n => n.stop)) <= Math.min(...yawnVoice.map(n => n.start)) + 1e-9)

  // Talking during yawn is skipped
  ctx.currentTime = 10.04
  tracker.reset()
  assert.equal(tracker.advance('Hi', 0, 1, 'happy'), false, 'talking during yawn must be skipped')

  // 3. Emotion cue beats yawn; yawn during emotion is skipped
  ctx.currentTime = 10.05
  assert.equal(mod.playPipEmotionSound('excited', 20_000), true, 'emotion cue must cut yawn')
  const afterEmotion = ctx.oscillators.length
  ctx.currentTime = 10.07
  mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
  assert.equal(ctx.oscillators.length, afterEmotion, 'yawn during emotion cue must be skipped')

  // 4. Jump and moves beat emotion cue; emotion during move is skipped
  ctx.currentTime = 10.08
  mod.emitBuddySound({ kind: 'move', move: 'victory', cue: 'fanfare_1', asked: true, emotion: 'happy' })
  const afterMove = ctx.oscillators.length
  assert.ok(afterMove > afterEmotion, 'move cue must cut emotion cue')
  ctx.currentTime = 10.1
  assert.equal(mod.playPipEmotionSound('sad', 30_000), false, 'emotion cue during move must be skipped')

  // Same move's next cue may cut that same move's previous cue
  ctx.currentTime = 10.11
  mod.emitBuddySound({ kind: 'move', move: 'victory', cue: 'fanfare_2', asked: true, emotion: 'happy' })
  const afterSameMove = ctx.oscillators.length
  assert.ok(afterSameMove > afterMove, 'next cue of the same move must cut its previous cue')

  // A different move during a move (equal priority) is skipped
  ctx.currentTime = 10.12
  mod.emitBuddySound({ kind: 'move', move: 'clap', cue: 'clap', asked: true, emotion: 'happy' })
  assert.equal(ctx.oscillators.length, afterSameMove, 'other move of equal priority must be skipped')

  // 5. Land / poke / fall / knock / wake beat move / jump
  ctx.currentTime = 10.13
  mod.emitBuddySound({ kind: 'land', fall: 0.75, emotion: 'happy' })
  const afterLand = ctx.oscillators.length
  assert.ok(afterLand > afterSameMove, 'land must cut move')
  ctx.currentTime = 10.15
  mod.emitBuddySound({ kind: 'jump', light: false, emotion: 'happy' })
  assert.equal(ctx.oscillators.length, afterLand, 'jump during land must be skipped')

  // 6. Game beat beats action (land/poke) and always sounds on time
  ctx.currentTime = 10.16
  mod.playPipBeat(2)
  const afterBeat = ctx.oscillators.length
  assert.ok(afterBeat > afterLand, 'playPipBeat must cut land and sound on time')

  // 7. Talking still sounds between cues of a move once a short cue ends
  ctx.currentTime = 12.0
  mod.emitBuddySound({ kind: 'move', move: 'clap', cue: 'clap', asked: true, emotion: 'happy' })
  ctx.currentTime = 12.2
  tracker.reset()
  assert.equal(tracker.advance('Yes', 0, 1, 'happy'), true, 'talking must be heard between move cues')

  // 8. Verify NO two distinct audible voices (oscillators or noise) overlap across the whole sequence
  const allVoices = groupByVoice(readNotes(ctx, startOsc), readNoise(ctx, startNoise))
    .map(items => {
      const audible = items.filter(n => n.stop > n.start)
      return audible.length
        ? { start: Math.min(...audible.map(n => n.start)), stop: Math.max(...audible.map(n => n.stop)) }
        : null
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start)

  assert.ok(allVoices.length >= 8)
  for (let i = 1; i < allVoices.length; i++) {
    assert.ok(
      allVoices[i - 1].stop <= allVoices[i].start + 1e-9,
      `voice ${i - 1} [${allVoices[i - 1].start}, ${allVoices[i - 1].stop}] overlapped voice ${i} [${allVoices[i].start}, ${allVoices[i].stop}]`,
    )
  }
})

test('music lowers volume to ~35%, silences spontaneous dance moves, and keeps named moves audible', async t => {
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

  // Spontaneous dance while music plays stays silent; a move asked by name still sounds (ducked).
  ctx.currentTime = 6
  const beforeSpontaneous = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'move', move: 'robot_dance', cue: 'servo_a', asked: false, emotion: 'happy' })
  assert.equal(ctx.oscillators.length, beforeSpontaneous, 'spontaneous dance must stay silent while music plays')

  ctx.currentTime = 7
  mod.emitBuddySound({ kind: 'move', move: 'robot_dance', cue: 'servo_a', asked: true, emotion: 'happy' })
  assert.ok(ctx.oscillators.length > beforeSpontaneous, 'move asked by name must still sound while music plays')

  // Stop music and verify volume returns to full
  mod.musicEngine.togglePlay()
  ctx.currentTime = 9
  const beforeAfter = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
  const restoredPeak = Math.max(...readNotes(ctx, beforeAfter).map(n => n.peak))
  assert.ok(Math.abs(restoredPeak - quietPeak) < 1e-6, 'volume must restore once music stops')
})

test('mute, hide, sleep and the room\'s speaker button silence all sounds and cut a currently playing sound at once', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 2

  for (const patch of [{ muted: true }, { visible: false }, { asleep: true }, 'room sound off']) {
    mod.updatePipPresence({ muted: false, visible: true, asleep: false })
    ctx.currentTime += 2

    const startOsc = ctx.oscillators.length
    const startNoise = ctx.noiseSources.length
    mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
    const notes = readNotes(ctx, startOsc)
    assert.ok(notes.length > 0)
    const originalEnd = Math.max(...notes.map(n => n.stop))

    ctx.currentTime += 0.05
    const cutAt = ctx.currentTime
    if (typeof patch === 'string') mod.musicEngine.setMuted(true)
    else mod.updatePipPresence(patch)

    const cutItems = [...readNotes(ctx, startOsc), ...readNoise(ctx, startNoise)]
    const newEnd = Math.max(...cutItems.map(n => n.stop))
    assert.ok(newEnd < originalEnd, `${JSON.stringify(patch)} must cut playing sound early`)
    assert.ok(newEnd <= cutAt + 0.02, `${JSON.stringify(patch)} must stop within ~15 ms`)

    const countWhileSilent = ctx.oscillators.length
    ctx.currentTime += 1
    const tracker = mod.createPipTalkTracker()
    assert.equal(tracker.advance('Hello', 0, 1, 'happy'), false)
    assert.equal(mod.playPipEmotionSound('happy', 50_000), false)
    mod.playPipBeat(1)
    mod.emitBuddySound({ kind: 'step', foot: 'left', emotion: 'happy' })
    mod.emitBuddySound({ kind: 'jump', light: false, emotion: 'happy' })
    mod.emitBuddySound({ kind: 'land', fall: 0.75, emotion: 'happy' })
    mod.emitBuddySound({ kind: 'move', move: 'clap', cue: 'clap', asked: true, emotion: 'happy' })
    mod.emitBuddySound({ kind: 'poke', poke: 'click', emotion: 'happy' })
    mod.emitBuddySound({ kind: 'fall', emotion: 'happy' })
    mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
    assert.equal(ctx.oscillators.length, countWhileSilent, `${JSON.stringify(patch)} must block all new sounds`)
  }

  // Back on at the same button, PIP is heard again.
  mod.musicEngine.setMuted(false)
  const silent = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'yawn', emotion: 'sleepy' })
  assert.ok(ctx.oscillators.length > silent)
})

test('real createDeskBuddy emits desk-to-floor jump/land, walk steps only on ground, and nap/room-sleep/mischief/zap/poke once', async () => {
  const { mod } = await loadFresh({ withAudio: false })
  const { createDeskBuddy, watchBuddySounds, map, layout, CHAIR_POSES } = mod

  const makeBuddy = (seed = 7, extra = {}) => createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed,
    ...extra,
  })

  // 1. Desk-to-floor jump: one 'jump' then one 'land' (~0.75 m fall), landing right when PIP is on the ground.
  {
    const buddy = makeBuddy(13)
    const deskFront = map.BUDDY_ZAP.stop
    const aisleSouth = map.buddyStops.findIndex(s => s.name === 'aisle-south')
    let t = 0
    buddy.visit(deskFront, t)
    for (; t <= 20 && buddy.standingAt() !== deskFront; t += 1 / 30) buddy.update(t)
    assert.equal(buddy.standingAt(), deskFront)

    const events = []
    const unsub = watchBuddySounds(e => events.push(e))
    let landAtY = null
    let landGround = null
    try {
      assert.equal(buddy.visit(aisleSouth, t), true)
      for (const end = t + 10; t < end; t += 1 / 30) {
        const before = events.length
        buddy.update(t)
        const cur = buddy.object.position
        for (const ev of events.slice(before)) {
          if (ev.kind === 'land') {
            landAtY = cur.y
            landGround = map.surfaceBelow(cur.x, cur.z, cur.y)
          }
        }
        if (buddy.standingAt() === aisleSouth) break
      }
      assert.equal(buddy.standingAt(), aisleSouth)
      const jumpAndLand = events.filter(e => e.kind === 'jump' || e.kind === 'land')
      assert.deepEqual(jumpAndLand.map(e => e.kind), ['jump', 'land'], 'desk jump must emit one jump then one land')
      assert.equal(jumpAndLand[0].light, false)
      assert.ok(
        jumpAndLand[1].fall > 0.65 && jumpAndLand[1].fall < 0.85,
        `expected desk fall near 0.75 m, got ${jumpAndLand[1].fall}`,
      )
      assert.ok(
        landAtY !== null && Math.abs(landAtY - landGround) < 0.015,
        `landing should fire when on the ground (y=${landAtY}, ground=${landGround})`,
      )
    } finally {
      unsub()
    }
  }

  // 2. Walking emits steps only while moving on the ground, never while standing still or airborne.
  {
    const buddy = makeBuddy(11)
    const events = []
    const unsub = watchBuddySounds(e => events.push(e))
    try {
      for (let t = 0; t <= 1.0; t += 1 / 30) buddy.update(t)
      assert.equal(events.filter(e => e.kind === 'step').length, 0, 'standing still must emit no steps')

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

  // 3. Poke reactions: click, tickle, annoyed emit once each; hover emits nothing.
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

  // 4. Mischief emits 'knock' once at the bumped moment.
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

  // 5. Nap emits one yawn and one wake (ordinary on timeout, startled on wake()).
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

  // 6. Room sleep emits one yawn and room wake emits one ordinary wake.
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

  // 7. Zap emits one 'fall' (no double 'jump' on the fall) followed by a landing.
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
      const fallIdx = events.findIndex(e => e.kind === 'fall')
      const afterFall = events.slice(fallIdx + 1)
      assert.equal(afterFall.filter(e => e.kind === 'jump').length, 0, 'fall must not double with a jump')
      assert.equal(afterFall.filter(e => e.kind === 'land').length, 1, 'zap fall must be followed by one landing')
    } finally {
      unsub()
    }
  }
})

test('all 18 moves emit every cue once in order on a real createDeskBuddy and stop cueing when interrupted', async () => {
  const { mod } = await loadFresh({ withAudio: false })
  const { createDeskBuddy, watchBuddySounds, BUDDY_MOVE_IDS, BUDDY_MOVES, BUDDY_MOVE_CUES, map, layout } = mod

  const buddy = createDeskBuddy({
    stops: map.buddyStops,
    paths: map.buddyPaths,
    surfaceBelow: map.surfaceBelow,
    isWalkClear: map.isWalkClear,
    viewYaw: map.buddyViewYaw,
    height: layout.buddyHeight,
    dock: { reach: layout.buddyDockReach },
    seed: 41,
  })

  // Walk PIP to the open floor stop where every move fits.
  const openStop = map.buddyStops.findIndex(s => s.name === 'open-floor')
  let t = 0
  buddy.visit(openStop, t)
  for (; t <= 60 && buddy.standingAt() !== openStop; t += 1 / 30) buddy.update(t)
  assert.equal(buddy.standingAt(), openStop)

  for (const id of BUDDY_MOVE_IDS) {
    const expected = BUDDY_MOVE_CUES[id]
    assert.ok(expected.length > 0, `${id} must define at least one cue`)
    const received = []
    const unsub = watchBuddySounds(e => {
      if (e.kind === 'move' && e.move === id) received.push({ cue: e.cue, at: t - startT, asked: e.asked })
    })
    const startT = t
    try {
      assert.equal(buddy.perform(id, startT), true, `buddy.perform(${id}) should succeed at open-floor`)
      for (const end = startT + BUDDY_MOVES[id].duration + 0.5; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.move() === null) break
      }
      assert.equal(buddy.move(), null, `${id} should finish`)
      assert.deepEqual(
        received.map(r => r.cue),
        expected.map(c => c.cue),
        `${id} cues must fire once and in order`,
      )
      for (let i = 0; i < expected.length; i++) {
        assert.equal(received[i].asked, true)
        assert.ok(
          Math.abs(received[i].at - expected[i].at) <= 0.06,
          `${id} cue ${i} (${expected[i].cue}) fired at ${received[i].at.toFixed(3)}s, expected ~${expected[i].at}s`,
        )
      }
    } finally {
      unsub()
    }
  }

  // Interrupt a grounded multi-cue move ('clap') halfway through: remaining cues must not fire.
  {
    const received = []
    const unsub = watchBuddySounds(e => { if (e.kind === 'move' && e.move === 'clap') received.push(e.cue) })
    const startT = t
    try {
      assert.equal(buddy.perform('clap', startT), true)
      let cut = false
      for (const end = startT + BUDDY_MOVES.clap.duration + 0.5; t < end; t += 1 / 30) {
        buddy.update(t)
        if (!cut && t - startT >= 1.95) cut = true
        // attend() breaks the move and keeps PIP standing on open-floor instead of strolling away.
        if (cut) buddy.attend(t)
      }
      assert.equal(received.length, 2, `interrupted clap should emit only the first 2 claps, got ${received.length}`)
    } finally {
      unsub()
    }
  }

  // Interrupt an airborne move ('backflip') mid-flight: no further cues fire while finishing the landing.
  {
    const received = []
    const unsub = watchBuddySounds(e => { if (e.kind === 'move' && e.move === 'backflip') received.push(e.cue) })
    const startT = t
    try {
      assert.equal(buddy.perform('backflip', startT), true)
      let cut = false
      for (const end = startT + BUDDY_MOVES.backflip.duration + 0.5; t < end; t += 1 / 30) {
        buddy.update(t)
        if (!cut && t - startT >= 0.65) cut = true
        if (cut) buddy.attend(t)
      }
      assert.deepEqual(received, ['flip_wind', 'flip_up'], 'interrupted backflip must stop cueing after takeoff')
    } finally {
      unsub()
    }
  }

  // Reduced motion produces zero move sounds.
  {
    const received = []
    const unsub = watchBuddySounds(e => { if (e.kind === 'move') received.push(e) })
    try {
      buddy.setReducedMotion(true)
      assert.equal(buddy.perform('clap', t), false)
      for (const end = t + 2; t < end; t += 1 / 30) buddy.update(t)
      assert.equal(received.length, 0, 'reduced motion must emit no move sounds')
    } finally {
      buddy.setReducedMotion(false)
      unsub()
    }
  }
})

test('new prop, antic, and game sounds stay soft sine (peak <= 0.04, freq <= 900 Hz) across all six emotions, never cut reveal/result, and obey mute and room mute', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 5

  const capture = fn => {
    const startOsc = ctx.oscillators.length
    const startNoise = ctx.noiseSources.length
    fn()
    const notes = readNotes(ctx, startOsc)
    const noises = readNoise(ctx, startNoise)
    ctx.currentTime += 5
    return { notes, noises }
  }

  const newGestures = [
    'whee',
    'dizzy',
    'speaker_hum',
    'speaker_groove',
    'lamp_breath',
    'lamp_wake',
    'engine_hum',
    'peek',
    'dazed',
  ]
  const gameKinds = [
    'reveal',
    'pip_win',
    'player_win',
    'draw',
    'retry',
    'match_pip_win',
    'match_player_win',
  ]

  // 1. Every new sound is pure sine, no noise, peak <= 0.04, max freq <= 900 Hz across all 6 emotions.
  const happyGestureSigs = new Set()
  const happyGameSigs = new Set()
  for (const em of mod.PIP_3D_EMOTION_IDS) {
    for (const gesture of newGestures) {
      const cap = capture(() => mod.emitBuddySound({ kind: 'gesture', gesture, emotion: em }))
      assert.ok(cap.notes.length > 0, `${gesture} must play for ${em}`)
      assert.equal(cap.noises.length, 0, `${gesture} must not use noise for ${em}`)
      for (const n of cap.notes) {
        assert.equal(n.wave, 'sine', `${gesture} must be sine for ${em}`)
        assert.ok(n.peak > 0 && n.peak <= 0.04, `${gesture} peak ${n.peak} exceeded 0.04 for ${em}`)
        assert.ok(Math.max(...n.freqs) <= 900, `${gesture} freq ${n.freqs.join(',')} exceeded 900 Hz for ${em}`)
      }
      if (em === 'happy') happyGestureSigs.add(soundSignature(cap.notes))
    }
    for (const kind of gameKinds) {
      const cap = capture(() => assert.equal(mod.playPipGameSound(kind, em), true))
      assert.ok(cap.notes.length > 0, `game ${kind} must play for ${em}`)
      assert.equal(cap.noises.length, 0, `game ${kind} must not use noise for ${em}`)
      for (const n of cap.notes) {
        assert.equal(n.wave, 'sine', `game ${kind} must be sine for ${em}`)
        assert.ok(n.peak > 0 && n.peak <= 0.04, `game ${kind} peak ${n.peak} exceeded 0.04 for ${em}`)
        assert.ok(Math.max(...n.freqs) <= 900, `game ${kind} freq ${n.freqs.join(',')} exceeded 900 Hz for ${em}`)
      }
      if (em === 'happy') happyGameSigs.add(soundSignature(cap.notes))
    }
  }
  assert.equal(happyGestureSigs.size, newGestures.length, 'each new body sound must be distinct')
  assert.equal(happyGameSigs.size, gameKinds.length, 'each game sound must be distinct')

  // 2. Game reveal and result play back-to-back without cutting each other off or overlapping.
  const soloReveal = capture(() => assert.equal(mod.playPipGameSound('reveal'), true))
  const soloRevealDur = Math.max(...soloReveal.notes.map(n => n.stop)) - Math.min(...soloReveal.notes.map(n => n.start))

  const pairStart = ctx.oscillators.length
  assert.equal(mod.playPipGameSound('reveal'), true)
  assert.equal(mod.playPipGameSound('match_pip_win'), true)
  const pairVoices = groupByVoice(readNotes(ctx, pairStart))
    .map(items => ({ start: Math.min(...items.map(n => n.start)), stop: Math.max(...items.map(n => n.stop)) }))
    .sort((a, b) => a.start - b.start)
  assert.equal(pairVoices.length, 2, 'reveal and result must both schedule as separate voices')
  assert.ok(
    Math.abs(pairVoices[0].stop - pairVoices[0].start - soloRevealDur) < 1e-6,
    'result must not cut reveal short',
  )
  assert.ok(pairVoices[0].stop < pairVoices[1].start, 'reveal must finish before result starts')

  // Muting mid-reveal cuts both the active reveal and the queued result immediately.
  ctx.currentTime += 0.02
  const cutAt = ctx.currentTime
  mod.musicEngine.setMuted(true)
  const afterCut = readNotes(ctx, pairStart)
  assert.ok(Math.max(...afterCut.map(n => n.stop)) <= cutAt + 0.02, 'room mute must cut both reveal and queued result')
  mod.musicEngine.setMuted(false)

  // 3. Every new body sound and game sound is silent when PIP is muted and when room sound is muted.
  for (const mode of ['pip-muted', 'room-muted']) {
    ctx.currentTime += 5
    if (mode === 'pip-muted') mod.updatePipPresence({ muted: true, visible: true, asleep: false })
    else {
      mod.updatePipPresence({ muted: false, visible: true, asleep: false })
      mod.musicEngine.setMuted(true)
    }
    const before = ctx.oscillators.length
    for (const gesture of newGestures) {
      mod.emitBuddySound({ kind: 'gesture', gesture, emotion: 'happy' })
    }
    for (const kind of gameKinds) {
      assert.equal(mod.playPipGameSound(kind, 'happy'), false, `${kind} must return false under ${mode}`)
    }
    assert.equal(ctx.oscillators.length, before, `all new sounds must stay silent under ${mode}`)
  }
  mod.musicEngine.setMuted(false)
  mod.updatePipPresence({ muted: false, visible: true, asleep: false })
})

test('speaker dancing stays silent while room music plays and resumes when music stops', async t => {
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
  URL.createObjectURL = () => 'blob:fake-speaker-track'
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

  // Quiet room: speaker hum and groove both play.
  const beforeQuiet = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'gesture', gesture: 'speaker_hum', emotion: 'happy' })
  assert.ok(ctx.oscillators.length > beforeQuiet, 'speaker_hum must play when music is off')
  ctx.currentTime = 4
  const beforeGroove = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'gesture', gesture: 'speaker_groove', emotion: 'happy' })
  assert.ok(ctx.oscillators.length > beforeGroove, 'speaker_groove must play when music is off')

  // Music playing: both speaker sounds must stay silent.
  await mod.musicEngine.addLocalFiles([{ name: 'demo.mp3' }])
  mod.musicEngine.togglePlay()
  assert.equal(mod.musicEngine.getSnapshot().playing, true)

  ctx.currentTime = 6
  const beforeMusic = ctx.oscillators.length
  mod.emitBuddySound({ kind: 'gesture', gesture: 'speaker_hum', emotion: 'happy' })
  ctx.currentTime = 8
  mod.emitBuddySound({ kind: 'gesture', gesture: 'speaker_groove', emotion: 'happy' })
  assert.equal(ctx.oscillators.length, beforeMusic, 'speaker dancing must stay silent while room music plays')

  // Music stopped: speaker dancing sounds again.
  mod.musicEngine.togglePlay()
  ctx.currentTime = 10
  mod.emitBuddySound({ kind: 'gesture', gesture: 'speaker_hum', emotion: 'happy' })
  assert.ok(ctx.oscillators.length > beforeMusic, 'speaker_hum must resume once music stops')
})

test('real createDeskBuddy emits each new prop and antic sound once at its moment and stays silent under reduced motion', async () => {
  const { mod } = await loadFresh({ withAudio: false })
  const { createDeskBuddy, watchBuddySounds, map, layout } = mod

  const makeBuddyAt = (stop, seed) => {
    const buddy = createDeskBuddy({
      stops: map.buddyStops,
      paths: map.buddyPaths,
      surfaceBelow: map.surfaceBelow,
      isWalkClear: map.isWalkClear,
      viewYaw: map.buddyViewYaw,
      height: layout.buddyHeight,
      dock: { reach: layout.buddyDockReach },
      seed,
    })
    let t = 0
    buddy.visit(stop, 0)
    for (; t <= 120 && buddy.standingAt() !== stop; t += 1 / 30) buddy.update(t)
    assert.equal(buddy.standingAt(), stop, `buddy must reach stop ${map.buddyStops[stop].name}`)
    return { buddy, t }
  }

  // 1. Turntable: one whee getting going on the record, one dizzy wobble getting off.
  {
    const stop = map.BUDDY_PROPS.turntable.stop
    const { buddy, t: startT } = makeBuddyAt(stop, 51)
    let t = startT
    const timed = []
    const unsub = watchBuddySounds(event => timed.push({ event, t }))
    try {
      assert.equal(buddy.interactProp('turntable', t), true)
      for (const end = t + 20; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.propActivity() === null && buddy.standingAt() === stop) break
      }
      assert.equal(buddy.propActivity(), null)
      const whees = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'whee')
      const dizzies = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'dizzy')
      assert.equal(whees.length, 1, 'turntable must emit whee once')
      assert.equal(dizzies.length, 1, 'turntable must emit dizzy once on dismount')
      assert.ok(dizzies[0].t > whees[0].t, 'dizzy must follow whee')
    } finally {
      unsub()
    }
  }

  // 2. Speakers: one start hum, then soft groove pairs never over 1 in 2 seconds.
  {
    const stop = map.BUDDY_PROPS.speakers.stop
    const { buddy, t: startT } = makeBuddyAt(stop, 53)
    let t = startT
    const timed = []
    const unsub = watchBuddySounds(event => timed.push({ event, t }))
    try {
      assert.equal(buddy.interactProp('speakers', t), true)
      for (const end = t + 10; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.propActivity() === null) break
      }
      assert.equal(buddy.propActivity(), null)
      const hums = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'speaker_hum')
      const grooves = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'speaker_groove')
      assert.equal(hums.length, 1, 'speakers must emit start hum once')
      assert.ok(grooves.length >= 1 && grooves.length <= 2, `expected 1-2 speaker groove cues, got ${grooves.length}`)
      const times = [hums[0].t, ...grooves.map(x => x.t)]
      for (let i = 1; i < times.length; i++) {
        assert.ok(times[i] - times[i - 1] >= 2 - 1e-6, `speaker cues spaced by ${(times[i] - times[i - 1]).toFixed(2)}s (< 2s)`)
      }
    } finally {
      unsub()
    }
  }

  // 3. Lamp: one quiet sleepy breath on the 2nd nod, and one small sound coming to.
  {
    const stop = map.BUDDY_PROPS.lamp.stop
    const { buddy, t: startT } = makeBuddyAt(stop, 59)
    let t = startT
    const timed = []
    const unsub = watchBuddySounds(event => timed.push({ event, t }))
    try {
      assert.equal(buddy.interactProp('lamp', t), true)
      for (const end = t + 10; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.propActivity() === null) break
      }
      assert.equal(buddy.propActivity(), null)
      const breaths = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'lamp_breath')
      const wakes = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'lamp_wake')
      assert.equal(breaths.length, 1, 'lamp must emit sleepy breath once during the 5.5s doze')
      assert.equal(wakes.length, 1, 'lamp must emit lamp_wake once as it comes to')
      assert.ok(wakes[0].t > breaths[0].t, 'lamp_wake must follow lamp_breath')
    } finally {
      unsub()
    }
  }

  // 4. Porsche: one soft engine hum splits the >3s silent drive stretch between vroom and toot.
  {
    const stop = map.BUDDY_PROPS.porsche.stop
    const { buddy, t: startT } = makeBuddyAt(stop, 61)
    let t = startT
    const timed = []
    const unsub = watchBuddySounds(event => timed.push({ event, t }))
    try {
      assert.equal(buddy.interactProp('porsche', t), true)
      for (const end = t + 25; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.propActivity() === null && buddy.standingAt() === stop) break
      }
      assert.equal(buddy.propActivity(), null)
      const vrooms = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'vroom')
      const hums = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'engine_hum')
      const toots = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'toot')
      assert.equal(vrooms.length, 1)
      assert.equal(hums.length, 1, 'porsche drive must emit engine_hum once')
      assert.equal(toots.length, 1)
      assert.ok(hums[0].t > vrooms[0].t && hums[0].t < toots[0].t, 'engine_hum must fall between vroom and toot')
      assert.ok(hums[0].t - vrooms[0].t <= 3 && toots[0].t - hums[0].t <= 3, 'no drive gap should exceed 3s')
    } finally {
      unsub()
    }
  }

  // 5. Hide and seek: emits peek once after tucking behind cover.
  {
    const spot = map.hideSpotFor('shelf')
    const { buddy, t: startT } = makeBuddyAt(spot.stop, 67)
    let t = startT
    const timed = []
    const unsub = watchBuddySounds(event => timed.push({ event, t }))
    try {
      assert.equal(buddy.hideBehind(spot, t), true)
      for (const end = t + 8; t < end; t += 1 / 30) buddy.update(t)
      const tucks = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'tuck')
      const peeks = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'peek')
      assert.equal(tucks.length, 1)
      assert.equal(peeks.length, 1, 'hide and seek must emit peek once')
      assert.ok(peeks[0].t > tucks[0].t, 'peek must follow tuck')
    } finally {
      unsub()
    }
  }

  // 6. Zap: emits dazed once while lying flat on its back before shaking it off.
  {
    const stop = map.BUDDY_ZAP.stop
    const { buddy, t: startT } = makeBuddyAt(stop, 71)
    let t = startT
    const timed = []
    const unsub = watchBuddySounds(event => timed.push({ event, t }))
    try {
      assert.equal(buddy.zap(map.BUDDY_ZAP, t), true)
      for (const end = t + 25; t < end; t += 1 / 30) {
        buddy.update(t)
        if (buddy.mood() === null && buddy.standingAt() === stop) break
      }
      const dazeds = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'dazed')
      const shakes = timed.filter(x => x.event.kind === 'gesture' && x.event.gesture === 'shake')
      assert.equal(dazeds.length, 1, 'zap must emit dazed once')
      assert.equal(shakes.length, 1)
      assert.ok(dazeds[0].t < shakes[0].t, 'dazed must come before shake')
    } finally {
      unsub()
    }
  }

  // 7. Reduced motion blocks the new body sounds.
  {
    const stop = map.BUDDY_PROPS.speakers.stop
    const { buddy, t: startT } = makeBuddyAt(stop, 73)
    let t = startT
    const events = []
    const unsub = watchBuddySounds(event => events.push(event))
    try {
      buddy.setReducedMotion(true)
      assert.equal(buddy.interactProp('speakers', t), true)
      for (const end = t + 6; t < end; t += 1 / 30) buddy.update(t)
      assert.equal(
        events.filter(e => e.kind === 'gesture' && (e.gesture === 'speaker_hum' || e.gesture === 'speaker_groove')).length,
        0,
        'reduced motion must emit no speaker sounds',
      )
    } finally {
      buddy.setReducedMotion(false)
      unsub()
    }
  }
})

test('all 18 moves have distinct sound pictures within softness limits across all six emotions and never cut or drop their own cues', async () => {
  const { mod, env } = await loadFresh({ initialState: 'running' })
  env.fakeWindow.dispatchGesture('pointerdown')
  mod.playPipBeat(0)
  const ctx = env.contexts[0]
  ctx.currentTime = 10

  const happyMoveSigs = new Set()

  for (const em of mod.PIP_3D_EMOTION_IDS) {
    for (const id of mod.BUDDY_MOVE_IDS) {
      const cues = mod.BUDDY_MOVE_CUES[id]
      assert.ok(cues.length > 0, `${id} must have cues`)

      // Measure each cue solo first so we can prove no cue gets cut short during full playback.
      const soloDurations = []
      for (const { cue } of cues) {
        const osc0 = ctx.oscillators.length
        const noise0 = ctx.noiseSources.length
        mod.emitBuddySound({ kind: 'move', move: id, cue, asked: true, emotion: em })
        const notes = readNotes(ctx, osc0)
        const noises = readNoise(ctx, noise0)
        assert.ok(notes.length > 0, `${id}/${cue} must play for ${em}`)
        for (const n of notes) {
          assert.ok(n.wave === 'sine' || n.wave === 'triangle', `${id}/${cue} wave ${n.wave} must be sine or triangle`)
          assert.ok(
            n.peak >= 0.018 && n.peak <= 0.0425,
            `${id}/${cue} peak ${n.peak.toFixed(5)} outside [0.018, 0.0425] for ${em}`,
          )
          for (const hz of n.freqs) {
            assert.ok(hz >= 300 && hz <= 1000, `${id}/${cue} freq ${hz.toFixed(1)} Hz outside [300, 1000] for ${em}`)
          }
        }
        for (const b of noises) {
          assert.ok(b.peak <= 0.016, `${id}/${cue} breath noise ${b.peak.toFixed(5)} too loud for ${em}`)
          for (const hz of b.freqs) {
            assert.ok(hz >= 300 && hz <= 1000, `${id}/${cue} breath freq ${hz.toFixed(1)} Hz outside [300, 1000] for ${em}`)
          }
        }
        const items = [...notes, ...noises]
        soloDurations.push(Math.max(...items.map(i => i.stop)) - Math.min(...items.map(i => i.start)))
        ctx.currentTime += 5
      }

      // Now play the full move at its BUDDY_MOVE_CUES timestamps through the scheduler.
      const moveStart = ctx.currentTime
      const osc0 = ctx.oscillators.length
      const noise0 = ctx.noiseSources.length
      for (const { at, cue } of cues) {
        ctx.currentTime = moveStart + at
        mod.emitBuddySound({ kind: 'move', move: id, cue, asked: true, emotion: em })
      }
      const notes = readNotes(ctx, osc0)
      const noises = readNoise(ctx, noise0)
      const voices = groupByVoice(notes, noises)
        .map(items => ({
          start: Math.min(...items.map(i => i.start)),
          stop: Math.max(...items.map(i => i.stop)),
        }))
        .sort((a, b) => a.start - b.start)

      assert.equal(voices.length, cues.length, `${id} must schedule all ${cues.length} cues without drops for ${em}`)
      for (let i = 0; i < voices.length; i++) {
        const dur = voices[i].stop - voices[i].start
        assert.ok(
          Math.abs(dur - soloDurations[i]) < 1e-6,
          `${id} cue ${i} (${cues[i].cue}) was cut short for ${em} (${dur.toFixed(3)}s vs ${soloDurations[i].toFixed(3)}s)`,
        )
        if (i > 0) {
          assert.ok(
            voices[i - 1].stop <= voices[i].start + 1e-9,
            `${id} cue ${i - 1} overlapped cue ${i} for ${em}`,
          )
        }
      }

      if (em === 'happy') {
        happyMoveSigs.add(soundSignature(notes))
        if (id === 'clap') assert.equal(noises.length, 0, 'clap must be woody tones without hiss')
        if (id === 'hum') assert.ok(notes.length >= 6 && notes.length <= 8, `hum should have 6-8 notes, got ${notes.length}`)
        if (id === 'kick_pebble') {
          const peaks = notes.slice(1).map(n => n.peak)
          for (let i = 1; i < peaks.length; i++) {
            assert.ok(peaks[i] < peaks[i - 1], `pebble bounce ${i} must be softer than ${i - 1}`)
          }
        }
      }
      ctx.currentTime = moveStart + mod.BUDDY_MOVES[id].duration + 5
    }
  }

  assert.equal(happyMoveSigs.size, mod.BUDDY_MOVE_IDS.length, 'every move must have its own distinct sound picture')
})

test('the stage PIP is no longer silent and asked moves sound on the stage even under music', async t => {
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
  URL.createObjectURL = () => 'blob:fake-stage-track'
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
  const buddy = mod.createStageBuddy()
  let simT = 10
  for (; simT < 10.5; simT += 1 / 60) buddy.update(simT)

  // Stage buddy emits real asked move cues and schedules audio through pipVoice.
  const quietOsc0 = ctx.oscillators.length
  assert.equal(buddy.perform('twirl', simT), true)
  for (const end = simT + mod.BUDDY_MOVES.twirl.duration + 0.2; simT < end; simT += 1 / 30) {
    ctx.currentTime = simT
    buddy.update(simT)
  }
  const quietNotes = readNotes(ctx, quietOsc0)
  assert.ok(quietNotes.length > 0, 'stage PIP must make sound when performing a move')
  const quietPeak = Math.max(...quietNotes.map(n => n.peak))

  // Under room music, an asked dance move on the stage still sounds, ducked to ~35%.
  await mod.musicEngine.addLocalFiles([{ name: 'stage.mp3' }])
  mod.musicEngine.togglePlay()
  assert.equal(mod.musicEngine.getSnapshot().playing, true)

  simT += 1
  const musicOsc0 = ctx.oscillators.length
  assert.equal(buddy.perform('twirl', simT), true)
  for (const end = simT + mod.BUDDY_MOVES.twirl.duration + 0.2; simT < end; simT += 1 / 30) {
    ctx.currentTime = simT
    buddy.update(simT)
  }
  const musicNotes = readNotes(ctx, musicOsc0)
  assert.ok(musicNotes.length > 0, 'asked move on the stage must still sound under room music')
  const ratio = Math.max(...musicNotes.map(n => n.peak)) / quietPeak
  assert.ok(ratio > 0.3 && ratio < 0.4, `expected ~35% ducked peak under music, got ${(ratio * 100).toFixed(1)}%`)

  // Muting PIP silences the stage PIP too.
  mod.musicEngine.togglePlay()
  mod.updatePipPresence({ muted: true, visible: true, asleep: false })
  simT += 1
  const mutedOsc0 = ctx.oscillators.length
  assert.equal(buddy.perform('clap', simT), true)
  for (const end = simT + mod.BUDDY_MOVES.clap.duration + 0.2; simT < end; simT += 1 / 30) {
    ctx.currentTime = simT
    buddy.update(simT)
  }
  assert.equal(ctx.oscillators.length, mutedOsc0, 'muted PIP must stay silent on the stage')
})
