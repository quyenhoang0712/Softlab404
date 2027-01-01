import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import { TO_3D_EMOTION } from '../body/buddyFeelings'
import type { BuddyMoveCueKind, BuddyMoveId } from '../body/buddyMoves'
import {
  watchBuddySounds,
  type BuddyGestureSoundKind,
  type BuddyPokeKind,
  type BuddySoundEvent,
} from '../body/buddySounds'
import { audioContext, isRoomMusicPlaying, isRoomMuted, watchRoomSound } from '../host/room'
import { getPipMood } from '../moodBridge'
import { getPipPresence, pipMayTalk, watchPipPresence } from '../presence'

interface EmotionSoundSpec {
  wave: OscillatorType
  /** Sequence of frequency notes (Hz) played in order. */
  notes: readonly number[]
  /** Duration of each note (seconds). */
  stepSec: number
  /** Peak gain (kept soft and pleasant). */
  gain: number
}

type NotePitch = number | readonly [fromHz: number, toHz: number]

interface NoiseBurstSpec {
  freq: number
  q: number
  durSec: number
  gain: number
  delaySec?: number
}

interface SoundSpec {
  wave: OscillatorType
  notes: readonly NotePitch[]
  stepSec: number
  gain: number
  noise?: NoiseBurstSpec
}

interface BaseSoundSpec {
  wave?: OscillatorType
  notes: readonly NotePitch[]
  stepSec: number
  gain: number
  noise?: NoiseBurstSpec
}

interface VoiceToneSpec {
  pitch: number
  speed: number
  wave: OscillatorType
  gain: number
}

/**
 * Distinct synthesized Web Audio cues for PIP's six 3D emotions:
 * - happy: bright ascending major chirp
 * - sad: gentle descending minor sigh
 * - sulky: clipped low grumpy double-buzz
 * - excited: rapid sparkly arpeggio
 * - shy: quiet fluttered double-pip
 * - sleepy: slow low falling yawn
 */
export const PIP_EMOTION_SOUNDS: Record<Pip3DEmotionId, EmotionSoundSpec> = {
  happy: { wave: 'sine', notes: [523.25, 659.25, 783.99], stepSec: 0.085, gain: 0.08 },
  sad: { wave: 'sine', notes: [392.0, 329.63, 277.18], stepSec: 0.16, gain: 0.065 },
  sulky: { wave: 'triangle', notes: [220.0, 185.0], stepSec: 0.11, gain: 0.085 },
  excited: { wave: 'triangle', notes: [587.33, 739.99, 880.0, 1174.66], stepSec: 0.06, gain: 0.08 },
  shy: { wave: 'sine', notes: [440.0, 493.88, 466.16], stepSec: 0.095, gain: 0.045 },
  sleepy: { wave: 'sine', notes: [311.13, 246.94, 207.65], stepSec: 0.21, gain: 0.05 },
}

/** One voice coloring table applied across all talking and body sounds for PIP's six emotions. */
const VOICE_TONES: Record<Pip3DEmotionId, VoiceToneSpec> = {
  happy: { pitch: 1.08, speed: 1.12, wave: 'sine', gain: 0.95 },
  sad: { pitch: 0.84, speed: 0.82, wave: 'sine', gain: 0.78 },
  sulky: { pitch: 0.74, speed: 0.94, wave: 'triangle', gain: 0.92 },
  excited: { pitch: 1.24, speed: 1.32, wave: 'triangle', gain: 1.0 },
  shy: { pitch: 1.02, speed: 0.96, wave: 'sine', gain: 0.65 },
  sleepy: { pitch: 0.68, speed: 0.68, wave: 'sine', gain: 0.68 },
}

const PRIORITY = {
  step: 1,
  talk: 2,
  yawn: 3,
  emotion: 4,
  move: 5,
  action: 6,
  beat: 7,
} as const

const GAIN_CAP = {
  step: 0.004,
  talk: 0.03,
  other: 0.085,
} as const

