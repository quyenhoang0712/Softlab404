import type { Pip3DEmotionId, PipMoodId } from '../pip/autonomy/emotionEngine'
import { FEELING_EMOTIONS, type Feelings } from '../pip/feelings/feelingsModel'

export interface BuddyEmotionProfile {
  speedScale: number
  stepScale: number
  pitch: number
  roll: number
  bob: number
  bobFreq: number
  bobAmp: number
  arms: number
  calm: number
  antennaBase: number
  antennaFreq: number
  antennaAmp: number
  eyeL: [number, number]
  eyeR: [number, number]
  eyeY: number
  /** 0 open .. 1 shut upper eyelid coverage. */
  lid: number
  /** Lid tilt in rad, mirrored left/right: positive lowers the inner ends. */
  brow: number
  /** 0..1 smiling-eye cheek cut from below. */
  cheek: number
  mouth: [number, number]
  mouthY: number
  /** -1 frown .. +1 smile corner height. */
  smile: number
  /** 0..1 one-sided smile lift (shy smirk). */
  smirk: number
  /** 0..1 blush strength (1 for shy). */
  blush: number
  /** 0..1 upbeat bounce share (1 for happy and excited). */
  upbeat: number
}

export const EMOTION_PROFILES: Record<PipMoodId | Pip3DEmotionId, BuddyEmotionProfile> = {
  happy: {
    speedScale: 1.25,
    stepScale: 1.22,
    pitch: -0.05,
    roll: 0,
    bob: 0.4,
    bobFreq: 5.2,
    bobAmp: 1.4,
    arms: -0.18,
    calm: 0,
    antennaBase: -0.06,
    antennaFreq: 7.0,
    antennaAmp: 0.2,
    eyeL: [1.1, 0.9],
    eyeR: [1.1, 0.9],
    eyeY: 29.5,
    lid: 0,
    brow: 0,
    cheek: 0.68,
    mouth: [1.28, 0.92],
    mouthY: 16.5,
    smile: 0.9,
    smirk: 0,
    blush: 0,
    upbeat: 1,
  },
  bored: {
    speedScale: 0.78,
    stepScale: 0.8,
    pitch: 0.08,
    roll: -0.09,
    bob: -0.5,
    bobFreq: 1.1,
    bobAmp: 0.25,
    arms: 0.22,
    calm: 0.25,
    antennaBase: 0.18,
    antennaFreq: 1.1,
    antennaAmp: 0.05,
    eyeL: [1.05, 0.8],
    eyeR: [1.05, 0.8],
    eyeY: 28.4,
    lid: 0.44,
    brow: 0,
    cheek: 0,
    mouth: [1.32, 0.65],
    mouthY: 16.8,
    smile: -0.25,
    smirk: 0,
    blush: 0,
    upbeat: 0,
  },
  tired: {
    speedScale: 0.62,
    stepScale: 0.65,
    pitch: 0.15,
    roll: 0.03,
    bob: -1.1,
    bobFreq: 1.2,
    bobAmp: 0.3,
    arms: 0.3,
    calm: 0.55,
    antennaBase: 0.32,
    antennaFreq: 1.0,
    antennaAmp: 0.03,
    eyeL: [1.0, 0.72],
    eyeR: [1.0, 0.72],
    eyeY: 27.8,
    lid: 0.64,
    brow: 0,
    cheek: 0,
    mouth: [0.75, 1.32],
    mouthY: 16.4,
    smile: 0,
    smirk: 0,
    blush: 0,
    upbeat: 0,
  },
  curious: {
    speedScale: 1.0,
    stepScale: 1.0,
    pitch: -0.04,
    roll: 0.1,
    bob: 0.2,
    bobFreq: 2.6,
    bobAmp: 0.35,
    arms: -0.06,
    calm: 0,
    antennaBase: -0.04,
    antennaFreq: 4.2,
    antennaAmp: 0.16,
    eyeL: [1.06, 1.04],
    eyeR: [0.96, 0.88],
    eyeY: 29.4,
    lid: 0,
    brow: 0,
    cheek: 0,
    mouth: [0.85, 0.92],
    mouthY: 16.8,
    smile: 0.1,
    smirk: 0,
    blush: 0,
    upbeat: 0,
  },
  sad: {
    speedScale: 0.74,
    stepScale: 0.76,
    pitch: 0.15,
    roll: -0.07,
    bob: -0.9,
    bobFreq: 1.0,
    bobAmp: 0.2,
    arms: 0.28,
    calm: 0.35,
    antennaBase: 0.34,
    antennaFreq: 0.9,
    antennaAmp: 0.03,
    eyeL: [0.94, 0.76],
    eyeR: [0.94, 0.76],
    eyeY: 28.2,
    lid: 0.3,
    brow: -0.26,
    cheek: 0,
    mouth: [0.76, 0.75],
    mouthY: 17.2,
    smile: -0.8,
    smirk: 0,
    blush: 0,
    upbeat: 0,
  },
  sulky: {
    speedScale: 0.92,
    stepScale: 1.04,
    pitch: 0.1,
    roll: -0.13,
    bob: -0.35,
    bobFreq: 2.0,
    bobAmp: 0.2,
    arms: 0.18,
    calm: 0.1,
    antennaBase: -0.24,
    antennaFreq: 2.4,
    antennaAmp: 0.06,
    eyeL: [1.12, 0.84],
    eyeR: [1.12, 0.84],
    eyeY: 29.0,
    lid: 0.45,
    brow: 0.28,
    cheek: 0,
    mouth: [1.16, 0.72],
    mouthY: 17.3,
    smile: -0.9,
    smirk: 0,
    blush: 0,
    upbeat: 0,
  },
  excited: {
    speedScale: 1.44,
    stepScale: 1.4,
    pitch: -0.1,
    roll: 0.03,
    bob: 0.9,
    bobFreq: 8.5,
    bobAmp: 2.0,
    arms: -0.36,
    calm: 0,
    antennaBase: -0.14,
    antennaFreq: 11.5,
    antennaAmp: 0.32,
    eyeL: [1.18, 1.06],
    eyeR: [1.18, 1.06],
    eyeY: 30.8,
    lid: 0,
    brow: 0,
    cheek: 0,
    mouth: [1.34, 1.5],
    mouthY: 16.4,
    smile: 1.0,
    smirk: 0,
    blush: 0,
    upbeat: 1,
  },
  shy: {
    speedScale: 0.84,
    stepScale: 0.88,
    pitch: 0.07,
    roll: 0.09,
    bob: -0.5,
    bobFreq: 3.0,
    bobAmp: 0.3,
    arms: -0.44,
    calm: 0.1,
    antennaBase: 0.12,
    antennaFreq: 3.4,
    antennaAmp: 0.1,
    eyeL: [0.9, 0.86],
    eyeR: [0.9, 0.86],
    eyeY: 29.0,
    lid: 0.14,
    brow: -0.12,
    cheek: 0,
    mouth: [0.74, 0.8],
    mouthY: 16.5,
    smile: 0.25,
    smirk: 0.55,
    blush: 1,
    upbeat: 0,
  },
  sleepy: {
    speedScale: 0.58,
    stepScale: 0.62,
    pitch: 0.18,
    roll: 0.03,
    bob: -1.2,
    bobFreq: 1.0,
    bobAmp: 0.28,
    arms: 0.34,
    calm: 0.65,
    antennaBase: 0.42,
    antennaFreq: 0.8,
    antennaAmp: 0.025,
    eyeL: [1.02, 0.78],
    eyeR: [1.02, 0.78],
    eyeY: 28.0,
    lid: 0.7,
    brow: 0,
    cheek: 0,
    mouth: [0.74, 1.28],
    mouthY: 16.4,
    smile: 0,
    smirk: 0,
    blush: 0,
    upbeat: 0,
  },
}

