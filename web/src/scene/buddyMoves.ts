import type { Pip3DEmotionId, PipMoodId } from '../pip/autonomy/emotionEngine'
import { FEELING_EMOTIONS, type Feelings } from '../pip/feelings/feelingsModel'
import { MIN_FEELING_PROB, POSTURE_TAU, SHARPEN_POWER, TO_3D_EMOTION } from './buddyFeelings'

/**
 * Pure choreography and walk-style module for 3D PIP (no three.js, no DOM).
 * Every evaluator writes into a reused pose struct so per-frame updates allocate nothing.
 */

export const BUDDY_MOVE_IDS = [
  'twirl',
  'wiggle',
  'clap',
  'hum',
  'backflip',
  'jumping_jacks',
  'robot_dance',
  'victory',
  'peekaboo',
  'toe_circle',
  'stomp',
  'hmph',
  'kick_pebble',
  'slump',
  'big_stretch',
  'look_out',
  'scratch_head',
  'sneeze',
] as const

export type BuddyMoveId = (typeof BUDDY_MOVE_IDS)[number]

export function isBuddyMoveId(value: string | undefined): value is BuddyMoveId {
  return value !== undefined && (BUDDY_MOVE_IDS as readonly string[]).includes(value)
}

/** Minimum time between spontaneous moves (seconds). */
export const MOVE_COOLDOWN_SEC = 6
/** How many recently played moves are excluded from spontaneous selection. */
export const RECENT_MOVES_LIMIT = 5
/** Window within backflip (seconds) where PIP is airborne and must land before cancelling. */
export const BACKFLIP_TAKEOFF_SEC = 0.42
export const BACKFLIP_LAND_SEC = 1.58

/**
 * Pose deltas written in place by a move evaluator.
 * Angles are in radians, torso/foot/gaze offsets in drawn units (74 units = PIP's height),
 * and `lift` in world metres above the surface.
 */
export interface BuddyMovePose {
  lift: number
  /** Whole-body pitch around PIP's middle (y = 33.5 drawn units): used for backflip. */
  bodyPitch: number
  /** Whole-body yaw around vertical axis: used for twirl. */
  bodyYaw: number
  torsoX: number
  torsoY: number
  torsoZ: number
  torsoPitch: number
  torsoYaw: number
  torsoRoll: number
  torsoScaleX: number
  torsoScaleY: number
  torsoScaleZ: number
  footLX: number
  footLY: number
  footLZ: number
  footLPitch: number
  footRX: number
  footRY: number
  footRZ: number
  footRPitch: number
  armLX: number
  armLY: number
  armLZ: number
  armRX: number
  armRY: number
  armRZ: number
  antennaPitch: number
  antennaRoll: number
  /** Multiplicative eye openness (1 neutral, <1 squinting or blinking). */
  eyeOpen: number
  /** Multiplicative per-eye scale (1 neutral). */
  eyeScaleL: number
  eyeScaleR: number
  gazeX: number
  gazeY: number
  /** Signed eyelid delta (+ lowers upper lid, - opens wider). */
  lid: number
  /** Signed brow tilt delta (+ inner down/sulky, - outer down/sad). */
  brow: number
  /** Additive happy cheek-smile cut. */
  cheek: number
  mouthScaleX: number
  mouthScaleY: number
  smile: number
  blush: number
}

export function createMovePose(): BuddyMovePose {
  return {
    lift: 0,
    bodyPitch: 0,
    bodyYaw: 0,
    torsoX: 0,
    torsoY: 0,
    torsoZ: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    torsoScaleX: 0,
    torsoScaleY: 0,
    torsoScaleZ: 0,
    footLX: 0,
    footLY: 0,
    footLZ: 0,
    footLPitch: 0,
    footRX: 0,
    footRY: 0,
    footRZ: 0,
    footRPitch: 0,
    armLX: 0,
    armLY: 0,
    armLZ: 0,
    armRX: 0,
    armRY: 0,
    armRZ: 0,
    antennaPitch: 0,
    antennaRoll: 0,
    eyeOpen: 1,
    eyeScaleL: 1,
    eyeScaleR: 1,
    gazeX: 0,
    gazeY: 0,
    lid: 0,
    brow: 0,
    cheek: 0,
    mouthScaleX: 0,
    mouthScaleY: 0,
    smile: 0,
    blush: 0,
  }
}

export function resetMovePose(out: BuddyMovePose): void {
  out.lift = 0
  out.bodyPitch = 0
  out.bodyYaw = 0
  out.torsoX = 0
  out.torsoY = 0
  out.torsoZ = 0
  out.torsoPitch = 0
  out.torsoYaw = 0
  out.torsoRoll = 0
  out.torsoScaleX = 0
  out.torsoScaleY = 0
  out.torsoScaleZ = 0
  out.footLX = 0
  out.footLY = 0
  out.footLZ = 0
  out.footLPitch = 0
  out.footRX = 0
  out.footRY = 0
  out.footRZ = 0
  out.footRPitch = 0
  out.armLX = 0
  out.armLY = 0
  out.armLZ = 0
  out.armRX = 0
  out.armRY = 0
  out.armRZ = 0
  out.antennaPitch = 0
  out.antennaRoll = 0
  out.eyeOpen = 1
  out.eyeScaleL = 1
  out.eyeScaleR = 1
  out.gazeX = 0
  out.gazeY = 0
  out.lid = 0
  out.brow = 0
  out.cheek = 0
  out.mouthScaleX = 0
  out.mouthScaleY = 0
  out.smile = 0
  out.blush = 0
}

const FADE_TAU = 0.06
const FADE_MAX_RAD_PER_SEC = 8.8 // ~0.147 rad/frame at 60 fps (< 0.20 rad limit)
// Torso tilt & yaw shift the shell's bottom corners via shellFloorY, so cap their decay to keep torsoY < 1 unit/frame.
const FADE_MAX_TILT_RAD_PER_SEC = 0.8
const FADE_MAX_YAW_RAD_PER_SEC = 2.4 // 0.64 rad settles in ~0.27 s
const FADE_MAX_UNIT_PER_SEC = 48.0 // 0.80 drawn units/frame at 60 fps (< 1.0 limit)
const FADE_MAX_LIFT_PER_SEC = 0.14 // ~0.78 drawn units/frame at 60 fps
const FADE_MAX_SCALE_PER_SEC = 5.5

function decayToward(val: number, target: number, maxSpeed: number, dt: number): number {
  const diff = target - val
  if (Math.abs(diff) <= 1e-4) return target
  const expStep = diff * (1 - Math.exp(-dt / FADE_TAU))
  const cap = maxSpeed * dt
  const step = expStep > cap ? cap : expStep < -cap ? -cap : expStep
  return val + step
}

/** Wraps an angle to (-pi, pi] so interrupting a spin takes the short path home. */
export function normalizeMoveAngles(pose: BuddyMovePose): void {
  pose.bodyYaw = Math.atan2(Math.sin(pose.bodyYaw), Math.cos(pose.bodyYaw))
  pose.bodyPitch = Math.atan2(Math.sin(pose.bodyPitch), Math.cos(pose.bodyPitch))
}

/**
 * Smoothly eases an interrupted move back to neutral within ~0.2 s without snapping.
 * Returns true while any channel is still settling.
 */