const MUSIC_DUCK = 0.35
const FADE_OUT_SEC = 0.015
const MIN_GAIN = 0.0001
const EMOTION_GAP_MS = 500

const SPEAKABLE_CHAR = /[\p{L}\p{N}]/u
const TALK_CADENCE = 3
const TALK_NOTES = [480.0, 523.25, 587.33, 659.25, 698.46, 783.99, 880.0] as const

/** Spontaneous dance moves stay quiet while turntable music plays; moves asked by name still sound. */
const DANCE_MOVES = new Set<BuddyMoveId>([
  'twirl',
  'wiggle',
  'clap',
  'hum',
  'jumping_jacks',
  'robot_dance',
  'victory',
])

/** Steps never stop coming: a low, soft pat, felt more than heard. */
const STEP_SOUNDS: Record<'left' | 'right', BaseSoundSpec> = {
  left: { wave: 'sine', notes: [[235, 160]], stepSec: 0.075, gain: 0.004 },
  right: { wave: 'sine', notes: [[255, 175]], stepSec: 0.075, gain: 0.004 },
}
/** Not every step is heard: a patter in the ear soon annoys. */
const STEP_GAP_SEC = 0.42

/** What PIP's body does sounds lower and softer than its voice. */
const BODY_PITCH = 0.8
const BODY_LEVEL = 0.5
/** Nothing of PIP is sharp: what lies above this is rolled off. */
const SOFT_ABOVE_HZ = 1500

const JUMP_SOUNDS: Record<'normal' | 'light', BaseSoundSpec> = {
  normal: { notes: [[500, 940], [740, 1220]], stepSec: 0.048, gain: 0.06 },
  light: { notes: [[580, 920]], stepSec: 0.042, gain: 0.038 },
}

const FALL_SOUND: BaseSoundSpec = {
  wave: 'triangle',
  notes: [[1180, 820], [780, 540], [560, 450]],
  stepSec: 0.082,
  gain: 0.072,
  noise: { freq: 920, q: 1.2, durSec: 0.09, gain: 0.022 },
}

const KNOCK_SOUND: BaseSoundSpec = {
  wave: 'triangle',
  notes: [680, 1040, 560],
  stepSec: 0.052,
  gain: 0.076,
  noise: { freq: 1180, q: 2.0, durSec: 0.036, gain: 0.046 },
}

const POKE_SOUNDS: Record<BuddyPokeKind, BaseSoundSpec> = {
  click: { notes: [620, 860], stepSec: 0.062, gain: 0.068 },
  tickle: { notes: [740, 920, 820, 1120], stepSec: 0.046, gain: 0.07 },
  annoyed: { wave: 'triangle', notes: [580, 490, 450], stepSec: 0.072, gain: 0.076 },
}

const YAWN_SOUND: BaseSoundSpec = {
  notes: [[540, 640], [620, 450]],
  stepSec: 0.18,
  gain: 0.058,
}

const WAKE_SOUNDS: Record<'ordinary' | 'startled', BaseSoundSpec> = {
  ordinary: { notes: [523.25, 659.25, 880.0], stepSec: 0.095, gain: 0.064 },
  startled: { wave: 'triangle', notes: [[580, 1160], 1320], stepSec: 0.052, gain: 0.078 },
}