export const TO_BASE_MOOD: Record<PipMoodId | Pip3DEmotionId, PipMoodId> = {
  happy: 'happy',
  bored: 'bored',
  tired: 'tired',
  curious: 'curious',
  sad: 'bored',
  sulky: 'bored',
  excited: 'happy',
  shy: 'curious',
  sleepy: 'tired',
}

export const TO_3D_EMOTION: Record<PipMoodId | Pip3DEmotionId, Pip3DEmotionId> = {
  happy: 'happy',
  bored: 'sad',
  tired: 'sleepy',
  curious: 'excited',
  sad: 'sad',
  sulky: 'sulky',
  excited: 'excited',
  shy: 'shy',
  sleepy: 'sleepy',
}

/** Sharpening keeps a dominant feeling readable instead of averaging toward neutral. */
export const SHARPEN_POWER = 1.6
/** Trace probabilities below this are dropped so small noise does not muddy posture. */
export const MIN_FEELING_PROB = 0.08
/** Exponential smoothing time constants (seconds): faces react quicker than body posture. */
export const FACE_TAU = 0.6
export const POSTURE_TAU = 1.2
const SETTLE_EPS = 1e-4
const TWO_PI = Math.PI * 2

export const UPBEAT_HIGH = 0.55
export const UPBEAT_LOW = 0.4
export const BLUSH_HIGH = 0.35
export const BLUSH_LOW = 0.2

