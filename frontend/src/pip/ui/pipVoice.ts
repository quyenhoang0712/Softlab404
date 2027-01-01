import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import { TO_3D_EMOTION } from '../body/buddyFeelings'
import { watchBuddySounds, type BuddyPokeKind, type BuddySoundEvent } from '../body/buddySounds'
import { audioContext, isRoomMusicPlaying } from '../host/room'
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

interface SoundSpec {
  wave: OscillatorType
  notes: readonly NotePitch[]
  stepSec: number
  gain: number
}

interface BaseSoundSpec {
  notes: readonly NotePitch[]
  stepSec: number
  gain: number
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
  action: 5,
  beat: 6,
} as const

const GAIN_CAP = {
  step: 0.02,
  talk: 0.03,
  other: 0.085,
} as const

const MUSIC_DUCK = 0.35
const FADE_OUT_SEC = 0.015
const MIN_GAIN = 0.0001
const EMOTION_GAP_MS = 500

const SPEAKABLE_CHAR = /[\p{L}\p{N}]/u
const TALK_CADENCE = 3
const TALK_NOTES = [466.16, 523.25, 554.37, 587.33, 659.25, 698.46, 739.99] as const

const STEP_SOUNDS: Record<'left' | 'right', BaseSoundSpec> = {
  left: { notes: [[260, 145]], stepSec: 0.026, gain: 0.017 },
  right: { notes: [[295, 165]], stepSec: 0.026, gain: 0.017 },
}

const FALL_SOUND: BaseSoundSpec = {
  notes: [[620, 420], [410, 240], [180, 95]],
  stepSec: 0.085,
  gain: 0.072,
}

const KNOCK_SOUND: BaseSoundSpec = {
  notes: [330, 520, 245],
  stepSec: 0.055,
  gain: 0.078,
}

const POKE_SOUNDS: Record<BuddyPokeKind, BaseSoundSpec> = {
  click: { notes: [523.25, 698.46], stepSec: 0.065, gain: 0.07 },
  tickle: { notes: [659.25, 783.99, 698.46, 932.33], stepSec: 0.048, gain: 0.072 },
  annoyed: { notes: [260, 205, 175], stepSec: 0.075, gain: 0.08 },
}

const YAWN_SOUND: BaseSoundSpec = {
  notes: [[360, 420], [410, 230]],
  stepSec: 0.19,
  gain: 0.058,
}

const WAKE_SOUNDS: Record<'ordinary' | 'startled', BaseSoundSpec> = {
  ordinary: { notes: [392.0, 493.88, 659.25], stepSec: 0.105, gain: 0.065 },
  startled: { notes: [[440, 880], 987.77], stepSec: 0.055, gain: 0.08 },
}

interface ScheduledOsc {
  osc: OscillatorNode
  stopAt: number
}

interface ActiveVoice {
  ctx: AudioContext
  priority: number
  master: GainNode
  oscs: ScheduledOsc[]
  startAt: number
  endAt: number
}

let lastPlayedAt = -Infinity
let active: ActiveVoice | null = null
let quietAt = 0
let cachedCtx: AudioContext | null = null
let gestureSeen = false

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

function getRunningContext(passive: boolean): AudioContext | null {
  if (cachedCtx) {
    if (cachedCtx.state === 'running') return cachedCtx
    // Passive sounds (steps, talking) must not call audioContext() -> primeChime() -> resume().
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

function toEmotion3d(mood: PipMoodId | Pip3DEmotionId): Pip3DEmotionId {
  return TO_3D_EMOTION[mood] ?? 'happy'
}

function currentMoodEmotion(): Pip3DEmotionId {
  const mood = getPipMood()
  return mood.emotion3d?.emotion ?? mood.feelings?.top ?? toEmotion3d(mood.mood)
}

function applyTone(spec: BaseSoundSpec, emotion: Pip3DEmotionId, cap: number): SoundSpec {
  const tone = VOICE_TONES[emotion]
  const notes: NotePitch[] = spec.notes.map(note =>
    typeof note === 'number'
      ? note * tone.pitch
      : [note[0] * tone.pitch, note[1] * tone.pitch],
  )
  return {
    wave: tone.wave,
    notes,
    stepSec: spec.stepSec / tone.speed,
    gain: Math.min(cap, spec.gain * tone.gain),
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
  for (const item of prev.oscs) {
    if (fadeEnd < item.stopAt) {
      item.stopAt = fadeEnd
      try {
        item.osc.stop(fadeEnd)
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

function scheduleSound(spec: SoundSpec, priority: number, cap: number, passive: boolean): boolean {
  if (!pipMayTalk(getPipPresence())) return false
  const ctx = getRunningContext(passive)
  if (!ctx) return false
  const now = ctx.currentTime
  if (active && now >= active.endAt) active = null
  if (active) {
    // Only higher priority (or a game beat, which must stay on time) cuts an active sound.
    if (priority !== PRIORITY.beat && priority <= active.priority) return false
    cutActive(now)
  }
  const startAt = Math.max(now, quietAt)
  const duck = isRoomMusicPlaying() ? MUSIC_DUCK : 1
  const peak = Math.min(cap, spec.gain) * duck
  if (peak <= MIN_GAIN) return false
  active = playNotes(ctx, { ...spec, gain: peak }, priority, startAt)
  return true
}

function playNotes(ctx: AudioContext, spec: SoundSpec, priority: number, start: number): ActiveVoice {
  const master = ctx.createGain()
  master.gain.setValueAtTime(1, start)
  master.connect(ctx.destination)
  const attack = Math.min(0.014, spec.stepSec * 0.35)
  const oscs: ScheduledOsc[] = []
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
    oscs.push({ osc, stopAt })
    if (stopAt > endAt) endAt = stopAt
  })

  return { ctx, priority, master, oscs, startAt: start, endAt }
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
    case 'step':
      scheduleSound(applyTone(STEP_SOUNDS[event.foot], emotion, GAIN_CAP.step), PRIORITY.step, GAIN_CAP.step, true)
      return
    case 'fall':
      scheduleSound(applyTone(FALL_SOUND, emotion, GAIN_CAP.other), PRIORITY.action, GAIN_CAP.other, false)
      return
    case 'knock':
      scheduleSound(applyTone(KNOCK_SOUND, emotion, GAIN_CAP.other), PRIORITY.action, GAIN_CAP.other, false)
      return
    case 'poke':
      scheduleSound(applyTone(POKE_SOUNDS[event.poke], emotion, GAIN_CAP.other), PRIORITY.action, GAIN_CAP.other, false)
      return
    case 'yawn':
      scheduleSound(applyTone(YAWN_SOUND, emotion, GAIN_CAP.other), PRIORITY.yawn, GAIN_CAP.other, false)
      return
    case 'wake':
      scheduleSound(
        applyTone(WAKE_SOUNDS[event.startled ? 'startled' : 'ordinary'], emotion, GAIN_CAP.other),
        PRIORITY.action,
        GAIN_CAP.other,
        false,
      )
      return
  }
}

/**
 * Plays PIP's synthesized emotion chirp when unmuted, visible, and awake.
 * Strictly obeys `pip mute`, `pip hide`, and `pip sleep`.
 */
export function playPipEmotionSound(emotion: Pip3DEmotionId, nowMs = Date.now()): boolean {
  if (!pipMayTalk(getPipPresence())) return false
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
watchBuddySounds(playBuddyEvent)
watchPipPresence(() => {
  if (!pipMayTalk(getPipPresence())) stopActiveSound()
})