const MOVE_CUE_SOUNDS: Record<BuddyMoveCueKind, BaseSoundSpec> = {
  whirl: { notes: [[580, 1180], [920, 640]], stepSec: 0.07, gain: 0.052 },
  settle: {
    wave: 'triangle',
    notes: [[680, 490], 980],
    stepSec: 0.034,
    gain: 0.04,
    noise: { freq: 960, q: 2.0, durSec: 0.02, gain: 0.02 },
  },
  wiggle_a: { notes: [[640, 820]], stepSec: 0.048, gain: 0.046 },
  wiggle_b: { notes: [[780, 600]], stepSec: 0.048, gain: 0.046 },
  clap: {
    wave: 'triangle',
    notes: [[1080, 680]],
    stepSec: 0.026,
    gain: 0.046,
    noise: { freq: 1450, q: 1.4, durSec: 0.03, gain: 0.052 },
  },
  hum_1: { notes: [587.33], stepSec: 0.13, gain: 0.044 },
  hum_2: { notes: [659.25], stepSec: 0.13, gain: 0.046 },
  hum_3: { notes: [783.99], stepSec: 0.13, gain: 0.048 },
  hum_4: { notes: [[739.99, 659.25]], stepSec: 0.16, gain: 0.044 },
  flip_up: { notes: [[560, 1280], 1380], stepSec: 0.058, gain: 0.064 },
  heavy_land: {
    wave: 'triangle',
    notes: [[600, 460], 890, 1140],
    stepSec: 0.06,
    gain: 0.068,
    noise: { freq: 800, q: 1.6, durSec: 0.045, gain: 0.048 },
  },
  jack_up: { wave: 'triangle', notes: [[640, 960]], stepSec: 0.038, gain: 0.046 },
  jack_down: {
    wave: 'triangle',
    notes: [[720, 490]],
    stepSec: 0.03,
    gain: 0.042,
    noise: { freq: 1020, q: 2.0, durSec: 0.02, gain: 0.024 },
  },
  servo_a: { wave: 'triangle', notes: [680, 960], stepSec: 0.032, gain: 0.052 },
  servo_b: { wave: 'triangle', notes: [920, 620], stepSec: 0.032, gain: 0.052 },
  servo_c: { wave: 'triangle', notes: [780, 1140], stepSec: 0.032, gain: 0.054 },
  fanfare_1: { wave: 'triangle', notes: [587.33, 739.99, 880.0], stepSec: 0.052, gain: 0.062 },
  fanfare_2: { wave: 'triangle', notes: [880.0, 1174.66], stepSec: 0.072, gain: 0.066 },
  hide_pat: {
    wave: 'triangle',
    notes: [[680, 520]],
    stepSec: 0.036,
    gain: 0.038,
    noise: { freq: 920, q: 1.8, durSec: 0.024, gain: 0.02 },
  },
  peek_chirp: { notes: [[720, 920]], stepSec: 0.055, gain: 0.046 },
  boo_pop: { notes: [740, 1046.5, 1318.5], stepSec: 0.046, gain: 0.064 },
  shuffle: {
    wave: 'triangle',
    notes: [[640, 540]],
    stepSec: 0.05,
    gain: 0.034,
    noise: { freq: 1050, q: 2.4, durSec: 0.045, gain: 0.022 },
  },
  stomp: {
    wave: 'triangle',
    notes: [[590, 455], 820],
    stepSec: 0.046,
    gain: 0.068,
    noise: { freq: 760, q: 1.6, durSec: 0.038, gain: 0.048 },
  },
  hmph: {
    wave: 'triangle',
    notes: [[620, 470]],
    stepSec: 0.068,
    gain: 0.06,
    noise: { freq: 980, q: 1.3, durSec: 0.05, gain: 0.032 },
  },
  hmph_small: {
    wave: 'triangle',
    notes: [[580, 465]],
    stepSec: 0.05,
    gain: 0.046,
    noise: { freq: 940, q: 1.4, durSec: 0.034, gain: 0.022 },
  },
  kick: {
    wave: 'triangle',
    notes: [[680, 980]],
    stepSec: 0.036,
    gain: 0.054,
    noise: { freq: 1120, q: 1.8, durSec: 0.026, gain: 0.03 },
  },
  pebble: { wave: 'triangle', notes: [1120, 940, 1240], stepSec: 0.03, gain: 0.038 },
  sigh: { notes: [[620, 460]], stepSec: 0.14, gain: 0.044 },
  slump_down: { notes: [[680, 520], [540, 455]], stepSec: 0.085, gain: 0.048 },
  push_up: { notes: [[480, 660]], stepSec: 0.075, gain: 0.044 },
  stretch_up: { notes: [[520, 760]], stepSec: 0.11, gain: 0.048 },
  stretch_yawn: { notes: [[660, 740], [720, 470]], stepSec: 0.11, gain: 0.052 },
  visor_up: { wave: 'triangle', notes: [[680, 960]], stepSec: 0.034, gain: 0.046 },
  scan_a: { notes: [760, 880], stepSec: 0.048, gain: 0.042 },
  scan_b: { notes: [880, 740], stepSec: 0.048, gain: 0.042 },
  scratch: {
    wave: 'triangle',
    notes: [[980, 760]],
    stepSec: 0.028,
    gain: 0.036,
    noise: { freq: 1380, q: 2.5, durSec: 0.022, gain: 0.024 },
  },
  sniff_1: {
    notes: [[620, 780]],
    stepSec: 0.068,
    gain: 0.042,
    noise: { freq: 1200, q: 1.5, durSec: 0.05, gain: 0.02 },
  },
  sniff_2: {
    notes: [[740, 960]],
    stepSec: 0.075,
    gain: 0.048,
    noise: { freq: 1320, q: 1.5, durSec: 0.055, gain: 0.024 },
  },
  achoo: {
    wave: 'triangle',
    notes: [[1240, 640], [760, 490]],
    stepSec: 0.048,
    gain: 0.07,
    noise: { freq: 1400, q: 0.9, durSec: 0.075, gain: 0.062 },
  },
  shake: {
    wave: 'triangle',
    notes: [780, 1020, 740, 960],
    stepSec: 0.028,
    gain: 0.046,
    noise: { freq: 1260, q: 2.0, durSec: 0.06, gain: 0.026 },
  },
}