const SIX_PROFILES: readonly BuddyEmotionProfile[] = FEELING_EMOTIONS.map(em => EMOTION_PROFILES[em])
const weightScratch = new Float64Array(FEELING_EMOTIONS.length)

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(k: number): number {
  const c = k < 0 ? 0 : k > 1 ? 1 : k
  return c * c * (3 - 2 * c)
}

export function cloneProfile(src: BuddyEmotionProfile): BuddyEmotionProfile {
  return {
    speedScale: src.speedScale,
    stepScale: src.stepScale,
    pitch: src.pitch,
    roll: src.roll,
    bob: src.bob,
    bobFreq: src.bobFreq,
    bobAmp: src.bobAmp,
    arms: src.arms,
    calm: src.calm,
    antennaBase: src.antennaBase,
    antennaFreq: src.antennaFreq,
    antennaAmp: src.antennaAmp,
    eyeL: [src.eyeL[0], src.eyeL[1]],
    eyeR: [src.eyeR[0], src.eyeR[1]],
    eyeY: src.eyeY,
    lid: src.lid,
    brow: src.brow,
    cheek: src.cheek,
    mouth: [src.mouth[0], src.mouth[1]],
    mouthY: src.mouthY,
    smile: src.smile,
    smirk: src.smirk,
    blush: src.blush,
    upbeat: src.upbeat,
  }
}

export function copyProfile(dst: BuddyEmotionProfile, src: BuddyEmotionProfile): BuddyEmotionProfile {
  dst.speedScale = src.speedScale
  dst.stepScale = src.stepScale
  dst.pitch = src.pitch
  dst.roll = src.roll
  dst.bob = src.bob
  dst.bobFreq = src.bobFreq
  dst.bobAmp = src.bobAmp
  dst.arms = src.arms
  dst.calm = src.calm
  dst.antennaBase = src.antennaBase
  dst.antennaFreq = src.antennaFreq
  dst.antennaAmp = src.antennaAmp
  dst.eyeL[0] = src.eyeL[0]
  dst.eyeL[1] = src.eyeL[1]
  dst.eyeR[0] = src.eyeR[0]
  dst.eyeR[1] = src.eyeR[1]
  dst.eyeY = src.eyeY
  dst.lid = src.lid
  dst.brow = src.brow
  dst.cheek = src.cheek
  dst.mouth[0] = src.mouth[0]
  dst.mouth[1] = src.mouth[1]
  dst.mouthY = src.mouthY
  dst.smile = src.smile
  dst.smirk = src.smirk
  dst.blush = src.blush
  dst.upbeat = src.upbeat
  return dst
}

/**
 * Blends the six emotion profiles into one continuous profile.
 * A single label (4-mood or 6-emotion) is treated as a pure blend with neutral arousal and valence.
 * Pass `out` to reuse an existing profile without allocating.
 */