export function fadeMovePose(pose: BuddyMovePose, dt: number): boolean {
  const remaining =
    Math.abs(pose.lift) * 336 +
    Math.abs(pose.bodyPitch) +
    Math.abs(pose.bodyYaw) +
    Math.abs(pose.torsoX) +
    Math.abs(pose.torsoY) +
    Math.abs(pose.torsoZ) +
    Math.abs(pose.torsoPitch) +
    Math.abs(pose.torsoYaw) +
    Math.abs(pose.torsoRoll) +
    Math.abs(pose.torsoScaleX) +
    Math.abs(pose.torsoScaleY) +
    Math.abs(pose.torsoScaleZ) +
    Math.abs(pose.footLX) +
    Math.abs(pose.footLY) +
    Math.abs(pose.footLZ) +
    Math.abs(pose.footLPitch) +
    Math.abs(pose.footRX) +
    Math.abs(pose.footRY) +
    Math.abs(pose.footRZ) +
    Math.abs(pose.footRPitch) +
    Math.abs(pose.armLX) +
    Math.abs(pose.armLY) +
    Math.abs(pose.armLZ) +
    Math.abs(pose.armRX) +
    Math.abs(pose.armRY) +
    Math.abs(pose.armRZ) +
    Math.abs(pose.antennaPitch) +
    Math.abs(pose.antennaRoll) +
    Math.abs(pose.eyeOpen - 1) +
    Math.abs(pose.eyeScaleL - 1) +
    Math.abs(pose.eyeScaleR - 1) +
    Math.abs(pose.gazeX) +
    Math.abs(pose.gazeY) +
    Math.abs(pose.lid) +
    Math.abs(pose.brow) +
    Math.abs(pose.cheek) +
    Math.abs(pose.mouthScaleX) +
    Math.abs(pose.mouthScaleY) +
    Math.abs(pose.smile) +
    Math.abs(pose.blush)

  if (remaining < 0.002) {
    resetMovePose(pose)
    return false
  }
  const d = Math.max(0, dt)
  pose.lift = decayToward(pose.lift, 0, FADE_MAX_LIFT_PER_SEC, d)
  pose.bodyPitch = decayToward(pose.bodyPitch, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.bodyYaw = decayToward(pose.bodyYaw, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.torsoX = decayToward(pose.torsoX, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.torsoY = decayToward(pose.torsoY, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.torsoZ = decayToward(pose.torsoZ, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.torsoPitch = decayToward(pose.torsoPitch, 0, FADE_MAX_TILT_RAD_PER_SEC, d)
  pose.torsoYaw = decayToward(pose.torsoYaw, 0, FADE_MAX_YAW_RAD_PER_SEC, d)
  pose.torsoRoll = decayToward(pose.torsoRoll, 0, FADE_MAX_TILT_RAD_PER_SEC, d)
  pose.torsoScaleX = decayToward(pose.torsoScaleX, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.torsoScaleY = decayToward(pose.torsoScaleY, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.torsoScaleZ = decayToward(pose.torsoScaleZ, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.footLX = decayToward(pose.footLX, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.footLY = decayToward(pose.footLY, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.footLZ = decayToward(pose.footLZ, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.footLPitch = decayToward(pose.footLPitch, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.footRX = decayToward(pose.footRX, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.footRY = decayToward(pose.footRY, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.footRZ = decayToward(pose.footRZ, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.footRPitch = decayToward(pose.footRPitch, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armLX = decayToward(pose.armLX, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armLY = decayToward(pose.armLY, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armLZ = decayToward(pose.armLZ, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armRX = decayToward(pose.armRX, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armRY = decayToward(pose.armRY, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armRZ = decayToward(pose.armRZ, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.antennaPitch = decayToward(pose.antennaPitch, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.antennaRoll = decayToward(pose.antennaRoll, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.eyeOpen = decayToward(pose.eyeOpen, 1, FADE_MAX_SCALE_PER_SEC, d)
  pose.eyeScaleL = decayToward(pose.eyeScaleL, 1, FADE_MAX_SCALE_PER_SEC, d)
  pose.eyeScaleR = decayToward(pose.eyeScaleR, 1, FADE_MAX_SCALE_PER_SEC, d)
  pose.gazeX = decayToward(pose.gazeX, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.gazeY = decayToward(pose.gazeY, 0, FADE_MAX_UNIT_PER_SEC, d)
  pose.lid = decayToward(pose.lid, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.brow = decayToward(pose.brow, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.cheek = decayToward(pose.cheek, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.mouthScaleX = decayToward(pose.mouthScaleX, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.mouthScaleY = decayToward(pose.mouthScaleY, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.smile = decayToward(pose.smile, 0, FADE_MAX_SCALE_PER_SEC, d)
  pose.blush = decayToward(pose.blush, 0, FADE_MAX_SCALE_PER_SEC, d)
  return true
}

// ------------------------------------------------------------------ easing helpers

function clamp01(k: number): number {
  return k <= 0 ? 0 : k >= 1 ? 1 : k
}

function smooth(k: number): number {
  const c = clamp01(k)
  return c * c * (3 - 2 * c)
}

function smoother(k: number): number {
  const c = clamp01(k)
  return c * c * c * (c * (c * 6 - 15) + 10)
}

/** Smooth 0 -> 1 -> 0 window across [a, b] with fade margins `inDur` and `outDur`. */
function windowSmooth(t: number, a: number, b: number, inDur: number, outDur: number): number {
  if (t <= a || t >= b) return 0
  return smooth((t - a) / inDur) * smooth((b - t) / outDur)
}

/** Smooth 0 -> 1 -> 0 pulse rising over [a, peak] and falling over [peak, b]. */
function pulse(t: number, a: number, peak: number, b: number): number {
  if (t <= a || t >= b) return 0
  return t <= peak ? smooth((t - a) / (peak - a)) : smooth((b - t) / (b - peak))
}

/** Smooth ramp from 0 before `a` to 1 after `b`. */
function ramp(t: number, a: number, b: number): number {
  return smooth((t - a) / (b - a))
}

// ------------------------------------------------------------------ 18 move evaluators

function evalTwirl(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.15
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Anticipation counter-twist & crouch (0..0.34), full 2*pi spin (0.34..1.52), overshoot settle (1.52..2.15).
  const wind = pulse(t, 0, 0.24, 0.42)
  const spin = smoother((t - 0.32) / 1.2)
  const overshoot = pulse(t, 1.38, 1.56, 2.0)
  out.bodyYaw = side * (-0.22 * wind + Math.PI * 2 * spin + 0.14 * overshoot)

  // Slight buoyant lift mid-spin, soft cushion before and after.
  const air = windowSmooth(t, 0.36, 1.52, 0.32, 0.32)
  out.lift = 0.011 * air
  const landBounce = pulse(t, 1.48, 1.66, 2.02)
  out.torsoY = -1.6 * wind + 1.0 * air - 1.4 * landBounce
  out.torsoScaleY = -0.06 * wind + 0.04 * air - 0.06 * landBounce
  out.torsoScaleX = 0.03 * wind + 0.03 * landBounce
  out.torsoScaleZ = out.torsoScaleX
  out.torsoRoll = side * (-0.08 * wind + 0.1 * Math.sin(spin * Math.PI) - 0.05 * overshoot)
  out.torsoPitch = 0.08 * wind - 0.06 * air + 0.05 * landBounce

  // Arms open gracefully during the spin and trail slightly downward on landing.
  const armsOut = windowSmooth(t, 0.18, 2.08, 0.34, 0.44)
  out.armLZ = -1.3 * armsOut + 0.18 * wind
  out.armRZ = 1.3 * armsOut - 0.18 * wind
  out.armLX = -0.22 * side * armsOut + 0.18 * landBounce
  out.armRX = 0.22 * side * armsOut + 0.18 * landBounce

  // Antenna trails opposite the spin acceleration and flicks on settle.
  const spinRate = t > 0.32 && t < 1.52 ? Math.sin(((t - 0.32) / 1.2) * Math.PI) : 0
  out.antennaRoll = side * (0.14 * wind - 0.36 * spinRate + 0.2 * overshoot)
  out.antennaPitch = -0.1 * air + 0.16 * landBounce

  const faceEnv = windowSmooth(t, 0, dur, 0.25, 0.35)
  out.cheek = 0.72 * faceEnv
  out.smile = 0.7 * faceEnv
  out.lid = -0.25 * faceEnv
}

function evalWiggle(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.45
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Anticipation dip, then playful asymmetric hip-wiggle with counter-swinging arms.
  const prep = pulse(t, 0, 0.18, 0.36)
  const env = windowSmooth(t, 0.18, 2.38, 0.34, 0.45)
  const phase = (t - 0.22) * 9.2
  // Shaped wave (fundamental + subtle 2nd harmonic) feels snappy at reversals, not a plain sine.
  const hip = side * (Math.sin(phase) + 0.18 * Math.sin(phase * 3) * 0.4) * env
  const armTrail = side * Math.sin(phase - 0.45) * env

  out.torsoX = 4.2 * hip
  out.torsoY = -1.4 * prep + 1.1 * Math.abs(Math.sin(phase)) * env
  out.torsoRoll = -0.16 * hip
  out.torsoYaw = 0.22 * hip
  out.torsoPitch = 0.07 * prep - 0.04 * env
  out.torsoScaleY = -0.05 * prep + 0.03 * Math.cos(phase * 2) * env

  // Arms swing opposite the hips, staying forward-angled so wiggle stays safe in the dock.
  out.armLX = -0.42 * env + 0.52 * armTrail
  out.armRX = -0.42 * env - 0.52 * armTrail
  out.armLZ = -0.24 * env - 0.16 * armTrail
  out.armRZ = 0.24 * env - 0.16 * armTrail

  // Antenna whips trailing behind the torso roll.
  out.antennaRoll = 0.32 * side * Math.sin(phase - 0.85) * env
  out.antennaPitch = 0.08 * Math.cos(phase * 2) * env

  const faceEnv = windowSmooth(t, 0, dur, 0.22, 0.35)
  out.cheek = 0.65 * faceEnv
  out.smile = 0.72 * faceEnv
  out.mouthScaleX = 0.14 * faceEnv
}

function evalClap(t: number, _side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.55
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Raise hands in front (0..0.38), 4 crisp claps (0.38..2.06), lower arms (2.06..2.55).
  const hold = windowSmooth(t, 0.02, 2.52, 0.34, 0.44)
  const prep = pulse(t, 0, 0.2, 0.38)
  let clapHit = 0
  let openApart = 0
  let bounce = 0
  for (let i = 0; i < 4; i++) {
    const c0 = 0.38 + i * 0.42
    // Pull apart before each clap, snap inward together on the beat, small follow-through bounce.
    openApart = Math.max(openApart, pulse(t, c0 - 0.14, c0 + 0.04, c0 + 0.18))
    clapHit = Math.max(clapHit, pulse(t, c0 + 0.08, c0 + 0.21, c0 + 0.36))
    bounce = Math.max(bounce, pulse(t, c0 + 0.14, c0 + 0.24, c0 + 0.4))
  }

  out.torsoY = -1.2 * prep - 1.5 * clapHit + 1.8 * bounce
  out.lift = 0.005 * bounce
  out.torsoPitch = 0.08 * prep + 0.08 * clapHit - 0.05 * bounce
  out.torsoScaleY = -0.05 * clapHit + 0.03 * bounce
  out.torsoScaleX = 0.03 * clapHit

  // Arms forward, pulling wide then clapping inward cleanly in front of the screen.
  out.armLX = -1.32 * hold - 0.12 * clapHit
  out.armRX = -1.32 * hold - 0.12 * clapHit
  out.armLY = (-0.32 * openApart + 0.56 * clapHit) * hold
  out.armRY = (0.32 * openApart - 0.56 * clapHit) * hold
  out.armLZ = (-0.28 * openApart + 0.22 * clapHit) * hold
  out.armRZ = (0.28 * openApart - 0.22 * clapHit) * hold

  out.antennaPitch = 0.22 * clapHit - 0.14 * bounce
  out.antennaRoll = 0.12 * Math.sin(t * 7.5) * hold

  const faceEnv = windowSmooth(t, 0, dur, 0.2, 0.32)
  out.cheek = 0.75 * faceEnv
  out.smile = 0.8 * faceEnv
  out.mouthScaleY = 0.18 * bounce
}

function evalHum(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.2
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const env = windowSmooth(t, 0, dur, 0.45, 0.55)
  const inhale = pulse(t, 0, 0.28, 0.55)
  // Slow musical sway (period ~1.4 s) with gentle lilt.
  const sway = side * Math.sin((t - 0.2) * 4.4) * env
  const swayTrail = side * Math.sin((t - 0.2) * 4.4 - 0.55) * env
  // Antenna keeps crisp double-time beat (~2x the sway tempo).
  const beatCycle = ((t * 1.4) % 1 + 1) % 1
  const beatTap = pulse(beatCycle, 0.05, 0.24, 0.55) * env

  out.torsoY = 0.9 * inhale - 0.6 * Math.abs(sway) + 0.5 * beatTap
  out.torsoRoll = 0.15 * sway
  out.torsoYaw = -0.14 * sway
  out.torsoPitch = -0.05 * inhale + 0.05 * beatTap

  out.armLX = -0.16 * env + 0.22 * swayTrail
  out.armRX = -0.16 * env - 0.22 * swayTrail
  out.armLZ = -0.1 * env
  out.armRZ = 0.1 * env

  out.antennaRoll = 0.24 * swayTrail + 0.14 * side * beatTap
  out.antennaPitch = 0.24 * beatTap - 0.08 * inhale

  // Eyes half shut in peaceful enjoyment, soft content smile.
  out.lid = 0.48 * env
  out.cheek = 0.32 * env
  out.smile = 0.45 * env
  out.mouthScaleX = -0.1 * env
}

function evalBackflip(t: number, _side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.4
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // 1. Anticipation crouch (0..0.46)
  const crouch = pulse(t, 0, 0.32, 0.54)
  // 2. Leap arc (0.42..1.58): rises to 0.043 m (~14.5 drawn units) so inverted antenna stays >2 cm clear of surface.
  let liftEnv = 0
  if (t > BACKFLIP_TAKEOFF_SEC && t < BACKFLIP_LAND_SEC) {
    if (t < 0.88) liftEnv = smooth((t - BACKFLIP_TAKEOFF_SEC) / 0.46)
    else if (t <= 1.12) liftEnv = 1
    else liftEnv = smooth((BACKFLIP_LAND_SEC - t) / 0.46)
  }
  out.lift = 0.043 * liftEnv

  // 3. Full backward pitch rotation (-2*pi) around middle (0, 33.5, 0) while well clear of ground (0.54..1.46).
  const flipProgress = smoother((t - 0.54) / 0.92)
  out.bodyPitch = t < 1.56 ? -Math.PI * 2 * flipProgress : 0

  // 4. Landing squash (1.54..1.92) and triumphant arms-up finish (1.84..2.40).
  const land = pulse(t, 1.52, 1.68, 1.94)
  const finish = windowSmooth(t, 1.76, dur, 0.24, 0.36)
  const airTuck = windowSmooth(t, 0.52, 1.48, 0.18, 0.18)

  out.torsoY = -3.8 * crouch - 3.4 * land + 1.0 * finish
  out.torsoScaleY = -0.14 * crouch + 0.06 * airTuck - 0.14 * land + 0.05 * finish
  out.torsoScaleX = 0.07 * crouch - 0.03 * airTuck + 0.08 * land
  out.torsoScaleZ = out.torsoScaleX
  out.torsoPitch = 0.24 * crouch + 0.16 * land - 0.08 * finish

  // Feet tuck slightly upward during flight, back to 0 well before landing.
  out.footLY = 2.4 * airTuck
  out.footRY = 2.4 * airTuck

  // Arms swing back on crouch, launch up-forward, tuck in mid-flip, then shoot wide up in triumph.
  const launch = pulse(t, 0.36, 0.52, 0.72)
  out.armLX = 0.55 * crouch - 1.1 * launch - 0.45 * airTuck + 0.35 * land - 0.5 * finish
  out.armRX = out.armLX
  out.armLZ = -0.18 * airTuck - 1.65 * finish
  out.armRZ = 0.18 * airTuck + 1.65 * finish

  out.antennaPitch = -0.18 * crouch + 0.34 * land - 0.14 * finish
  out.antennaRoll = 0.2 * Math.sin(t * 14) * finish

  const faceEnv = windowSmooth(t, 0, dur, 0.18, 0.3)
  out.lid = -0.4 * faceEnv
  out.eyeScaleL = 1 + 0.14 * (airTuck + finish * 0.6)
  out.eyeScaleR = out.eyeScaleL
  out.smile = 0.85 * faceEnv
  out.cheek = 0.65 * finish
  out.mouthScaleY = 0.32 * (airTuck + finish)
}

function evalJumpingJacks(t: number, _side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.2
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const prep = pulse(t, 0, 0.18, 0.32)
  let air = 0
  let spread = 0
  let cushion = 0

  // 3 full jumping jacks (0.88 s each) starting at t = 0.28.
  for (let i = 0; i < 3; i++) {
    const j0 = 0.28 + i * 0.88
    const u = (t - j0) / 0.66
    if (u > 0 && u < 1) {
      const s = Math.sin(Math.PI * u)
      air = Math.max(air, s * s)
      spread = Math.max(spread, s)
    }
    cushion = Math.max(cushion, pulse(t, j0 + 0.58, j0 + 0.72, j0 + 0.88))
  }

  out.lift = 0.022 * air
  out.torsoY = -2.0 * prep - 2.0 * cushion + 0.9 * air
  out.torsoScaleY = -0.08 * prep - 0.08 * cushion + 0.05 * air
  out.torsoScaleX = 0.04 * (prep + cushion)
  out.torsoScaleZ = out.torsoScaleX
  out.torsoPitch = 0.1 * prep + 0.08 * cushion - 0.06 * air

  // Feet spread wide during each jump and come neatly back together on landing.
  out.footLX = -5.4 * spread
  out.footRX = 5.4 * spread
  out.footLY = 1.6 * air
  out.footRY = 1.6 * air

  // Arms swing wide overhead on each jack (max speed ~0.165 rad/frame at 60 fps).
  out.armLZ = -2.15 * spread
  out.armRZ = 2.15 * spread
  out.armLX = 0.24 * prep - 0.22 * spread + 0.18 * cushion
  out.armRX = out.armLX

  out.antennaPitch = 0.24 * cushion - 0.18 * air
  out.antennaRoll = 0.18 * Math.sin(t * 10) * spread

  const faceEnv = windowSmooth(t, 0, dur, 0.2, 0.28)
  out.smile = 0.85 * faceEnv
  out.cheek = 0.55 * faceEnv
  out.lid = -0.35 * faceEnv
  out.mouthScaleY = 0.25 * air
}

// 6 distinct mechanical poses for robot_dance: [armLX, armLZ, armRX, armRZ, torsoYaw, torsoRoll, torsoPitch, torsoY, antRoll]
const ROBOT_POSES: readonly (readonly [number, number, number, number, number, number, number, number, number])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
  [-1.55, -0.12, 0.2, 1.35, 0.42, -0.07, -0.03, 0.8, -0.28],
  [0.15, -1.45, -1.55, 0.12, -0.45, 0.08, 0.05, -0.8, 0.3],
  [-1.35, -0.95, -1.35, 0.95, 0.0, -0.09, -0.06, 1.0, -0.25],
  [0.45, -0.85, -1.85, 0.45, 0.48, 0.08, 0.06, -0.9, 0.34],
  [-1.85, -0.45, 0.45, 0.85, -0.48, -0.08, -0.05, 0.9, -0.32],
  [-0.95, -1.5, -0.95, 1.5, 0.0, 0.0, -0.06, 1.2, 0.0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0],
]

function evalRobotDance(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.55
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Brief stiffen anticipation (0..0.18), then 6 crisp held poses with 0.19 s snaps & 0.31 s holds.
  const segLen = 0.5
  const snapDur = 0.19
  let idx = 0
  let k = 0
  if (t < 0.18) {
    // Anticipation stiff-up before first pose snap.
    const p = pulse(t, 0, 0.1, 0.18)
    out.torsoY = 0.8 * p
    out.torsoScaleY = 0.04 * p
    out.antennaPitch = -0.12 * p
    return
  }
  const u = t - 0.18
  const seg = Math.floor(u / segLen)
  const local = u - seg * segLen
  if (seg >= 6) {
    // Final snap back from pose 6 to neutral over 0.37 s.
    idx = 6
    k = smooth((u - 6 * segLen) / (dur - 0.18 - 6 * segLen))
  } else {
    idx = seg
    k = smooth(local / snapDur)
  }

  const a = ROBOT_POSES[idx]
  const b = ROBOT_POSES[idx + 1]
  const lerp = (i: number) => a[i] + (b[i] - a[i]) * k

  // Subtle servo settle tick right as each pose locks in.
  const lockTick = seg < 6 ? pulse(local, snapDur - 0.02, snapDur + 0.04, snapDur + 0.14) : 0
  const s = side

  out.armLX = lerp(0)
  out.armLZ = lerp(1)
  out.armRX = lerp(2)
  out.armRZ = lerp(3)
  out.torsoYaw = s * lerp(4)
  out.torsoRoll = s * lerp(5)
  out.torsoPitch = lerp(6)
  out.torsoY = lerp(7) - 0.5 * lockTick
  out.antennaRoll = s * lerp(8) + 0.18 * s * lockTick
  out.antennaPitch = 0.14 * lockTick

  const faceEnv = windowSmooth(t, 0, dur, 0.18, 0.25)
  out.lid = -0.3 * faceEnv
  out.eyeScaleL = 1 + 0.1 * faceEnv
  out.eyeScaleR = out.eyeScaleL
  out.mouthScaleX = 0.18 * faceEnv
  out.mouthScaleY = -0.25 * faceEnv + 0.4 * (seg === 5 ? 1 : 0) * faceEnv
  out.smile = seg === 5 ? 0.7 * faceEnv : 0.15 * faceEnv
}

function evalVictory(t: number, _side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.6
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const prep = pulse(t, 0, 0.16, 0.3)
  const armsUp = windowSmooth(t, 0.12, 2.52, 0.42, 0.46)
  const shakeEnv = windowSmooth(t, 0.45, 2.15, 0.22, 0.25)
  const shake = Math.sin(t * 15) * shakeEnv

  // Two distinct joyful bounces with landing squashes.
  const b1 = pulse(t, 0.42, 0.72, 1.06)
  const b2 = pulse(t, 1.24, 1.54, 1.88)
  const bounce = Math.max(b1, b2)
  const land = Math.max(pulse(t, 1.0, 1.12, 1.28), pulse(t, 1.82, 1.96, 2.2))

  out.lift = 0.022 * bounce
  out.torsoY = -2.0 * prep + 1.1 * bounce - 2.0 * land
  out.torsoScaleY = -0.08 * prep + 0.05 * bounce - 0.08 * land
  out.torsoScaleX = 0.04 * (prep + land)
  out.torsoScaleZ = out.torsoScaleX
  out.torsoPitch = 0.1 * prep - 0.1 * armsUp + 0.08 * land
  out.torsoRoll = 0.06 * Math.sin(t * 7.5) * shakeEnv

  out.armLZ = -2.25 * armsUp + 0.16 * shake
  out.armRZ = 2.25 * armsUp + 0.16 * shake
  out.armLX = -0.42 * armsUp + 0.14 * shake
  out.armRX = -0.42 * armsUp - 0.14 * shake

  out.antennaRoll = 0.24 * shake
  out.antennaPitch = -0.18 * bounce + 0.24 * land

  const faceEnv = windowSmooth(t, 0, dur, 0.2, 0.32)
  out.smile = 0.9 * faceEnv
  out.cheek = 0.48 * faceEnv
  out.lid = -0.4 * faceEnv
  out.mouthScaleY = 0.38 * faceEnv
  out.mouthScaleX = 0.14 * faceEnv
}

function evalPeekaboo(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.1
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Cover #1 (0.18..1.10), peek out (1.10..1.72), cover #2 (1.72..2.42), let go (2.42..3.10).
  const cover1 = windowSmooth(t, 0.12, 1.25, 0.38, 0.32)
  const peek = windowSmooth(t, 1.05, 1.85, 0.28, 0.26)
  const cover2 = windowSmooth(t, 1.65, 2.65, 0.32, 0.38)
  const hideAmt = Math.min(1, cover1 + cover2)
  const env = windowSmooth(t, 0, dur, 0.25, 0.4)

  // Both hands up in front of the eyes when hiding; open slightly outward when peeking.
  out.armLX = -2.05 * hideAmt - 0.85 * peek
  out.armRX = -2.05 * hideAmt - 0.85 * peek
  out.armLY = 0.48 * hideAmt - 0.12 * peek
  out.armRY = -0.48 * hideAmt + 0.12 * peek
  out.armLZ = 0.2 * hideAmt - 0.28 * peek
  out.armRZ = -0.2 * hideAmt + 0.28 * peek

  out.torsoPitch = 0.1 * hideAmt - 0.06 * peek
  out.torsoRoll = side * (-0.06 * hideAmt + 0.14 * peek)
  out.torsoYaw = side * 0.12 * peek
  out.torsoY = -1.2 * hideAmt + 1.1 * peek
  out.torsoScaleY = -0.04 * hideAmt + 0.04 * peek

  out.antennaPitch = 0.16 * hideAmt - 0.18 * peek
  out.antennaRoll = side * (0.14 * peek - 0.08 * hideAmt)

  // Shy blush throughout; wide bright eyes and smile when peeking out!
  out.blush = 0.9 * env
  out.lid = 0.18 * hideAmt - 0.35 * peek
  out.eyeScaleL = 1 + 0.18 * peek
  out.eyeScaleR = out.eyeScaleL
  out.smile = 0.15 * hideAmt + 0.68 * peek
  out.cheek = 0.45 * peek
}

function evalToeCircle(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.2
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const env = windowSmooth(t, 0, dur, 0.42, 0.48)
  const circleEnv = windowSmooth(t, 0.35, 2.75, 0.36, 0.38)
  const theta = (t - 0.35) * 6.2 // ~2.4 slow shy circles

  // Looks down shyly, shifts weight onto the standing foot while the other foot draws small circles.
  out.torsoPitch = 0.18 * env
  out.torsoRoll = -0.1 * side * env + 0.03 * Math.sin(theta) * circleEnv
  out.torsoYaw = 0.16 * side * env
  out.torsoY = -0.8 * env
  out.torsoX = -1.6 * side * circleEnv

  const fx = 3.2 * Math.cos(theta) * circleEnv * side
  const fy = 2.6 * circleEnv + 0.7 * Math.sin(theta) * circleEnv
  const fz = (3.4 + 2.8 * Math.sin(theta)) * circleEnv
  const fpitch = 0.1 * Math.cos(theta) * circleEnv
  if (side > 0) {
    out.footRX = fx
    out.footRY = Math.max(0, fy)
    out.footRZ = fz
    out.footRPitch = fpitch
  } else {
    out.footLX = fx
    out.footLY = Math.max(0, fy)
    out.footLZ = fz
    out.footLPitch = fpitch
  }

  out.armLX = -0.24 * env
  out.armRX = -0.24 * env
  out.armLZ = 0.08 * env
  out.armRZ = -0.08 * env

  out.antennaPitch = 0.2 * env
  out.antennaRoll = 0.12 * side * Math.sin(theta - 0.5) * circleEnv

  out.gazeY = -1.6 * env
  out.gazeX = 0.9 * side * env
  out.lid = 0.2 * env
  out.blush = 0.85 * env
  out.smile = 0.22 * env
}

function evalStomp(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.7
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const env = windowSmooth(t, 0, dur, 0.28, 0.36)
  let liftFoot = 0
  let dip = 0

  // 3 distinct stamps of one foot, body dips on each impact.
  for (let i = 0; i < 3; i++) {
    const s0 = 0.26 + i * 0.72
    // Raise clearly (0.34 s), stamp down decisively (0.20 s).
    liftFoot = Math.max(liftFoot, pulse(t, s0, s0 + 0.34, s0 + 0.54))
    dip = Math.max(dip, pulse(t, s0 + 0.42, s0 + 0.58, s0 + 0.76))
  }

  if (side > 0) {
    out.footRY = 6.0 * liftFoot
    out.footRZ = 2.4 * liftFoot
  } else {
    out.footLY = 6.0 * liftFoot
    out.footLZ = 2.4 * liftFoot
  }

  out.torsoY = 1.0 * liftFoot - 2.4 * dip
  out.torsoScaleY = 0.04 * liftFoot - 0.1 * dip
  out.torsoScaleX = 0.05 * dip
  out.torsoScaleZ = 0.05 * dip
  out.torsoPitch = -0.05 * liftFoot + 0.12 * dip + 0.05 * env
  out.torsoRoll = side * (-0.09 * liftFoot + 0.05 * dip)

  // Stiff sulky arms punch downward on every stomp.
  out.armLX = -0.3 * liftFoot + 0.42 * dip
  out.armRX = -0.3 * liftFoot + 0.42 * dip
  out.armLZ = -0.22 * env - 0.14 * dip
  out.armRZ = 0.22 * env + 0.14 * dip

  out.antennaPitch = -0.18 * liftFoot + 0.34 * dip
  out.antennaRoll = -0.16 * side * env

  out.brow = 0.34 * env
  out.lid = 0.42 * env
  out.smile = -0.85 * env
  out.mouthScaleY = -0.2 * env
}

function evalHmph(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.05
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Puff up (0..0.32), fold arms & jerk head away (0.28..2.50), one eye checks visitor (1.18..2.05).
  const puff = pulse(t, 0, 0.2, 0.4)
  const hold = windowSmooth(t, 0.24, 2.95, 0.32, 0.45)
  const peekCheck = windowSmooth(t, 1.15, 2.08, 0.24, 0.22)
  const miniHmph = pulse(t, 2.02, 2.22, 2.55)

  // Arms held tightly in front.
  out.armLX = -1.2 * hold
  out.armRX = -1.2 * hold
  out.armLY = 0.62 * hold
  out.armRY = -0.62 * hold
  out.armLZ = 0.24 * hold
  out.armRZ = -0.24 * hold

  // Chin up, head jerks away.
  out.torsoY = 1.0 * puff + 0.5 * hold
  out.torsoPitch = -0.13 * hold - 0.06 * miniHmph
  out.torsoYaw = side * (0.64 * hold + 0.08 * miniHmph)
  out.torsoRoll = -side * (0.09 * hold + 0.04 * miniHmph)

  out.antennaPitch = -0.22 * hold - 0.12 * miniHmph
  out.antennaRoll = -0.2 * side * hold

  // One eye checks back toward the visitor while the head stays turned away!
  out.gazeX = side * (1.2 * hold - 3.6 * peekCheck)
  if (side > 0) {
    out.eyeScaleL = 1 + 0.22 * peekCheck
    out.eyeScaleR = 1 - 0.1 * peekCheck
  } else {
    out.eyeScaleR = 1 + 0.22 * peekCheck
    out.eyeScaleL = 1 - 0.1 * peekCheck
  }
  out.brow = 0.32 * hold
  out.lid = 0.42 * hold - 0.18 * peekCheck
  out.smile = -0.88 * hold
  out.mouthScaleX = 0.1 * hold
}

function evalKickPebble(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.45
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const env = windowSmooth(t, 0, dur, 0.42, 0.5)
  // Draw foot back (0.28..0.82), slow gentle kick forward (0.72..1.52), watch pebble roll (1.42..2.92).
  const back = pulse(t, 0.24, 0.64, 0.94)
  const kick = pulse(t, 0.72, 1.08, 1.54)
  const watch = windowSmooth(t, 1.38, 2.95, 0.36, 0.46)
  const watchPan = smoother((t - 1.4) / 1.1) * watch
  const sigh = pulse(t, 2.15, 2.5, 3.05)

  const fz = -4.2 * back + 7.8 * kick
  const fy = 2.4 * back + 3.6 * kick
  const fpitch = 0.14 * back - 0.18 * kick
  if (side > 0) {
    out.footRZ = fz
    out.footRY = fy
    out.footRPitch = fpitch
  } else {
    out.footLZ = fz
    out.footLY = fy
    out.footLPitch = fpitch
  }

  out.torsoPitch = 0.22 * env - 0.08 * kick - 0.06 * watch + 0.06 * sigh
  out.torsoRoll = -0.08 * side * (back + kick) + 0.06 * side * watch
  out.torsoYaw = 0.55 * side * watchPan
  out.torsoY = -0.7 * env - 0.9 * sigh

  // Hanging arms trail gently behind the kick.
  out.armLX = 0.22 * env + 0.18 * kick * (side > 0 ? 1 : -0.4)
  out.armRX = 0.22 * env + 0.18 * kick * (side > 0 ? -0.4 : 1)

  out.antennaPitch = 0.3 * env + 0.12 * sigh
  out.antennaRoll = 0.14 * side * watchPan

  out.gazeY = -1.7 * env + 0.6 * watch
  out.gazeX = 2.1 * side * watchPan
  out.brow = -0.26 * env
  out.lid = 0.26 * env + 0.16 * sigh
  out.smile = -0.72 * env
}

function evalSlump(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.8
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Sigh anticipation (0..0.42), sink down (0.38..1.25), sit slumped (1.25..2.50), push up slowly (2.50..3.80).
  const prep = pulse(t, 0, 0.24, 0.46)
  const down = ramp(t, 0.36, 1.24) * (1 - ramp(t, 2.52, 3.68))
  const deepSigh = pulse(t, 1.45, 1.9, 2.45)
  const pushUp = pulse(t, 2.45, 2.86, 3.35)

  // Feet slide smoothly forward and slightly apart on the ground (y stays 0).
  out.footLZ = 4.5 * down
  out.footRZ = 4.5 * down
  out.footLX = -2.2 * down
  out.footRX = 2.2 * down

  // Keep torsoY safely above shell floor (shellFloorY ~ 2.6 units at pitch 0.12 -> base 8 - 4.5 = 3.5 > 2.6).
  out.torsoY = 0.8 * prep - 4.4 * down - 0.4 * deepSigh
  out.torsoScaleY = 0.03 * prep - 0.14 * down - 0.03 * deepSigh
  out.torsoScaleX = 0.07 * down
  out.torsoScaleZ = 0.07 * down
  out.torsoPitch = -0.05 * prep + 0.12 * down + 0.14 * pushUp
  out.torsoRoll = 0.06 * side * down

  // Arms hang forward slackly while sitting, press forward slightly when pushing up.
  out.armLX = 0.24 * down - 0.35 * pushUp
  out.armRX = 0.24 * down - 0.35 * pushUp
  out.armLZ = -0.14 * down
  out.armRZ = 0.14 * down

  out.antennaPitch = -0.08 * prep + 0.42 * down + 0.1 * deepSigh
  out.antennaRoll = 0.1 * side * down

  const faceEnv = windowSmooth(t, 0, dur, 0.35, 0.45)
  out.lid = 0.46 * down + 0.15 * deepSigh
  out.brow = -0.24 * faceEnv
  out.smile = -0.68 * faceEnv
  out.gazeY = -1.2 * down
}

function evalBigStretch(t: number, _side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.6
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Gather (0..0.42), reach high & lean back (0.36..2.28), yawn (1.10..2.35), exhale sag (2.25..3.15), recover.
  const gather = pulse(t, 0, 0.22, 0.44)
  const stretch = windowSmooth(t, 0.32, 2.38, 0.52, 0.42)
  const trembleEnv = windowSmooth(t, 0.78, 1.98, 0.25, 0.25)
  const tremble = Math.sin(t * 22) * trembleEnv
  const yawn = windowSmooth(t, 1.05, 2.36, 0.32, 0.36)
  const sag = windowSmooth(t, 2.18, 3.5, 0.38, 0.52)

  out.torsoY = -1.2 * gather + 2.0 * stretch - 2.1 * sag
  out.torsoScaleY = -0.05 * gather + 0.09 * stretch - 0.07 * sag
  out.torsoScaleX = -0.04 * stretch + 0.04 * sag
  out.torsoScaleZ = out.torsoScaleX
  out.torsoPitch = 0.1 * gather - 0.24 * stretch + 0.18 * sag
  out.torsoRoll = 0.035 * tremble

  // Arms stretch way up high with a little quiver, then drop heavily on the exhale sag.
  out.armLX = 0.2 * gather - 2.35 * stretch + 0.26 * sag + 0.04 * tremble
  out.armRX = 0.2 * gather - 2.35 * stretch + 0.26 * sag - 0.04 * tremble
  out.armLZ = -0.58 * stretch - 0.05 * tremble
  out.armRZ = 0.58 * stretch + 0.05 * tremble

  out.antennaPitch = 0.14 * gather - 0.28 * stretch + 0.38 * sag
  out.antennaRoll = 0.08 * tremble

  // Squinted eyes + tall oval yawn mouth during peak stretch, drowsy blink on sag.
  out.lid = 0.35 * gather + 0.68 * yawn + 0.52 * sag
  out.eyeOpen = 1 - 0.42 * yawn - 0.25 * sag
  out.mouthScaleY = 0.72 * yawn
  out.mouthScaleX = -0.24 * yawn
  out.smile = -0.12 * yawn - 0.1 * sag
}

function evalLookOut(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.25
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Perk up, raise one hand over the brow, sweep left across the room, pause, sweep right, return.
  const visor = windowSmooth(t, 0.06, 3.16, 0.44, 0.46)
  const sweepA = windowSmooth(t, 0.38, 1.68, 0.42, 0.36)
  const sweepB = windowSmooth(t, 1.56, 2.86, 0.42, 0.38)
  const pan = side * (-0.6 * sweepA + 0.6 * sweepB)

  out.torsoY = 0.9 * visor
  out.torsoPitch = 0.08 * visor
  out.torsoYaw = pan
  out.torsoRoll = -0.06 * pan

  // Right (or side) arm lifts forward and angles across the brow as a visor.
  if (side > 0) {
    out.armRX = -2.18 * visor
    out.armRY = -0.44 * visor
    out.armRZ = -0.18 * visor
    out.armLX = 0.16 * visor
  } else {
    out.armLX = -2.18 * visor
    out.armLY = 0.44 * visor
    out.armLZ = 0.18 * visor
    out.armRX = 0.16 * visor
  }

  out.antennaPitch = -0.12 * visor
  out.antennaRoll = -0.22 * pan

  out.gazeX = 2.6 * (pan / 0.6)
  out.eyeScaleL = 1 + 0.08 * visor
  out.eyeScaleR = out.eyeScaleL
  out.lid = -0.2 * visor
  out.smile = 0.15 * visor
}

function evalScratchHead(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 2.75
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  const env = windowSmooth(t, 0, dur, 0.36, 0.42)
  const armUp = windowSmooth(t, 0.12, 2.6, 0.44, 0.44)
  const scratchEnv = windowSmooth(t, 0.56, 2.1, 0.18, 0.2)
  const scratch = Math.sin((t - 0.56) * 16) * scratchEnv

  out.torsoRoll = 0.17 * side * env
  out.torsoYaw = -0.14 * side * env
  out.torsoPitch = -0.04 * env
  out.torsoY = 0.4 * env

  // Arm swings forward-up near the top corner of the head (safe inside the dock too).
  if (side > 0) {
    out.armRX = -2.25 * armUp + 0.22 * scratch
    out.armRY = -0.28 * armUp
    out.armRZ = 0.2 * armUp + 0.14 * scratch
    out.armLX = 0.12 * env
  } else {
    out.armLX = -2.25 * armUp + 0.22 * scratch
    out.armLY = 0.28 * armUp
    out.armLZ = -0.2 * armUp - 0.14 * scratch
    out.armRX = 0.12 * env
  }

  // Antenna twitches sharply in response to the scratches.
  out.antennaRoll = side * (-0.12 * env + 0.28 * scratch)
  out.antennaPitch = 0.16 * Math.abs(scratch)

  // Curious asymmetric eyes, small thoughtful mouth.
  if (side > 0) {
    out.eyeScaleL = 1 + 0.12 * env
    out.eyeScaleR = 1 - 0.08 * env
  } else {
    out.eyeScaleR = 1 + 0.12 * env
    out.eyeScaleL = 1 - 0.08 * env
  }
  out.gazeY = 0.9 * env
  out.gazeX = -1.2 * side * env
  out.mouthScaleX = -0.22 * env
  out.smile = -0.05 * env
}

function evalSneeze(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.15
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Two-step inhale build-up (0..0.48, 0.48..1.04), forward jolt (1.02..1.44), double blink (1.44..2.02), wet-dog shake (1.98..2.98).
  const inhale1 = pulse(t, 0, 0.34, 0.56)
  const inhale2 = pulse(t, 0.44, 0.88, 1.12)
  const jolt = pulse(t, 0.98, 1.18, 1.56)
  const blink1 = pulse(t, 1.48, 1.58, 1.7)
  const blink2 = pulse(t, 1.74, 1.84, 1.96)
  const shakeEnv = windowSmooth(t, 1.96, 3.04, 0.18, 0.38)
  const shakeWave = Math.sin((t - 1.96) * 21) * shakeEnv
  const shakeLag = Math.sin((t - 1.96) * 21 - 0.55) * shakeEnv

  out.torsoPitch = -0.1 * inhale1 - 0.18 * inhale2 + 0.25 * jolt
  out.torsoX = side * 1.5 * shakeWave
  out.torsoY = 1.1 * inhale1 + 2.0 * inhale2 - 1.8 * jolt
  out.torsoZ = -0.6 * inhale2 + 2.4 * jolt
  out.torsoScaleY = 0.04 * inhale1 + 0.06 * inhale2 - 0.09 * jolt
  out.torsoScaleX = -0.03 * inhale2 + 0.05 * jolt
  out.torsoScaleZ = out.torsoScaleX
  out.torsoRoll = side * (0.11 * shakeWave)
  out.torsoYaw = side * (0.34 * shakeWave)

  // Arms pull up on inhale, fling back/out on sneeze, jiggle during shake.
  out.armLX = -0.35 * inhale1 - 0.65 * inhale2 + 0.48 * jolt + 0.2 * shakeLag
  out.armRX = -0.35 * inhale1 - 0.65 * inhale2 + 0.48 * jolt - 0.2 * shakeLag
  out.armLZ = -0.18 * inhale2 - 0.34 * jolt - 0.16 * shakeLag
  out.armRZ = 0.18 * inhale2 + 0.34 * jolt - 0.16 * shakeLag

  out.antennaPitch = -0.14 * inhale1 - 0.28 * inhale2 + 0.42 * jolt
  out.antennaRoll = side * (0.32 * shakeLag)

  out.lid = 0.36 * inhale1 + 0.58 * inhale2
  out.eyeOpen = Math.max(0.12, 1 - 0.86 * jolt - 0.82 * Math.max(blink1, blink2) - 0.25 * shakeEnv)
  out.mouthScaleY = 0.26 * inhale1 + 0.54 * inhale2 - 0.25 * jolt
  out.mouthScaleX = -0.14 * inhale2 + 0.22 * jolt
  out.smile = -0.2 * jolt
}

// ------------------------------------------------------------------ BUDDY_MOVES table

export interface BuddyMoveSpec {
  id: BuddyMoveId
  duration: number
  /** Suitability weight per feeling (6 emotions). */
  feelings: Readonly<Partial<Record<Pip3DEmotionId, number>>>
  /** Needs free horizontal space round PIP (not tight passages, shelves, or dock). */
  needsSpace: boolean
  /** Needs clear overhead headroom (not under a shelf or in a bookcase bay). */
  needsHeadroom: boolean
  /** Stays safely inside the charging dock without clipping the lip or plinth. */
  dockSafe: boolean
  /** Upbeat enough to play instead of a hop on a friendly click. */
  upbeat: boolean
  /** Writes the move's pose at `elapsed` seconds into reused `out`. */
  pose: (elapsed: number, side: 1 | -1, out: BuddyMovePose) => void
}

export const BUDDY_MOVES: Readonly<Record<BuddyMoveId, BuddyMoveSpec>> = {
  twirl: {
    id: 'twirl',
    duration: 2.15,
    feelings: { happy: 1.0, excited: 0.6 },
    needsSpace: true,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: true,
    pose: evalTwirl,
  },
  wiggle: {
    id: 'wiggle',
    duration: 2.45,
    feelings: { happy: 1.0, excited: 0.55 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: true,
    pose: evalWiggle,
  },
  clap: {
    id: 'clap',
    duration: 2.55,
    feelings: { happy: 1.0, excited: 0.6 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: true,
    pose: evalClap,
  },
  hum: {
    id: 'hum',
    duration: 3.2,
    feelings: { happy: 0.9, sleepy: 0.65, shy: 0.5, sad: 0.45 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: false,
    pose: evalHum,
  },
  backflip: {
    id: 'backflip',
    duration: 2.4,
    feelings: { excited: 1.0 },
    needsSpace: true,
    needsHeadroom: true,
    dockSafe: false,
    upbeat: true,
    pose: evalBackflip,
  },
  jumping_jacks: {
    id: 'jumping_jacks',
    duration: 3.2,
    feelings: { excited: 1.0, happy: 0.35 },
    needsSpace: true,
    needsHeadroom: true,
    dockSafe: false,
    upbeat: true,
    pose: evalJumpingJacks,
  },
  robot_dance: {
    id: 'robot_dance',
    duration: 3.55,
    feelings: { excited: 1.0, happy: 0.45 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: true,
    pose: evalRobotDance,
  },
  victory: {
    id: 'victory',
    duration: 2.6,
    feelings: { excited: 1.0, happy: 0.5 },
    needsSpace: true,
    needsHeadroom: true,
    dockSafe: false,
    upbeat: true,
    pose: evalVictory,
  },
  peekaboo: {
    id: 'peekaboo',
    duration: 3.1,
    feelings: { shy: 1.0, happy: 0.35 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: true,
    pose: evalPeekaboo,
  },
  toe_circle: {
    id: 'toe_circle',
    duration: 3.2,
    feelings: { shy: 1.0, sad: 0.45 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalToeCircle,
  },
  stomp: {
    id: 'stomp',
    duration: 2.7,
    feelings: { sulky: 1.0 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalStomp,
  },
  hmph: {
    id: 'hmph',
    duration: 3.05,
    feelings: { sulky: 1.0 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: false,
    pose: evalHmph,
  },
  kick_pebble: {
    id: 'kick_pebble',
    duration: 3.45,
    feelings: { sad: 1.0, sulky: 0.5 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalKickPebble,
  },
  slump: {
    id: 'slump',
    duration: 3.8,
    feelings: { sad: 1.0, sleepy: 0.7, sulky: 0.45 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalSlump,
  },
  big_stretch: {
    id: 'big_stretch',
    duration: 3.6,
    feelings: { sleepy: 1.0 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalBigStretch,
  },
  look_out: {
    id: 'look_out',
    duration: 3.25,
    feelings: { happy: 0.55, shy: 0.6, sulky: 0.5, sad: 0.55, sleepy: 0.55 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: false,
    pose: evalLookOut,
  },
  scratch_head: {
    id: 'scratch_head',
    duration: 2.75,
    feelings: { happy: 0.55, shy: 0.65, sulky: 0.55, sad: 0.55, sleepy: 0.6 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: false,
    pose: evalScratchHead,
  },
  sneeze: {
    id: 'sneeze',
    duration: 3.15,
    feelings: { happy: 0.5, shy: 0.6, sulky: 0.55, sad: 0.55, sleepy: 0.55 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: true,
    upbeat: false,
    pose: evalSneeze,
  },
}

const moveWeightScratch = new Float64Array(BUDDY_MOVE_IDS.length)

/**
 * Picks a move weighted by the current feelings distribution, skipping moves in `recent`
 * and moves that do not fit where PIP stands.
 */
export function pickFeelingMove(
  probs: Readonly<Record<Pip3DEmotionId, number>>,
  recent: readonly BuddyMoveId[],
  canRun: (spec: BuddyMoveSpec) => boolean,
  rand: () => number,
  options?: { upbeatOnly?: boolean },
): BuddyMoveId | null {
  const upbeatOnly = options?.upbeatOnly ?? false
  let sum = 0
  for (let i = 0; i < BUDDY_MOVE_IDS.length; i++) {
    const id = BUDDY_MOVE_IDS[i]
    const spec = BUDDY_MOVES[id]
    if ((upbeatOnly && !spec.upbeat) || recent.includes(id) || !canRun(spec)) {
      moveWeightScratch[i] = 0
      continue
    }
    let score = 0
    for (let j = 0; j < FEELING_EMOTIONS.length; j++) {
      const em = FEELING_EMOTIONS[j]
      const p = probs[em]
      const w = spec.feelings[em]
      if (w && Number.isFinite(p) && p >= MIN_FEELING_PROB) {
        score += Math.pow(p, SHARPEN_POWER) * w
      }
    }
    // For friendly clicks when PIP feels sad/sulky/sleepy, keep upbeat moves gently eligible.
    if (upbeatOnly && score <= 0) score = spec.id === 'clap' || spec.id === 'wiggle' ? 0.2 : 0.08
    moveWeightScratch[i] = score
    sum += score
  }
  if (sum <= 0) return null
  let pick = rand() * sum
  for (let i = 0; i < BUDDY_MOVE_IDS.length; i++) {
    const w = moveWeightScratch[i]
    if (w <= 0) continue
    pick -= w
    if (pick <= 0) return BUDDY_MOVE_IDS[i]
  }
  for (let i = BUDDY_MOVE_IDS.length - 1; i >= 0; i--) {
    if (moveWeightScratch[i] > 0) return BUDDY_MOVE_IDS[i]
  }
  return null
}

// ------------------------------------------------------------------ walks by feeling

/**
 * Continuous gait parameters blended by PIP's feelings.
 * Path, speed, battery slowdown, and reversing into the dock remain untouched.
 */
export interface BuddyWalkStyle {
  /** Foot lift height in drawn units. */
  footLift: number
  /** Foot forward/back shuffle amplitude in drawn units (used for drag/tiptoe). */
  footStride: number
  /** Toe pitch in radians when lifted (tiptoe vs flat). */
  footPitch: number
  /** Vertical bounce of the torso in drawn units. */
  torsoBob: number
  /** Side-to-side torso roll in radians (swagger vs subtle). */
  swayRoll: number
  /** Torso yaw twist per step in radians (swagger). */
  swayYaw: number
  /** Extra forward lean while walking in radians. */
  walkPitch: number
  /** Arm swing amplitude in radians (hanging for sad/sleepy, brisk for happy/excited). */
  armSwing: number
  /** Slight outward arm flare in radians while walking. */
  armFlare: number
  /** Antenna sway amplitude in radians. */
  antennaSwing: number
  /** 0..1 skip hop weight: lifts both feet off the ground in metres on each stride peak. */
  skip: number
  /** 0..1 heavy stomp weight: high lift + sharp downward body dip on each footfall. */
  stomp: number
  /** 0..1 shy tiptoe weight: crisp light steps with feet tucked close. */
  tiptoe: number
  /** 0..1 foot-drag weight: low skimming steps with trailing lag. */
  drag: number
}

export const PLAIN_WALK_STYLE: Readonly<BuddyWalkStyle> = {
  footLift: 3.0,
  footStride: 0,
  footPitch: 0,
  torsoBob: 1.4,
  swayRoll: 0.05,
  swayYaw: 0,
  walkPitch: 0,
  armSwing: 0.45,
  armFlare: 0,
  antennaSwing: 0.12,
  skip: 0,
  stomp: 0,
  tiptoe: 0,
  drag: 0,
}

export const WALK_STYLES: Readonly<Record<Pip3DEmotionId, BuddyWalkStyle>> = {
  happy: {
    footLift: 3.8,
    footStride: 1.4,
    footPitch: 0,
    torsoBob: 2.0,
    swayRoll: 0.12,
    swayYaw: 0.15,
    walkPitch: -0.03,
    armSwing: 0.62,
    armFlare: 0.08,
    antennaSwing: 0.19,
    skip: 0,
    stomp: 0,
    tiptoe: 0,
    drag: 0,
  },
  excited: {
    footLift: 4.4,
    footStride: 2.0,
    footPitch: -0.06,
    torsoBob: 2.2,
    swayRoll: 0.09,
    swayYaw: 0.12,
    walkPitch: -0.06,
    armSwing: 0.72,
    armFlare: 0.14,
    antennaSwing: 0.24,
    skip: 1.0,
    stomp: 0,
    tiptoe: 0,
    drag: 0,
  },
  shy: {
    footLift: 2.2,
    footStride: 1.2,
    footPitch: 0.12,
    torsoBob: 0.55,
    swayRoll: 0.025,
    swayYaw: 0.02,
    walkPitch: 0.05,
    armSwing: 0.15,
    armFlare: -0.05,
    antennaSwing: 0.07,
    skip: 0,
    stomp: 0,
    tiptoe: 1.0,
    drag: 0,
  },
  sulky: {
    footLift: 5.2,
    footStride: 1.6,
    footPitch: 0,
    torsoBob: 0.9,
    swayRoll: 0.095,
    swayYaw: 0.05,
    walkPitch: 0.06,
    armSwing: 0.56,
    armFlare: 0.06,
    antennaSwing: 0.16,
    skip: 0,
    stomp: 1.0,
    tiptoe: 0,
    drag: 0,
  },
  sad: {
    footLift: 0.55,
    footStride: 2.4,
    footPitch: 0,
    torsoBob: 0.35,
    swayRoll: 0.03,
    swayYaw: 0.02,
    walkPitch: 0.07,
    armSwing: 0.07,
    armFlare: 0,
    antennaSwing: 0.04,
    skip: 0,
    stomp: 0,
    tiptoe: 0,
    drag: 1.0,
  },
  sleepy: {
    footLift: 0.42,
    footStride: 2.6,
    footPitch: 0,
    torsoBob: 0.25,
    swayRoll: 0.075,
    swayYaw: 0.02,
    walkPitch: 0.09,
    armSwing: 0.05,
    armFlare: 0,
    antennaSwing: 0.03,
    skip: 0,
    stomp: 0,
    tiptoe: 0,
    drag: 1.0,
  },
}

const SIX_WALK_STYLES: readonly BuddyWalkStyle[] = FEELING_EMOTIONS.map(em => WALK_STYLES[em])
const walkWeightScratch = new Float64Array(FEELING_EMOTIONS.length)

export function cloneWalkStyle(src: Readonly<BuddyWalkStyle>): BuddyWalkStyle {
  return { ...src }
}

export function copyWalkStyle(dst: BuddyWalkStyle, src: Readonly<BuddyWalkStyle>): BuddyWalkStyle {
  dst.footLift = src.footLift
  dst.footStride = src.footStride
  dst.footPitch = src.footPitch
  dst.torsoBob = src.torsoBob
  dst.swayRoll = src.swayRoll
  dst.swayYaw = src.swayYaw
  dst.walkPitch = src.walkPitch
  dst.armSwing = src.armSwing
  dst.armFlare = src.armFlare
  dst.antennaSwing = src.antennaSwing
  dst.skip = src.skip
  dst.stomp = src.stomp
  dst.tiptoe = src.tiptoe
  dst.drag = src.drag
  return dst
}

/**
 * Blends the six feeling walk styles using the same sharpening and threshold as `blendFeelings`.
 * Pass `out` to avoid allocating.
 */
export function blendWalkStyle(
  input: Feelings | PipMoodId | Pip3DEmotionId | null,
  out?: BuddyWalkStyle,
): BuddyWalkStyle {
  const dst = out ?? cloneWalkStyle(PLAIN_WALK_STYLE)
  if (input === null) return copyWalkStyle(dst, PLAIN_WALK_STYLE)
  if (typeof input === 'string') {
    const mapped = TO_3D_EMOTION[input]
    const style = input === 'curious' ? PLAIN_WALK_STYLE : WALK_STYLES[mapped] ?? PLAIN_WALK_STYLE
    return copyWalkStyle(dst, style)
  }

  let sum = 0
  for (let i = 0; i < FEELING_EMOTIONS.length; i++) {
    const raw = input.p[FEELING_EMOTIONS[i]]
    if (Number.isFinite(raw) && raw >= MIN_FEELING_PROB) {
      const w = Math.pow(raw, SHARPEN_POWER)
      walkWeightScratch[i] = w
      sum += w
    } else {
      walkWeightScratch[i] = 0
    }
  }
  if (sum <= 0) {
    const idx = Math.max(0, FEELING_EMOTIONS.indexOf(input.top))
    walkWeightScratch[idx] = 1
    sum = 1
  }
  const inv = 1 / sum

  let footLift = 0
  let footStride = 0
  let footPitch = 0
  let torsoBob = 0
  let swayRoll = 0
  let swayYaw = 0
  let walkPitch = 0
  let armSwing = 0
  let armFlare = 0
  let antennaSwing = 0
  let skip = 0
  let stomp = 0
  let tiptoe = 0
  let drag = 0

  for (let i = 0; i < SIX_WALK_STYLES.length; i++) {
    const w = walkWeightScratch[i] * inv
    if (w === 0) continue
    const s = SIX_WALK_STYLES[i]
    footLift += s.footLift * w
    footStride += s.footStride * w
    footPitch += s.footPitch * w
    torsoBob += s.torsoBob * w
    swayRoll += s.swayRoll * w
    swayYaw += s.swayYaw * w
    walkPitch += s.walkPitch * w
    armSwing += s.armSwing * w
    armFlare += s.armFlare * w
    antennaSwing += s.antennaSwing * w
    skip += s.skip * w
    stomp += s.stomp * w
    tiptoe += s.tiptoe * w
    drag += s.drag * w
  }

  dst.footLift = footLift
  dst.footStride = footStride
  dst.footPitch = footPitch
  dst.torsoBob = torsoBob
  dst.swayRoll = swayRoll
  dst.swayYaw = swayYaw
  dst.walkPitch = walkPitch
  dst.armSwing = armSwing
  dst.armFlare = armFlare
  dst.antennaSwing = antennaSwing
  dst.skip = skip
  dst.stomp = stomp
  dst.tiptoe = tiptoe
  dst.drag = drag
  return dst
}

const WALK_SETTLE_EPS = 1e-4

export function easeWalkStyle(current: BuddyWalkStyle, target: Readonly<BuddyWalkStyle>, dt: number): boolean {
  if (!Number.isFinite(dt) || dt <= 0) return false
  const alpha = 1 - Math.exp(-dt / POSTURE_TAU)
  let moving = false
  const step = (cur: number, tgt: number) => {
    const d = tgt - cur
    if (Math.abs(d) > WALK_SETTLE_EPS) {
      moving = true
      return cur + d * alpha
    }
    return tgt
  }
  current.footLift = step(current.footLift, target.footLift)
  current.footStride = step(current.footStride, target.footStride)
  current.footPitch = step(current.footPitch, target.footPitch)
  current.torsoBob = step(current.torsoBob, target.torsoBob)
  current.swayRoll = step(current.swayRoll, target.swayRoll)
  current.swayYaw = step(current.swayYaw, target.swayYaw)
  current.walkPitch = step(current.walkPitch, target.walkPitch)
  current.armSwing = step(current.armSwing, target.armSwing)
  current.armFlare = step(current.armFlare, target.armFlare)
  current.antennaSwing = step(current.antennaSwing, target.antennaSwing)
  current.skip = step(current.skip, target.skip)
  current.stomp = step(current.stomp, target.stomp)
  current.tiptoe = step(current.tiptoe, target.tiptoe)
  current.drag = step(current.drag, target.drag)
  return moving
}

/** Per-frame gait outputs written into a reused object by `evaluateWalkPose`. */
export interface BuddyWalkPose {
  lift: number
  footLY: number
  footLZ: number
  footLPitch: number
  footRY: number
  footRZ: number
  footRPitch: number
  torsoY: number
  torsoPitch: number
  torsoYaw: number
  torsoRoll: number
  armLX: number
  armLZ: number
  armRX: number
  armRZ: number
  antennaRoll: number
  antennaPitch: number
}

export function createWalkPose(): BuddyWalkPose {
  return {
    lift: 0,
    footLY: 0,
    footLZ: 0,
    footLPitch: 0,
    footRY: 0,
    footRZ: 0,
    footRPitch: 0,
    torsoY: 0,
    torsoPitch: 0,
    torsoYaw: 0,
    torsoRoll: 0,
    armLX: 0,
    armLZ: 0,
    armRX: 0,
    armRZ: 0,
    antennaRoll: 0,
    antennaPitch: 0,
  }
}

/**
 * Computes per-frame walk gait offsets in place.
 * `styleMix` (0..1) blends from plain walk (0, used in dock / reduced motion) to the feeling gait (1).
 */
export function evaluateWalkPose(
  style: Readonly<BuddyWalkStyle>,
  stepPhase: number,
  walkAmount: number,
  styleMix: number,
  out: BuddyWalkPose,
): void {
  if (walkAmount <= 0) {
    out.lift = 0
    out.footLY = 0
    out.footLZ = 0
    out.footLPitch = 0
    out.footRY = 0
    out.footRZ = 0
    out.footRPitch = 0
    out.torsoY = 0
    out.torsoPitch = 0
    out.torsoYaw = 0
    out.torsoRoll = 0
    out.armLX = 0
    out.armLZ = 0
    out.armRX = 0
    out.armRZ = 0
    out.antennaRoll = 0
    out.antennaPitch = 0
    return
  }

  const m = clamp01(styleMix)
  const mix = (plain: number, styled: number) => plain + (styled - plain) * m

  const footLift = mix(PLAIN_WALK_STYLE.footLift, style.footLift)
  const footStride = style.footStride * m
  const footPitchAmt = style.footPitch * m
  const torsoBob = mix(PLAIN_WALK_STYLE.torsoBob, style.torsoBob)
  const swayRoll = mix(PLAIN_WALK_STYLE.swayRoll, style.swayRoll)
  const swayYaw = style.swayYaw * m
  const walkPitch = style.walkPitch * m
  const armSwing = mix(PLAIN_WALK_STYLE.armSwing, style.armSwing)
  const armFlare = style.armFlare * m
  const antennaSwing = mix(PLAIN_WALK_STYLE.antennaSwing, style.antennaSwing)
  const skip = style.skip * m
  const stomp = style.stomp * m
  const tiptoe = style.tiptoe * m
  const drag = style.drag * m

  // Shy tiptoes take quicker short steps visually without altering walk speed.
  const effPhase = tiptoe > 0 ? stepPhase * (1 + 0.35 * tiptoe) : stepPhase
  const sL = Math.sin(effPhase)
  const sR = -sL
  const cL = Math.cos(effPhase)
  const absS = Math.abs(sL)

  // Excited skips: both feet leave the ground during the upper peak of each stride.
  const skipWave = skip > 0 ? Math.pow(Math.max(0, (absS - 0.32) / 0.68), 1.5) : 0
  out.lift = skip * 0.015 * skipWave * walkAmount

  // Sulky stomps lift high early and slam down fast; drag barely clears the surface.
  const shapeLift = (s: number) => {
    if (s <= 0) return 0
    if (stomp > 0.01) {
      const stomped = Math.pow(s, 0.65)
      return s + (stomped - s) * stomp
    }
    return s
  }
  const rawLY = shapeLift(sL) * footLift * walkAmount
  const rawRY = shapeLift(sR) * footLift * walkAmount
  // During a skip peak, the trailing foot lifts slightly too so the skip reads clearly from afar.
  const skipFootBonus = skip * 1.4 * skipWave * walkAmount
  out.footLPitch = sL > 0 ? footPitchAmt * sL * walkAmount : 0
  out.footRPitch = sR > 0 ? footPitchAmt * sR * walkAmount : 0
  // Keep tilted toes/heels safely above the surface.
  const minLY = 11 * Math.abs(Math.sin(out.footLPitch))
  const minRY = 11 * Math.abs(Math.sin(out.footRPitch))
  out.footLY = Math.max(minLY, rawLY + skipFootBonus)
  out.footRY = Math.max(minRY, rawRY + skipFootBonus)

  // Subtle foot stride along Z (most visible on foot-drag and tiptoe).
  out.footLZ = -cL * footStride * walkAmount
  out.footRZ = cL * footStride * walkAmount

  // Stomp impact dip right as a foot hits the ground (near sin(phase) == 0).
  const impact = stomp > 0 ? Math.pow(Math.max(0, 1 - absS * 2.2), 2) * stomp : 0
  // Sleepy/sad sway lags slightly behind the stride.
  const swaySin = drag > 0.01 ? Math.sin(effPhase - 0.35 * drag) : sL

  out.torsoY = (absS * torsoBob - 1.9 * impact) * walkAmount
  out.torsoRoll = swaySin * swayRoll * walkAmount
  out.torsoYaw = sL * swayYaw * walkAmount
  out.torsoPitch = (walkPitch + 0.09 * impact - 0.04 * skip * skipWave) * walkAmount

  out.armLX = sL * armSwing * walkAmount
  out.armRX = -sL * armSwing * walkAmount
  out.armLZ = -armFlare * (0.6 + 0.4 * absS) * walkAmount
  out.armRZ = armFlare * (0.6 + 0.4 * absS) * walkAmount

  out.antennaRoll = swaySin * antennaSwing * walkAmount
  out.antennaPitch = (0.16 * impact - 0.1 * skip * skipWave) * walkAmount
}