const GESTURE_SOUNDS: Record<BuddyGestureSoundKind, BaseSoundSpec> = {
  wave: { notes: [660, 880], stepSec: 0.055, gain: 0.05 },
  grumble: {
    wave: 'triangle',
    notes: [[540, 465], [510, 455]],
    stepSec: 0.085,
    gain: 0.06,
    noise: { freq: 780, q: 1.8, durSec: 0.05, gain: 0.022 },
  },
  pout: { wave: 'triangle', notes: [[640, 470]], stepSec: 0.08, gain: 0.054 },
  startle: { wave: 'triangle', notes: [[640, 1280], 1120], stepSec: 0.046, gain: 0.072 },
  cower: { notes: [760, 680, 720, 620], stepSec: 0.044, gain: 0.048 },
  tuck: {
    wave: 'triangle',
    notes: [[740, 520]],
    stepSec: 0.042,
    gain: 0.04,
    noise: { freq: 1120, q: 1.6, durSec: 0.036, gain: 0.026 },
  },
  doze: { notes: [[560, 460]], stepSec: 0.14, gain: 0.042 },
  grab: {
    wave: 'triangle',
    notes: [[920, 640]],
    stepSec: 0.03,
    gain: 0.052,
    noise: { freq: 1320, q: 2.2, durSec: 0.024, gain: 0.034 },
  },
  heave: { notes: [[520, 720]], stepSec: 0.075, gain: 0.048 },
  vroom: { wave: 'triangle', notes: [[520, 760], [640, 960]], stepSec: 0.07, gain: 0.056 },
  toot: { wave: 'triangle', notes: [880, 1174.66], stepSec: 0.06, gain: 0.058 },
  shake: MOVE_CUE_SOUNDS.shake,
  zap: {
    wave: 'triangle',
    notes: [1320, 680, 1460, 740, 1180],
    stepSec: 0.032,
    gain: 0.072,
    noise: { freq: 1480, q: 1.1, durSec: 0.11, gain: 0.048 },
  },
  sigh: MOVE_CUE_SOUNDS.sigh,
  nod_catch: { notes: [[560, 880]], stepSec: 0.048, gain: 0.048 },
}