export function blendFeelings(
  input: Feelings | PipMoodId | Pip3DEmotionId,
  out?: BuddyEmotionProfile,
): BuddyEmotionProfile {
  if (typeof input === 'string') {
    const profile = EMOTION_PROFILES[input] ?? EMOTION_PROFILES.curious
    return out ? copyProfile(out, profile) : cloneProfile(profile)
  }

  const dst = out ?? cloneProfile(EMOTION_PROFILES.curious)
  let sum = 0
  for (let i = 0; i < FEELING_EMOTIONS.length; i++) {
    const raw = input.p[FEELING_EMOTIONS[i]]
    if (Number.isFinite(raw) && raw >= MIN_FEELING_PROB) {
      const w = Math.pow(raw, SHARPEN_POWER)
      weightScratch[i] = w
      sum += w
    } else {
      weightScratch[i] = 0
    }
  }

  if (sum <= 0) {
    const fallbackIdx = Math.max(0, FEELING_EMOTIONS.indexOf(input.top))
    weightScratch[fallbackIdx] = 1
    sum = 1
  }

  const invSum = 1 / sum
  let speedScale = 0
  let stepScale = 0
  let pitch = 0
  let roll = 0
  let bob = 0
  let bobFreq = 0
  let bobAmp = 0
  let arms = 0
  let calm = 0
  let antennaBase = 0
  let antennaFreq = 0
  let antennaAmp = 0
  let eyeLX = 0
  let eyeLY = 0
  let eyeRX = 0
  let eyeRY = 0
  let eyeY = 0
  let lid = 0
  let brow = 0
  let cheek = 0
  let mouthX = 0
  let mouthYScale = 0
  let mouthY = 0
  let smile = 0
  let smirk = 0
  let blush = 0
  let upbeat = 0

  for (let i = 0; i < SIX_PROFILES.length; i++) {
    const w = weightScratch[i] * invSum
    if (w === 0) continue
    const p = SIX_PROFILES[i]
    speedScale += p.speedScale * w
    stepScale += p.stepScale * w
    pitch += p.pitch * w
    roll += p.roll * w
    bob += p.bob * w
    bobFreq += p.bobFreq * w
    bobAmp += p.bobAmp * w
    arms += p.arms * w
    calm += p.calm * w
    antennaBase += p.antennaBase * w
    antennaFreq += p.antennaFreq * w
    antennaAmp += p.antennaAmp * w
    eyeLX += p.eyeL[0] * w
    eyeLY += p.eyeL[1] * w
    eyeRX += p.eyeR[0] * w
    eyeRY += p.eyeR[1] * w
    eyeY += p.eyeY * w
    lid += p.lid * w
    brow += p.brow * w
    cheek += p.cheek * w
    mouthX += p.mouth[0] * w
    mouthYScale += p.mouth[1] * w
    mouthY += p.mouthY * w
    smile += p.smile * w
    smirk += p.smirk * w
    blush += p.blush * w
    upbeat += p.upbeat * w
  }

  // Arousal scales motion tempo between 0.8 and 1.2 (1.0 at neutral arousal 0.5).
  const tempo = 0.8 + 0.4 * clamp(input.arousal, 0, 1)
  speedScale *= tempo
  stepScale *= tempo
  bobFreq *= tempo
  bobAmp *= tempo
  antennaFreq *= tempo

  // Valence nudges only mouth and antenna base slightly so pure profiles stay recognisable.
  const v = clamp(input.valence, -1, 1)
  mouthX = clamp(mouthX + v * 0.08, 0.4, 2.0)
  mouthYScale = clamp(mouthYScale + v * 0.08, 0.35, 2.0)
  mouthY += v * 0.35
  smile = clamp(smile + v * 0.2, -1, 1)
  antennaBase -= v * 0.06

  dst.speedScale = speedScale
  dst.stepScale = stepScale
  dst.pitch = pitch
  dst.roll = roll
  dst.bob = bob
  dst.bobFreq = bobFreq
  dst.bobAmp = bobAmp
  dst.arms = arms
  dst.calm = calm
  dst.antennaBase = antennaBase
  dst.antennaFreq = antennaFreq
  dst.antennaAmp = antennaAmp
  dst.eyeL[0] = eyeLX
  dst.eyeL[1] = eyeLY
  dst.eyeR[0] = eyeRX
  dst.eyeR[1] = eyeRY
  dst.eyeY = eyeY
  dst.lid = lid
  dst.brow = brow
  dst.cheek = cheek
  dst.mouth[0] = mouthX
  dst.mouth[1] = mouthYScale
  dst.mouthY = mouthY
  dst.smile = smile
  dst.smirk = smirk
  dst.blush = blush
  dst.upbeat = upbeat
  return dst
}