/** Scales landing weight and tail length by how far PIP fell, keeping every note audible on laptop speakers. */
function buildLandSound(fall: number, light = false): BaseSoundSpec {
  const clamped = Math.max(0, Number.isFinite(fall) ? fall : 0)
  const w = light ? Math.min(0.12, clamped / 0.85) : Math.min(1, clamped / 0.85)
  if (w < 0.25) {
    return {
      wave: 'triangle',
      notes: [[700, 490], 1060],
      stepSec: 0.034 + 0.02 * w,
      gain: 0.036 + 0.02 * w,
      noise: { freq: 980, q: 1.8, durSec: 0.022, gain: 0.022 },
    }
  }
  return {
    wave: 'triangle',
    notes: [[640 - 80 * w, 490 - 30 * w], 920 - 60 * w, 1180 - 80 * w],
    stepSec: 0.048 + 0.032 * w,
    gain: 0.052 + 0.028 * w,
    noise: { freq: 860 - 140 * w, q: 1.5, durSec: 0.035 + 0.025 * w, gain: 0.038 + 0.025 * w },
  }
}

interface ScheduledSource {
  node: { stop(at?: number): void }
  stopAt: number
}

interface ActiveVoice {
  ctx: AudioContext
  priority: number
  moveId?: BuddyMoveId
  master: GainNode
  sources: ScheduledSource[]
  startAt: number
  endAt: number
}

let lastPlayedAt = -Infinity
let lastStepAt = -Infinity
let active: ActiveVoice | null = null
let quietAt = 0
let cachedCtx: AudioContext | null = null
let gestureSeen = false
const noiseBuffers = new WeakMap<AudioContext, AudioBuffer>()

const GESTURE_EVENTS = ['pointerdown', 'keydown', 'click', 'touchstart'] as const

function hasUserGesture(): boolean {
  if (gestureSeen) return true
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }
    if (nav.userActivation?.hasBeenActive) {
      gestureSeen = true
      return true
    }
  }
  return false
}

function installGestureListeners(): void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return
  const onGesture = () => {
    gestureSeen = true
    for (const type of GESTURE_EVENTS) window.removeEventListener(type, onGesture, true)
    // Resume a context that was previously created while suspended, now that we are in a gesture.
    if (cachedCtx && cachedCtx.state === 'suspended') {
      cachedCtx = audioContext()
    }
  }
  for (const type of GESTURE_EVENTS) {
    window.addEventListener(type, onGesture, { capture: true, passive: true })
  }
}

/** Silent by the visitor's word to PIP, or by the room's speaker button. */
const mayMakeSound = () => pipMayTalk(getPipPresence()) && !isRoomMuted()

function getRunningContext(passive: boolean): AudioContext | null {
  if (cachedCtx) {
    if (cachedCtx.state === 'running') return cachedCtx
    // Passive sounds (steps, talking, autonomous motion) must not call audioContext() -> primeChime() -> resume().
    if (passive) return null
  }
  if (passive && !hasUserGesture()) return null
  const ctx = audioContext()
  if (!ctx) return null
  cachedCtx = ctx
  if (ctx.state !== 'running') return null
  gestureSeen = true
  return ctx
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (
    typeof ctx.createBuffer !== 'function' ||
    typeof ctx.createBufferSource !== 'function' ||
    typeof ctx.createBiquadFilter !== 'function'
  ) {
    return null
  }
  const existing = noiseBuffers.get(ctx)
  if (existing) return existing
  const rate = ctx.sampleRate || 44100
  const length = Math.max(1, Math.round(rate * 0.25))
  const buf = ctx.createBuffer(1, length, rate)
  const data = buf.getChannelData(0)
  // Deterministic LCG so synthesized noise is reproducible without Math.random.
  let seed = 0x12345678
  for (let i = 0; i < length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed / 2147483648 - 1
  }
  noiseBuffers.set(ctx, buf)
  return buf
}

function toEmotion3d(mood: PipMoodId | Pip3DEmotionId): Pip3DEmotionId {
  return TO_3D_EMOTION[mood] ?? 'happy'
}

function currentMoodEmotion(): Pip3DEmotionId {
  const mood = getPipMood()
  return mood.emotion3d?.emotion ?? mood.feelings?.top ?? toEmotion3d(mood.mood)
}