/**
 * Moves every number in `current` towards `target` in place, independent of frame rate.
 * Returns true while any field is still settling so callers only invalidate frames while needed.
 */
export function easeProfile(
  current: BuddyEmotionProfile,
  target: BuddyEmotionProfile,
  dt: number,
): boolean {
  if (!Number.isFinite(dt) || dt <= 0) return false
  const faceAlpha = 1 - Math.exp(-dt / FACE_TAU)
  const postureAlpha = 1 - Math.exp(-dt / POSTURE_TAU)
  let moving = false

  let d: number

  // Posture fields (tau = 1.2 s)
  d = target.speedScale - current.speedScale
  if (Math.abs(d) > SETTLE_EPS) { current.speedScale += d * postureAlpha; moving = true } else { current.speedScale = target.speedScale }

  d = target.stepScale - current.stepScale
  if (Math.abs(d) > SETTLE_EPS) { current.stepScale += d * postureAlpha; moving = true } else { current.stepScale = target.stepScale }

  d = target.pitch - current.pitch
  if (Math.abs(d) > SETTLE_EPS) { current.pitch += d * postureAlpha; moving = true } else { current.pitch = target.pitch }

  d = target.roll - current.roll
  if (Math.abs(d) > SETTLE_EPS) { current.roll += d * postureAlpha; moving = true } else { current.roll = target.roll }

  d = target.bob - current.bob
  if (Math.abs(d) > SETTLE_EPS) { current.bob += d * postureAlpha; moving = true } else { current.bob = target.bob }

  d = target.bobFreq - current.bobFreq
  if (Math.abs(d) > SETTLE_EPS) { current.bobFreq += d * postureAlpha; moving = true } else { current.bobFreq = target.bobFreq }

  d = target.bobAmp - current.bobAmp
  if (Math.abs(d) > SETTLE_EPS) { current.bobAmp += d * postureAlpha; moving = true } else { current.bobAmp = target.bobAmp }

  d = target.arms - current.arms
  if (Math.abs(d) > SETTLE_EPS) { current.arms += d * postureAlpha; moving = true } else { current.arms = target.arms }

  d = target.calm - current.calm
  if (Math.abs(d) > SETTLE_EPS) { current.calm += d * postureAlpha; moving = true } else { current.calm = target.calm }

  d = target.antennaBase - current.antennaBase
  if (Math.abs(d) > SETTLE_EPS) { current.antennaBase += d * postureAlpha; moving = true } else { current.antennaBase = target.antennaBase }

  d = target.antennaFreq - current.antennaFreq
  if (Math.abs(d) > SETTLE_EPS) { current.antennaFreq += d * postureAlpha; moving = true } else { current.antennaFreq = target.antennaFreq }

  d = target.antennaAmp - current.antennaAmp
  if (Math.abs(d) > SETTLE_EPS) { current.antennaAmp += d * postureAlpha; moving = true } else { current.antennaAmp = target.antennaAmp }

  d = target.upbeat - current.upbeat
  if (Math.abs(d) > SETTLE_EPS) { current.upbeat += d * postureAlpha; moving = true } else { current.upbeat = target.upbeat }

  // Face fields (tau = 0.6 s)
  d = target.eyeL[0] - current.eyeL[0]
  if (Math.abs(d) > SETTLE_EPS) { current.eyeL[0] += d * faceAlpha; moving = true } else { current.eyeL[0] = target.eyeL[0] }

  d = target.eyeL[1] - current.eyeL[1]
  if (Math.abs(d) > SETTLE_EPS) { current.eyeL[1] += d * faceAlpha; moving = true } else { current.eyeL[1] = target.eyeL[1] }

  d = target.eyeR[0] - current.eyeR[0]
  if (Math.abs(d) > SETTLE_EPS) { current.eyeR[0] += d * faceAlpha; moving = true } else { current.eyeR[0] = target.eyeR[0] }

  d = target.eyeR[1] - current.eyeR[1]
  if (Math.abs(d) > SETTLE_EPS) { current.eyeR[1] += d * faceAlpha; moving = true } else { current.eyeR[1] = target.eyeR[1] }

  d = target.eyeY - current.eyeY
  if (Math.abs(d) > SETTLE_EPS) { current.eyeY += d * faceAlpha; moving = true } else { current.eyeY = target.eyeY }

  d = target.lid - current.lid
  if (Math.abs(d) > SETTLE_EPS) { current.lid += d * faceAlpha; moving = true } else { current.lid = target.lid }

  d = target.brow - current.brow
  if (Math.abs(d) > SETTLE_EPS) { current.brow += d * faceAlpha; moving = true } else { current.brow = target.brow }

  d = target.cheek - current.cheek
  if (Math.abs(d) > SETTLE_EPS) { current.cheek += d * faceAlpha; moving = true } else { current.cheek = target.cheek }

  d = target.mouth[0] - current.mouth[0]
  if (Math.abs(d) > SETTLE_EPS) { current.mouth[0] += d * faceAlpha; moving = true } else { current.mouth[0] = target.mouth[0] }

  d = target.mouth[1] - current.mouth[1]
  if (Math.abs(d) > SETTLE_EPS) { current.mouth[1] += d * faceAlpha; moving = true } else { current.mouth[1] = target.mouth[1] }

  d = target.mouthY - current.mouthY
  if (Math.abs(d) > SETTLE_EPS) { current.mouthY += d * faceAlpha; moving = true } else { current.mouthY = target.mouthY }

  d = target.smile - current.smile
  if (Math.abs(d) > SETTLE_EPS) { current.smile += d * faceAlpha; moving = true } else { current.smile = target.smile }

  d = target.smirk - current.smirk
  if (Math.abs(d) > SETTLE_EPS) { current.smirk += d * faceAlpha; moving = true } else { current.smirk = target.smirk }

  d = target.blush - current.blush
  if (Math.abs(d) > SETTLE_EPS) { current.blush += d * faceAlpha; moving = true } else { current.blush = target.blush }

  return moving
}

export interface BuddyMotionPhases {
  bob: number
  antenna: number
  breathe: number
}

export function createMotionPhases(): BuddyMotionPhases {
  return { bob: 0, antenna: 0, breathe: 0 }
}

/** Integrates oscillation phases in place so changing tempo never jumps, even after hours. */
export function stepMotionPhases(
  phases: BuddyMotionPhases,
  bobFreq: number,
  antennaFreq: number,
  calm: number,
  dt: number,
): void {
  if (!Number.isFinite(dt) || dt <= 0) return
  phases.bob = (phases.bob + dt * bobFreq) % TWO_PI
  phases.antenna = (phases.antenna + dt * antennaFreq) % TWO_PI
  phases.breathe = (phases.breathe + dt * (2.2 - 1.1 * calm)) % TWO_PI
}

/** Prevents discrete visual switches from chattering when a blended weight hovers near a threshold. */
export function hysteresisSwitch(prev: boolean, value: number, high: number, low: number): boolean {
  return prev ? value > low : value >= high
}

export const BUDDY_GESTURE_KINDS = ['sulky', 'shy', 'sad', 'excited', 'sleepy'] as const
export type BuddyGestureKind = (typeof BUDDY_GESTURE_KINDS)[number]

export const GESTURE_COOLDOWN_SEC = 25
export const GESTURE_MIN_PROB = 0.3