/** `spec` as PIP's body makes it, in the tone of `emotion`. */
function bodyTone(spec: BaseSoundSpec, emotion: Pip3DEmotionId): SoundSpec {
  const toned = applyTone(spec, emotion, GAIN_CAP.other)
  return {
    ...toned,
    notes: toned.notes.map(note => typeof note === 'number' ? note * BODY_PITCH : [note[0] * BODY_PITCH, note[1] * BODY_PITCH] as const),
    gain: toned.gain * BODY_LEVEL,
    ...(toned.noise ? { noise: { ...toned.noise, freq: toned.noise.freq * BODY_PITCH, gain: toned.noise.gain * BODY_LEVEL } } : {}),
  }
}

function applyTone(spec: BaseSoundSpec, emotion: Pip3DEmotionId, cap: number): SoundSpec {
  const tone = VOICE_TONES[emotion]
  const notes: NotePitch[] = spec.notes.map(note =>
    typeof note === 'number'
      ? note * tone.pitch
      : [note[0] * tone.pitch, note[1] * tone.pitch],
  )
  const noise: NoiseBurstSpec | undefined = spec.noise
    ? {
        freq: spec.noise.freq * tone.pitch,
        q: spec.noise.q,
        durSec: spec.noise.durSec / tone.speed,
        gain: Math.min(cap, spec.noise.gain * tone.gain),
        delaySec: spec.noise.delaySec ? spec.noise.delaySec / tone.speed : undefined,
      }
    : undefined
  return {
    wave: spec.wave ?? tone.wave,
    notes,
    stepSec: spec.stepSec / tone.speed,
    gain: Math.min(cap, spec.gain * tone.gain),
    ...(noise ? { noise } : {}),
  }
}

function cutActive(now: number): void {
  if (!active) return
  const prev = active
  active = null
  if (now >= prev.endAt) return
  const fadeEnd = now < prev.startAt ? now : Math.min(prev.endAt, now + FADE_OUT_SEC)
  prev.master.gain.cancelScheduledValues(now)
  if (fadeEnd <= now) {
    prev.master.gain.setValueAtTime(MIN_GAIN, now)
  } else {
    prev.master.gain.setValueAtTime(1, now)
    prev.master.gain.linearRampToValueAtTime(MIN_GAIN, fadeEnd)
  }
  for (const item of prev.sources) {
    if (fadeEnd < item.stopAt) {
      item.stopAt = fadeEnd
      try {
        item.node.stop(fadeEnd)
      } catch {
        // Engines that forbid updating stop() are already silenced by the master gain fade.
      }
    }
  }
  quietAt = Math.max(quietAt, fadeEnd)
}

function stopActiveSound(): void {
  if (!active) return
  cutActive(active.ctx.currentTime)
}

function scheduleSound(
  spec: SoundSpec,
  priority: number,
  cap: number,
  passive: boolean,
  moveId?: BuddyMoveId,
): boolean {
  if (!mayMakeSound()) return false
  const ctx = getRunningContext(passive)
  if (!ctx) return false
  const now = ctx.currentTime
  if (active && now >= active.endAt) active = null
  if (active) {
    const sameMove = moveId !== undefined && active.moveId === moveId
    // Only higher priority, a game beat, or the next cue of the same move cuts an active sound.
    if (priority !== PRIORITY.beat && !sameMove && priority <= active.priority) return false
    cutActive(now)
  }
  const startAt = Math.max(now, quietAt)
  const duck = isRoomMusicPlaying() ? MUSIC_DUCK : 1
  const peak = Math.min(cap, spec.gain) * duck
  if (peak <= MIN_GAIN) return false
  const noise = spec.noise
    ? { ...spec.noise, gain: Math.min(cap, spec.noise.gain) * duck }
    : undefined
  active = playNotes(ctx, { ...spec, gain: peak, ...(noise ? { noise } : {}) }, priority, startAt, moveId)
  return true
}

function playNotes(
  ctx: AudioContext,
  spec: SoundSpec,
  priority: number,
  start: number,
  moveId?: BuddyMoveId,
): ActiveVoice {
  const master = ctx.createGain()
  master.gain.setValueAtTime(1, start)
  if (typeof ctx.createBiquadFilter === 'function') {
    const soft = ctx.createBiquadFilter()
    soft.type = 'lowpass'
    soft.frequency.setValueAtTime(SOFT_ABOVE_HZ, start)
    soft.Q.setValueAtTime(0.5, start)
    master.connect(soft)
    soft.connect(ctx.destination)
  } else {
    master.connect(ctx.destination)
  }
  const attack = Math.min(0.014, spec.stepSec * 0.35)
  const sources: ScheduledSource[] = []
  let endAt = start

  spec.notes.forEach((note, i) => {
    const at = start + i * spec.stepSec
    const stopAt = at + spec.stepSec * 1.2
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = spec.wave
    if (typeof note === 'number') {
      osc.frequency.setValueAtTime(note, at)
    } else {
      osc.frequency.setValueAtTime(note[0], at)
      osc.frequency.exponentialRampToValueAtTime(note[1], at + spec.stepSec)
    }
    gain.gain.setValueAtTime(MIN_GAIN, at)
    gain.gain.linearRampToValueAtTime(spec.gain, at + attack)
    gain.gain.exponentialRampToValueAtTime(MIN_GAIN, at + spec.stepSec * 1.15)
    osc.connect(gain)
    gain.connect(master)
    osc.start(at)
    osc.stop(stopAt)
    sources.push({ node: osc, stopAt })
    if (stopAt > endAt) endAt = stopAt
  })

  if (spec.noise && spec.noise.gain > MIN_GAIN) {
    const buf = getNoiseBuffer(ctx)
    if (buf) {
      const at = start + (spec.noise.delaySec ?? 0)
      const dur = Math.min(spec.noise.durSec, 0.22)
      const stopAt = at + dur + 0.008
      const src = ctx.createBufferSource()
      src.buffer = buf
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.setValueAtTime(spec.noise.freq, at)
      filter.Q.setValueAtTime(spec.noise.q, at)
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(MIN_GAIN, at)
      gain.gain.linearRampToValueAtTime(spec.noise.gain, at + Math.min(0.006, dur * 0.25))
      gain.gain.exponentialRampToValueAtTime(MIN_GAIN, at + dur)
      src.connect(filter)
      filter.connect(gain)
      gain.connect(master)
      src.start(at)
      src.stop(stopAt)
      sources.push({ node: src, stopAt })
      if (stopAt > endAt) endAt = stopAt
    }
  }

  return { ctx, priority, moveId, master, sources, startAt: start, endAt }
}

/** Deterministic pitch for one visible letter so the same text keeps the same little voice. */
function talkNoteFor(char: string): number {
  const code = char.toLowerCase().codePointAt(0) ?? 0
  const hash = Math.imul(code + 17, 2654435761) >>> 0
  return TALK_NOTES[hash % TALK_NOTES.length]
}

function playTalkChar(char: string, mood: PipMoodId | Pip3DEmotionId): boolean {
  if (!char || !SPEAKABLE_CHAR.test(char)) return false
  const spec = applyTone({ notes: [talkNoteFor(char)], stepSec: 0.036, gain: 0.026 }, toEmotion3d(mood), GAIN_CAP.talk)
  return scheduleSound(spec, PRIORITY.talk, GAIN_CAP.talk, true)
}

export interface PipTalkTracker {
  /** Advances over newly revealed characters and plays a tiny beep about once per 3 visible letters. */
  advance(text: string, prevCount: number, nextCount: number, mood: PipMoodId | Pip3DEmotionId): boolean
  reset(): void
}

export function createPipTalkTracker(): PipTalkTracker {
  let letters = 0
  return {
    advance(text, prevCount, nextCount, mood) {
      if (nextCount <= prevCount) return false
      let picked: string | null = null
      for (const ch of text.slice(prevCount, nextCount)) {
        if (!SPEAKABLE_CHAR.test(ch)) continue
        letters += 1
        if (letters % TALK_CADENCE === 1) picked = ch
      }
      return picked ? playTalkChar(picked, mood) : false
    },
    reset() {
      letters = 0
    },
  }
}