export const GESTURE_DURATIONS: Record<BuddyGestureKind, number> = {
  sulky: 3.6,
  shy: 2.8,
  sad: 3.2,
  excited: 1.15,
  sleepy: 2.6,
}

export interface BuddyGesturePose {
  pitch: number
  roll: number
  bob: number
  arms: number
  antenna: number
  eyes: number
  wide: number
  calm: number
  headYaw: number
  /** Yaw offset from the user's view when turning its back (0 unless sulky out of dock). */
  turnAway: number
  /** Extra blush strength during a shy glance. */
  blushBoost: number
}

export function createGesturePose(): BuddyGesturePose {
  return {
    pitch: 0,
    roll: 0,
    bob: 0,
    arms: 0,
    antenna: 0,
    eyes: 1,
    wide: 1,
    calm: 0,
    headYaw: 0,
    turnAway: 0,
    blushBoost: 0,
  }
}

export function resetGesturePose(out: BuddyGesturePose): void {
  out.pitch = 0
  out.roll = 0
  out.bob = 0
  out.arms = 0
  out.antenna = 0
  out.eyes = 1
  out.wide = 1
  out.calm = 0
  out.headYaw = 0
  out.turnAway = 0
  out.blushBoost = 0
}

/** How fast a broken-off gesture lets go of the body (seconds). */
const GESTURE_FADE_TAU = 0.12

/** Lets a broken-off gesture go in a few frames instead of snapping upright. Returns true while it still shows. */
export function fadeGesturePose(pose: BuddyGesturePose, dt: number): boolean {
  const left =
    Math.abs(pose.pitch) + Math.abs(pose.roll) + Math.abs(pose.bob) + Math.abs(pose.arms) + Math.abs(pose.antenna) +
    Math.abs(pose.eyes - 1) + Math.abs(pose.wide - 1) + Math.abs(pose.calm) + Math.abs(pose.blushBoost)
  if (left < 0.002) {
    resetGesturePose(pose)
    return false
  }
  const keep = Math.exp(-Math.max(0, dt) / GESTURE_FADE_TAU)
  pose.pitch *= keep
  pose.roll *= keep
  pose.bob *= keep
  pose.arms *= keep
  pose.antenna *= keep
  pose.eyes = 1 + (pose.eyes - 1) * keep
  pose.wide = 1 + (pose.wide - 1) * keep
  pose.calm *= keep
  pose.blushBoost *= keep
  // The head and the heading have their own easing.
  pose.headYaw = 0
  pose.turnAway = 0
  return true
}

const gestureWeightScratch = new Float64Array(BUDDY_GESTURE_KINDS.length)

/**
 * Picks a small body gesture from the current feeling mix, respecting each gesture's 25 s cooldown.
 */
export function pickFeelingGesture(
  probs: Readonly<Record<Pip3DEmotionId, number>>,
  nowSec: number,
  lastAt: Readonly<Record<BuddyGestureKind, number>>,
  rand: () => number,
): BuddyGestureKind | null {
  let sum = 0
  for (let i = 0; i < BUDDY_GESTURE_KINDS.length; i++) {
    const kind = BUDDY_GESTURE_KINDS[i]
    const p = probs[kind]
    if (Number.isFinite(p) && p >= GESTURE_MIN_PROB && nowSec - lastAt[kind] >= GESTURE_COOLDOWN_SEC) {
      const w = Math.pow(p, SHARPEN_POWER)
      gestureWeightScratch[i] = w
      sum += w
    } else {
      gestureWeightScratch[i] = 0
    }
  }
  if (sum <= 0) return null
  let pick = rand() * sum
  for (let i = 0; i < BUDDY_GESTURE_KINDS.length; i++) {
    const w = gestureWeightScratch[i]
    if (w <= 0) continue
    pick -= w
    if (pick <= 0) return BUDDY_GESTURE_KINDS[i]
  }
  for (let i = BUDDY_GESTURE_KINDS.length - 1; i >= 0; i--) {
    if (gestureWeightScratch[i] > 0) return BUDDY_GESTURE_KINDS[i]
  }
  return null
}