function playBuddyEvent(event: BuddySoundEvent): void {
  const emotion = event.emotion ?? currentMoodEmotion()
  switch (event.kind) {
    case 'step': {
      const now = cachedCtx?.currentTime ?? 0
      if (now >= lastStepAt && now - lastStepAt < STEP_GAP_SEC) return
      const played = scheduleSound(applyTone(STEP_SOUNDS[event.foot], emotion, GAIN_CAP.step), PRIORITY.step, GAIN_CAP.step, true)
      if (played) lastStepAt = now
      return
    }
    case 'jump':
      scheduleSound(
        bodyTone(JUMP_SOUNDS[event.light ? 'light' : 'normal'], emotion),
        PRIORITY.move,
        GAIN_CAP.other,
        true,
      )
      return
    case 'land':
      scheduleSound(
        bodyTone(buildLandSound(event.fall, event.light), emotion),
        PRIORITY.action,
        GAIN_CAP.other,
        true,
      )
      return
    case 'move':
      if (!event.asked && DANCE_MOVES.has(event.move) && isRoomMusicPlaying()) return
      scheduleSound(
        bodyTone(MOVE_CUE_SOUNDS[event.cue], emotion),
        PRIORITY.move,
        GAIN_CAP.other,
        true,
        event.move,
      )
      return
    case 'gesture':
      scheduleSound(
        bodyTone(GESTURE_SOUNDS[event.gesture], emotion),
        PRIORITY.move,
        GAIN_CAP.other,
        true,
      )
      return
    case 'fall':
      scheduleSound(bodyTone(FALL_SOUND, emotion), PRIORITY.action, GAIN_CAP.other, false)
      return
    case 'knock':
      scheduleSound(bodyTone(KNOCK_SOUND, emotion), PRIORITY.action, GAIN_CAP.other, false)
      return
    case 'poke':
      scheduleSound(bodyTone(POKE_SOUNDS[event.poke], emotion), PRIORITY.action, GAIN_CAP.other, false)
      return
    case 'yawn':
      scheduleSound(bodyTone(YAWN_SOUND, emotion), PRIORITY.yawn, GAIN_CAP.other, true)
      return
    case 'wake':
      scheduleSound(
        bodyTone(WAKE_SOUNDS[event.startled ? 'startled' : 'ordinary'], emotion),
        PRIORITY.action,
        GAIN_CAP.other,
        false,
      )
      return
  }
}

/**
 * Plays PIP's synthesized emotion chirp when unmuted, visible, and awake.
 * Strictly obeys `pip mute`, `pip hide`, `pip sleep`, and the room's speaker button.
 */
export function playPipEmotionSound(emotion: Pip3DEmotionId, nowMs = Date.now()): boolean {
  if (nowMs - lastPlayedAt < EMOTION_GAP_MS) return false
  if (!scheduleSound(PIP_EMOTION_SOUNDS[emotion], PRIORITY.emotion, GAIN_CAP.other, false)) return false
  lastPlayedAt = nowMs
  return true
}

/** PIP counting: a short note on each beat, the last one higher and longer. */
export function playPipBeat(beat: 0 | 1 | 2): void {
  scheduleSound(
    { wave: 'triangle', notes: [beat === 2 ? 783.99 : 523.25], stepSec: beat === 2 ? 0.26 : 0.12, gain: 0.08 },
    PRIORITY.beat,
    GAIN_CAP.other,
    false,
  )
}

installGestureListeners()
const hush = () => { if (!mayMakeSound()) stopActiveSound() }
const unwatch = [watchBuddySounds(playBuddyEvent), watchPipPresence(hush), watchRoomSound(hush)]
// Edited while the page is open, the old sounds would go on beside the new ones.
import.meta.hot?.dispose(() => { for (const stop of unwatch) stop() })