/**
 * Computes in-place pose offsets for a running feeling gesture.
 * `carry` (1 out of dock, 0 inside dock) keeps torso tilts and turning clear of the dock lip.
 */
export function evaluateGesturePose(
  kind: BuddyGestureKind,
  elapsed: number,
  duration: number,
  carry: number,
  side: 1 | -1,
  out: BuddyGesturePose,
): void {
  resetGesturePose(out)
  if (elapsed <= 0 || elapsed >= duration) return

  switch (kind) {
    case 'sulky': {
      // Turns its back (when clear of the dock) or looks sharply away for a couple of seconds.
      const env = smoothstep(elapsed / 0.5) * smoothstep((duration - elapsed) / 0.6)
      out.turnAway = carry > 0.5 ? side * 2.2 * env : 0
      out.headYaw = side * (carry > 0.5 ? 0.35 : 0.65) * env
      out.roll = -0.06 * side * env * carry
      out.pitch = 0.05 * env * carry
      out.arms = 0.14 * env * carry
      out.antenna = -0.16 * env
      break
    }
    case 'shy': {
      // Looks down and sideways with a warm blush; total lean stays well within 0.28 rad with resting shy.
      const env = smoothstep(elapsed / 0.45) * smoothstep((duration - elapsed) / 0.55)
      out.pitch = 0.06 * env * carry
      out.roll = 0.05 * side * env * carry
      out.headYaw = 0.52 * side * env
      out.arms = -0.22 * env * carry
      out.antenna = 0.1 * env
      out.blushBoost = 0.85 * env
      break
    }
    case 'sad': {
      // Slow sigh: a small inhale lift, then a long exhale sink and gradual rise back.
      const inhale = elapsed < 0.55 ? smoothstep(elapsed / 0.55) * (1 - smoothstep((elapsed - 0.35) / 0.35)) : 0
      const exhale =
        elapsed < 0.45
          ? 0
          : elapsed < 1.85
            ? smoothstep((elapsed - 0.45) / 1.4)
            : 1 - smoothstep((elapsed - 1.85) / (duration - 1.85))
      out.bob = (0.4 * inhale - 1.4 * exhale) * carry
      out.pitch = (-0.04 * inhale + 0.14 * exhale) * carry
      out.arms = 0.2 * exhale * carry
      out.antenna = 0.24 * exhale
      out.eyes = 1 - 0.55 * exhale
      out.calm = exhale
      break
    }
    case 'excited': {
      // The double hop itself reuses deskBuddy's hop arc; this adds bright antenna bounce.
      const env = smoothstep(elapsed / 0.12) * smoothstep((duration - elapsed) / 0.2)
      out.antenna = Math.sin(elapsed * 18) * 0.16 * env
      break
    }
    case 'sleepy': {
      // Same droop-and-catch shape as the lamp doze: heavy nod forward, then a quick jolt awake.
      if (elapsed < 1.75) {
        const droop = smoothstep(elapsed / 1.75)
        out.pitch = 0.26 * droop * carry
        out.roll = 0.06 * side * droop * carry
        out.bob = -1.1 * droop * carry
        out.eyes = 1 - 0.88 * droop
        out.antenna = 0.32 * droop
        out.calm = droop
      } else if (elapsed < 2.15) {
        const catchK = smoothstep((elapsed - 1.75) / 0.4)
        const jolt = Math.sin(Math.PI * catchK)
        out.pitch = (0.26 * (1 - catchK) - 0.08 * jolt) * carry
        out.roll = 0.06 * side * (1 - catchK) * carry
        out.bob = -1.1 * (1 - catchK) * carry
        out.eyes = 0.12 + 0.88 * catchK
        out.wide = 1 + 0.24 * jolt
        out.antenna = 0.32 * (1 - catchK) - 0.2 * jolt
      }
      break
    }
  }
}
