import type { Pip3DEmotionId, PipMoodId } from '../autonomy/emotionEngine'
import { bondMoveMultiplier, type BondStageIndex } from '../bond'
import { FEELING_EMOTIONS, type Feelings } from '../feelings/feelingsModel'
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
/** How much likelier a move gets by going with the thing PIP is at; one its feelings rule out stays out. */
const FITTING_MOVE_WEIGHT = 6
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
  /** Cartoon-robot floating arm offsets in torso drawn units (sideways, up, forward). */
  armLOffX: number
  armLOffY: number
  armLOffZ: number
  armRX: number
  armRY: number
  armRZ: number
  armROffX: number
  armROffY: number
  armROffZ: number
  antennaPitch: number
  antennaRoll: number
  /** 0..1: suppresses base feeling smile/cheek/lid/brow/smirk so expressive move faces (e.g. sneeze) read cleanly. */
  faceSuppress: number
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
    armLOffX: 0,
    armLOffY: 0,
    armLOffZ: 0,
    armRX: 0,
    armRY: 0,
    armRZ: 0,
    armROffX: 0,
    armROffY: 0,
    armROffZ: 0,
    antennaPitch: 0,
    antennaRoll: 0,
    faceSuppress: 0,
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
  out.armLOffX = 0
  out.armLOffY = 0
  out.armLOffZ = 0
  out.armRX = 0
  out.armRY = 0
  out.armRZ = 0
  out.armROffX = 0
  out.armROffY = 0
  out.armROffZ = 0
  out.antennaPitch = 0
  out.antennaRoll = 0
  out.faceSuppress = 0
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

const FADE_TAU = 0.018
const FADE_MAX_RAD_PER_SEC = 8.8 // ~0.147 rad/frame at 60 fps (< 0.20 rad limit)
// Torso tilt & yaw shift the shell's bottom corners via shellFloorY, so cap their decay to keep torsoY < 1 unit/frame.
const FADE_MAX_TILT_RAD_PER_SEC = 0.8
const FADE_MAX_YAW_RAD_PER_SEC = 2.4 // 0.64 rad settles in ~0.27 s
const FADE_MAX_UNIT_PER_SEC = 58.0 // ~0.967 drawn units/frame at 60 fps (< 1.0 limit)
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
    Math.abs(pose.armLOffX) +
    Math.abs(pose.armLOffY) +
    Math.abs(pose.armLOffZ) +
    Math.abs(pose.armRX) +
    Math.abs(pose.armRY) +
    Math.abs(pose.armRZ) +
    Math.abs(pose.armROffX) +
    Math.abs(pose.armROffY) +
    Math.abs(pose.armROffZ) +
    Math.abs(pose.antennaPitch) +
    Math.abs(pose.antennaRoll) +
    Math.abs(pose.faceSuppress) +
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
  pose.armRX = decayToward(pose.armRX, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.armRY = decayToward(pose.armRY, 0, FADE_MAX_RAD_PER_SEC, d)
  // Route hands back around the front corner of the shell before rotating upright and pulling back,
  // so an interrupted move never pulls a hand through the torso, screen, or the other folded arm.
  if (pose.armLOffZ > 2 && pose.armLOffX > -2.5) {
    pose.armLOffX = decayToward(pose.armLOffX, -3.5, FADE_MAX_UNIT_PER_SEC, d)
    if (pose.armLOffZ > 31.2) pose.armLOffZ = decayToward(pose.armLOffZ, 31.2, FADE_MAX_UNIT_PER_SEC, d)
  } else {
    pose.armLZ = decayToward(pose.armLZ, 0, FADE_MAX_RAD_PER_SEC, d)
    pose.armLOffY = decayToward(pose.armLOffY, 0, FADE_MAX_UNIT_PER_SEC, d)
    // Wait until a horizontally folded arm has rotated back upright before pulling Z past the screen.
    if (pose.armLOffZ <= 2 || Math.abs(pose.armLZ) < 0.08) {
      pose.armLOffZ = decayToward(pose.armLOffZ, 0, FADE_MAX_UNIT_PER_SEC, d)
    }
    if (pose.armLOffZ <= 2) pose.armLOffX = decayToward(pose.armLOffX, 0, FADE_MAX_UNIT_PER_SEC, d)
  }

  if (pose.armROffZ > 2 && pose.armROffX < 2.5) {
    pose.armROffX = decayToward(pose.armROffX, 3.5, FADE_MAX_UNIT_PER_SEC, d)
    if (pose.armROffZ > 31.2) pose.armROffZ = decayToward(pose.armROffZ, 31.2, FADE_MAX_UNIT_PER_SEC, d)
  } else {
    pose.armRZ = decayToward(pose.armRZ, 0, FADE_MAX_RAD_PER_SEC, d)
    pose.armROffY = decayToward(pose.armROffY, 0, FADE_MAX_UNIT_PER_SEC, d)
    if (pose.armROffZ <= 2 || Math.abs(pose.armRZ) < 0.08) {
      pose.armROffZ = decayToward(pose.armROffZ, 0, FADE_MAX_UNIT_PER_SEC, d)
    }
    if (pose.armROffZ <= 2) pose.armROffX = decayToward(pose.armROffX, 0, FADE_MAX_UNIT_PER_SEC, d)
  }

  pose.antennaPitch = decayToward(pose.antennaPitch, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.antennaRoll = decayToward(pose.antennaRoll, 0, FADE_MAX_RAD_PER_SEC, d)
  pose.faceSuppress = decayToward(pose.faceSuppress, 0, FADE_MAX_SCALE_PER_SEC, d)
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

/**
 * C1 trapezoidal ramp (0 -> 1 over [a, b]): lower peak slope (1.176x average vs 1.5x for smoothstep)
 * so wide cartoon hand/foot arcs stay crisp within the 1 unit/frame smoothness cap.
 */
function easeRamp(t: number, a: number, b: number): number {
  const k = clamp01((t - a) / (b - a))
  const e = 0.15
  const m = 1 / (1 - e)
  if (k < e) return (0.5 * m * k * k) / e
  if (k <= 1 - e) return 0.5 * m * e + m * (k - e)
  const r = 1 - k
  return 1 - (0.5 * m * r * r) / e
}

/** Trapezoidal 0 -> 1 -> 0 pulse rising over [a, peak] and falling over [peak, b]. */
function easePulse(t: number, a: number, peak: number, b: number): number {
  if (t <= a || t >= b) return 0
  return t <= peak ? easeRamp(t, a, peak) : 1 - easeRamp(t, peak, b)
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
  const dur = 4.05
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // 1. Swing hands around the front corners (0..0.76), slide to apart ready pose (0.74..1.24),
  // 2. Four crisp claps in front of chest under the screen (1.22..2.84),
  // 3. Slide back past shell corners (2.82..3.32), pull back to sides (3.30..4.05).
  const detach = easeRamp(t, 0, 0.1) * (1 - easeRamp(t, 3.95, dur))
  const forward = easeRamp(t, 0.08, 0.76) * (1 - easeRamp(t, 3.3, 3.97))
  const inFront = easeRamp(t, 0.74, 1.24) * (1 - easeRamp(t, 2.82, 3.32))
  const prep = pulse(t, 0.86, 1.06, 1.24)

  // 4 claps spaced 0.40 s apart: hands clearly part (x = +-15.5) and meet palm-to-palm (x = +-7.1, gap 1.2 < 3, 0 overlap).
  let clapHit = 0
  let bounce = 0
  for (let i = 0; i < 4; i++) {
    const c0 = 1.22 + i * 0.4
    clapHit = Math.max(clapHit, easePulse(t, c0, c0 + 0.19, c0 + 0.38))
    bounce = Math.max(bounce, pulse(t, c0 + 0.13, c0 + 0.23, c0 + 0.39))
  }

  // Hand target in torso space: side clearance at x = +-38, apart at x = +-15.5, meeting at x = +-7.1, chest y ~ 15.5, z = 31.2.
  const sideClear = 3.5 * detach
  const apartShift = 22.5 * inFront // from +-38 inward to +-15.5
  const meetShift = 8.4 * clapHit * inFront // from +-15.5 inward to +-7.1 (1.2 unit gap between palms)
  out.armLOffX = -sideClear + apartShift + meetShift
  out.armROffX = sideClear - apartShift - meetShift
  // Lower hands slightly under the screen (arm box center at y = 32 - 7.5 - 9 = 15.5, box y in [7..24]) so eyes stay clear.
  out.armLOffY = -9.0 * forward + 1.4 * bounce
  out.armROffY = out.armLOffY
  out.armLOffZ = 31.2 * forward + 0.8 * clapHit * inFront
  out.armROffZ = out.armLOffZ

  // Subtle inward palm tilt only while clearly in front of the shell.
  out.armLY = 0.14 * clapHit * inFront
  out.armRY = -0.14 * clapHit * inFront

  out.torsoY = -1.2 * prep - 1.4 * clapHit + 1.9 * bounce
  out.lift = 0.005 * bounce
  out.torsoPitch = 0.06 * prep + 0.06 * clapHit - 0.04 * bounce
  out.torsoScaleY = -0.05 * clapHit + 0.03 * bounce
  out.torsoScaleX = 0.03 * clapHit

  out.antennaPitch = 0.22 * clapHit - 0.14 * bounce
  out.antennaRoll = 0.12 * Math.sin(t * 7.5) * inFront

  const faceEnv = windowSmooth(t, 0, dur, 0.24, 0.35)
  out.cheek = 0.78 * faceEnv
  out.smile = 0.82 * faceEnv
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
  const dur = 4.5
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // 1. Reach forward along sides clear of shell (0..0.76), slide inward over both eyes (0.74..1.32),
  // 2. Cover both eyes solidly (1.32..1.90, 0.58 s >= 0.4 s),
  // 3. ONE hand slides aside to peek (1.90..2.66), re-covers (2.66..3.12),
  // 4. Both hands fling wide open with a surprised happy face (3.12..3.74), return to sides (3.72..4.50).
  const detach = easeRamp(t, 0, 0.1) * (1 - easeRamp(t, 4.4, dur))
  const forward = easeRamp(t, 0.08, 0.76) * (1 - easeRamp(t, 3.72, 4.4))
  const bothIn = easeRamp(t, 0.74, 1.32) * (1 - easeRamp(t, 3.12, 3.72))
  // Single-hand slide aside for the peek: slides 19 units outward (from +-11 to +-30), uncovering exactly one eye.
  const onePeek = easeRamp(t, 1.84, 2.26) * (1 - easeRamp(t, 2.56, 2.98))
  const reveal = windowSmooth(t, 3.2, 4.12, 0.26, 0.36)
  const hidingBoth = bothIn * (1 - onePeek)
  const env = windowSmooth(t, 0, dur, 0.25, 0.38)

  // Eyes sit at (+-11, 29, 22.6); arm box center is (0, -7.5, 0) from shoulder (+-34.5, 32, 0).
  // At offset (+-23.5, +4.5, +31.6) the hand spans x in [+-4.5..+-17.5], y in [20.5..37.5], z in [23.6..39.6],
  // fully covering each eye in front of the screen without touching screen, shell, or the other hand.
  const sideClear = 3.5 * detach
  const baseIn = 27.0 * bothIn // moves from +-38 to +-11
  const peekOut = 19.0 * onePeek // slides peeking hand from +-11 out to +-30 (completely clear of eye [7..15])

  if (side > 0) {
    // Right hand peeks aside; left hand stays squarely over the left eye.
    out.armLOffX = -sideClear + baseIn
    out.armROffX = sideClear - baseIn + peekOut
    out.armRZ = 0.14 * onePeek + 0.72 * reveal
    out.armLZ = -0.72 * reveal
  } else {
    // Left hand peeks aside; right hand stays squarely over the right eye.
    out.armLOffX = -sideClear + baseIn - peekOut
    out.armROffX = sideClear - baseIn
    out.armLZ = -0.14 * onePeek - 0.72 * reveal
    out.armRZ = 0.72 * reveal
  }

  out.armLOffY = 4.5 * forward + 2.0 * reveal
  out.armROffY = 4.5 * forward + 2.0 * reveal
  out.armLOffZ = 31.6 * forward
  out.armROffZ = 31.6 * forward

  out.torsoPitch = 0.08 * hidingBoth - 0.06 * onePeek - 0.07 * reveal
  out.torsoRoll = side * (-0.05 * hidingBoth + 0.12 * onePeek)
  out.torsoYaw = side * 0.08 * onePeek
  out.torsoY = -1.1 * hidingBoth + 0.8 * onePeek + 1.5 * reveal
  out.lift = 0.008 * reveal
  out.torsoScaleY = -0.04 * hidingBoth + 0.05 * reveal

  out.antennaPitch = 0.14 * hidingBoth - 0.18 * onePeek - 0.22 * reveal
  out.antennaRoll = side * (0.16 * onePeek + 0.14 * Math.sin(t * 14) * reveal)

  // Shy blush while hiding & peeking; wide surprised happy face on the big open reveal!
  out.faceSuppress = Math.max(onePeek, reveal)
  out.blush = 0.9 * env
  out.lid = 0.16 * hidingBoth
  out.eyeScaleL = 1 + 0.16 * onePeek + 0.22 * reveal
  out.eyeScaleR = out.eyeScaleL
  out.smile = 0.2 * hidingBoth + 0.65 * onePeek + 0.92 * reveal
  out.cheek = 0.45 * onePeek + 0.75 * reveal
  out.mouthScaleY = 0.35 * reveal
}

function evalToeCircle(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.65
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // Shift and lean body back/aside onto the standing foot while extending the other foot far forward
  // (12..20+ units ahead of the shell) so its circling motion is plainly visible from across the room.
  const env = windowSmooth(t, 0, dur, 0.42, 0.48)
  const reach = easeRamp(t, 0.12, 0.82) * (1 - easeRamp(t, 2.86, 3.55))
  const circleEnv = windowSmooth(t, 0.62, 3.0, 0.34, 0.36)
  const theta = (t - 0.62) * 5.6 // ~2.1 clear circles out in front

  out.torsoZ = -5.5 * reach
  out.torsoX = -5.2 * side * reach
  out.torsoY = 2.4 * reach
  out.torsoPitch = -0.1 * reach
  out.torsoRoll = -0.14 * side * reach + 0.025 * Math.sin(theta) * circleEnv
  out.torsoYaw = 0.14 * side * env

  // Foot sits at z = 2 + fz; shell front is around z = 16.5 (due to torsoZ = -5.5 & slight lean back).
  // At fz = 23 + 6*sin(theta) (peaks at 29 -> foot origin at 31, foot front at 42), foot stands well out in front!
  const fx = (2.5 * side + 5.2 * Math.cos(theta) * side) * circleEnv
  const fy = 2.8 * reach + 0.9 * Math.sin(theta) * circleEnv
  const fz = 23.0 * reach + 6.0 * Math.sin(theta) * circleEnv
  const fpitch = 0.12 * Math.cos(theta) * circleEnv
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

  out.armLX = -0.2 * env
  out.armRX = -0.2 * env
  out.armLZ = -0.12 * env
  out.armRZ = 0.12 * env

  out.antennaPitch = 0.18 * env
  out.antennaRoll = 0.14 * side * Math.sin(theta - 0.5) * circleEnv

  // Eyes look down toward the circling foot with a shy blush.
  out.gazeY = -2.2 * env
  out.gazeX = 1.0 * side * env
  out.lid = 0.22 * env
  out.blush = 0.88 * env
  out.smile = 0.24 * env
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
  const dur = 4.35
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // 1. Swing arms forward past shell corners while keeping them safely above the floor (0..0.76),
  // 2. Rotate arms horizontal at the front corners BEFORE sliding inward so they never clip at 45 deg (0.74..0.98),
  // 3. Slide across chest one over the other (0.94..1.48), hold >1.2 s with chin up & head jerked away,
  // 4. Unfold outward (2.78..3.32), rotate upright (3.30..3.56), pull cleanly back to sides (3.54..4.35).
  const detach = easeRamp(t, 0, 0.1) * (1 - easeRamp(t, 4.25, dur))
  const forward = easeRamp(t, 0.08, 0.76) * (1 - easeRamp(t, 3.56, 4.25))
  const horiz = easeRamp(t, 0.74, 1.0) * (1 - easeRamp(t, 3.3, 3.56))
  const fold = easeRamp(t, 0.96, 1.5) * (1 - easeRamp(t, 2.76, 3.3))
  const puff = pulse(t, 0.5, 0.76, 1.1)
  const headAway = easeRamp(t, 0.96, 1.42) * (1 - easeRamp(t, 2.84, 3.42))
  const peekCheck = windowSmooth(t, 1.76, 2.54, 0.24, 0.22)
  const miniHmph = pulse(t, 2.48, 2.66, 2.96)

  // While upright during forward sweep, armR stays at y = 16 (bottom at 0 in torso = +8 above floor);
  // once rotated horizontal (half-height 6.5), it lowers to y = 6.8 [0.3..13.3] under armL at y = 20.6 [14.1..27.1].
  const sideClear = 3.5 * detach
  out.armLOffX = -sideClear + 27.5 * fold // -38 -> -10.5 (box x in [-11.5..+5.5])
  out.armROffX = sideClear - 27.5 * fold // +38 -> +10.5 (box x in [-5.5..+11.5])
  out.armLOffY = -11.4 * forward
  out.armROffY = -16.0 * forward - 9.2 * horiz
  out.armLOffZ = 31.4 * forward
  out.armROffZ = 31.4 * forward
  out.armLZ = (Math.PI / 2) * horiz
  out.armRZ = -(Math.PI / 2) * horiz

  // Chin up, head jerks away.
  out.torsoY = 1.0 * puff + 0.8 * headAway
  out.torsoPitch = -0.14 * headAway - 0.05 * miniHmph
  out.torsoYaw = side * (0.64 * headAway + 0.08 * miniHmph)
  out.torsoRoll = -side * (0.08 * headAway + 0.03 * miniHmph)

  out.antennaPitch = -0.22 * headAway - 0.12 * miniHmph
  out.antennaRoll = -0.2 * side * headAway

  // Suppress base smile so hmph stays genuinely sulky; one eye opens wide toward the visitor to check!
  out.faceSuppress = headAway
  out.gazeX = side * (1.2 * headAway - 3.8 * peekCheck)
  if (side > 0) {
    out.eyeScaleL = 1 + 0.24 * peekCheck
    out.eyeScaleR = 1 - 0.12 * peekCheck
  } else {
    out.eyeScaleR = 1 + 0.24 * peekCheck
    out.eyeScaleL = 1 - 0.12 * peekCheck
  }
  out.brow = 0.32 * headAway
  out.lid = 0.44 * headAway - 0.3 * peekCheck
  out.smile = -0.88 * headAway
  out.mouthScaleX = 0.1 * headAway
}

function evalKickPebble(t: number, side: 1 | -1, out: BuddyMovePose): void {
  const dur = 3.9
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // 1. Shift & lean torso aside/back onto standing foot as kicking foot swings back (0..0.95),
  // 2. Bold visible forward kick & follow-through far ahead of shell (0.85..2.05),
  // 3. Foot returns while head follows the imagined pebble rolling away (1.95..3.45), then settle.
  const env = windowSmooth(t, 0, dur, 0.42, 0.48)
  const stance = easeRamp(t, 0.08, 0.65) * (1 - easeRamp(t, 2.28, 2.9))
  const back = easePulse(t, 0.16, 0.62, 1.0)
  const kick = easePulse(t, 0.9, 1.66, 2.38)
  const watch = windowSmooth(t, 1.78, 3.5, 0.36, 0.48)
  const watchPan = smoother((t - 1.78) / 1.15) * watch
  const sigh = pulse(t, 2.58, 2.92, 3.48)

  // Torso leans back/aside during the kick so the shell front moves back (z ~ 16.5) while the kicking foot
  // reaches fz = +25.5 (foot origin z = 27.5, foot front z = 38.5: 11+ to 22+ units in front of the shell!).
  out.torsoZ = -5.5 * stance
  out.torsoX = -5.2 * side * stance
  out.torsoY = 2.2 * stance - 0.9 * sigh
  out.torsoPitch = -0.14 * kick + 0.16 * watch + 0.06 * sigh
  out.torsoRoll = -0.14 * side * stance + 0.06 * side * watch
  out.torsoYaw = 0.62 * side * watchPan

  const fz = -6.2 * back + 25.5 * kick
  const fy = 3.2 * back + 6.2 * kick
  const fpitch = 0.2 * back - 0.26 * kick
  if (side > 0) {
    out.footRZ = fz
    out.footRY = fy
    out.footRPitch = fpitch
  } else {
    out.footLZ = fz
    out.footLY = fy
    out.footLPitch = fpitch
  }

  // Arms counterbalance the kick, then hang slackly while watching the pebble roll away.
  out.armLX = 0.2 * env + (side > 0 ? 0.38 : -0.3) * kick
  out.armRX = 0.2 * env + (side > 0 ? -0.3 : 0.38) * kick
  out.armLZ = -0.16 * stance
  out.armRZ = 0.16 * stance

  out.antennaPitch = 0.26 * env - 0.18 * kick + 0.14 * sigh
  out.antennaRoll = 0.16 * side * watchPan

  out.faceSuppress = env
  out.gazeY = -1.8 * env + 0.8 * watch
  out.gazeX = 2.4 * side * watchPan
  out.brow = -0.26 * env
  out.lid = 0.26 * env + 0.16 * sigh
  out.smile = -0.74 * env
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
  const dur = 3.45
  resetMovePose(out)
  if (t <= 0 || t >= dur) return

  // 1. Two-step inhale build-up (head back in two jerks, eyes squeeze, mouth opens, NO smile),
  // 2. Sneeze jolt (eyes shut tight, head & body snap forward, both feet leave the ground a little),
  // 3. Dazed wide eyes, then wet-dog shake with arms and antenna flapping.
  const inhale1 = pulse(t, 0.04, 0.34, 0.58)
  const inhale2 = pulse(t, 0.5, 0.92, 1.16)
  const jolt = pulse(t, 1.06, 1.28, 1.66)
  const joltHop = pulse(t, 1.12, 1.32, 1.56)
  const daze = windowSmooth(t, 1.6, 2.22, 0.18, 0.2)
  const shakeEnv = windowSmooth(t, 2.12, 3.35, 0.2, 0.42)
  const shakeWave = Math.sin((t - 2.12) * 21) * shakeEnv
  const shakeLag = Math.sin((t - 2.12) * 21 - 0.55) * shakeEnv
  const faceEnv = windowSmooth(t, 0, dur, 0.18, 0.32)

  // Suppress base feeling smile/cheeks/lids throughout so PIP never grins while sneezing.
  out.faceSuppress = faceEnv

  out.torsoPitch = -0.15 * inhale1 - 0.25 * inhale2 + 0.28 * jolt - 0.04 * daze
  out.torsoX = side * 1.6 * shakeWave
  out.torsoY = 1.3 * inhale1 + 2.3 * inhale2 - 1.7 * jolt
  out.torsoZ = -0.9 * inhale2 + 3.0 * jolt
  out.torsoScaleY = 0.05 * inhale1 + 0.07 * inhale2 - 0.1 * jolt
  out.torsoScaleX = -0.04 * inhale2 + 0.05 * jolt
  out.torsoScaleZ = out.torsoScaleX
  out.torsoRoll = side * (0.07 * daze + 0.11 * shakeWave)
  out.torsoYaw = side * (0.36 * shakeWave)

  // Both feet leave the ground a little on the sneeze jolt!
  out.lift = 0.015 * joltHop
  out.footLY = 1.8 * joltHop
  out.footRY = 1.8 * joltHop

  // Arms draw up on inhale, fling back/out on sneeze, then flap visibly during the wet-dog shake.
  out.armLX = -0.45 * inhale1 - 0.85 * inhale2 + 0.6 * jolt + 0.36 * shakeLag
  out.armRX = -0.45 * inhale1 - 0.85 * inhale2 + 0.6 * jolt - 0.36 * shakeLag
  out.armLZ = -0.22 * inhale2 - 0.42 * jolt - 0.52 * shakeEnv + 0.3 * shakeLag
  out.armRZ = 0.22 * inhale2 + 0.42 * jolt + 0.52 * shakeEnv + 0.3 * shakeLag

  // Antenna pulls back, whips forward on the sneeze, and flaps vigorously during the shake.
  out.antennaPitch = -0.18 * inhale1 - 0.34 * inhale2 + 0.46 * jolt + 0.16 * Math.abs(shakeLag)
  out.antennaRoll = side * (0.4 * shakeLag)

  // Build-up: eyes squeeze & mouth opens (not smiling); jolt: eyes shut tight; after: dazed wide eyes.
  const buildAmt = Math.max(inhale1, inhale2)
  out.lid = 0.42 * inhale1 + 0.56 * inhale2
  out.brow = 0.18 * inhale1 + 0.26 * inhale2 - 0.1 * daze
  out.eyeOpen = Math.max(0.05, 1 - 0.45 * inhale1 - 0.66 * inhale2 - 0.95 * jolt - 0.32 * shakeEnv)
  out.eyeScaleL = 1 + 0.26 * daze
  out.eyeScaleR = out.eyeScaleL
  out.mouthScaleY = 0.45 * inhale1 + 0.72 * inhale2 - 0.35 * jolt + 0.34 * daze
  out.mouthScaleX = -0.16 * inhale1 - 0.24 * inhale2 + 0.18 * jolt - 0.32 * daze
  out.smile = -0.18 * buildAmt - 0.38 * jolt - 0.08 * daze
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
    duration: 4.05,
    feelings: { happy: 1.0, excited: 0.6 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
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
    duration: 4.5,
    feelings: { shy: 1.0, happy: 0.35 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: true,
    pose: evalPeekaboo,
  },
  toe_circle: {
    id: 'toe_circle',
    duration: 3.65,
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
    duration: 4.35,
    feelings: { sulky: 1.0 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalHmph,
  },
  kick_pebble: {
    id: 'kick_pebble',
    duration: 3.9,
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
    duration: 3.45,
    feelings: { happy: 0.5, shy: 0.6, sulky: 0.55, sad: 0.55, sleepy: 0.55 },
    needsSpace: false,
    needsHeadroom: false,
    dockSafe: false,
    upbeat: false,
    pose: evalSneeze,
  },
}

export type BuddyMoveCueKind =
  | 'twirl_whirl'
  | 'twirl_settle'
  | 'wiggle_a'
  | 'wiggle_b'
  | 'clap'
  | 'hum_a'
  | 'hum_b'
  | 'flip_wind'
  | 'flip_up'
  | 'flip_land'
  | 'flip_tada'
  | 'jack_up'
  | 'jack_down'
  | 'servo_a'
  | 'servo_b'
  | 'servo_c'
  | 'fanfare_1'
  | 'fanfare_2'
  | 'peek_hush'
  | 'peek_spy'
  | 'peek_boo'
  | 'toe_swirl_a'
  | 'toe_swirl_b'
  | 'stomp'
  | 'hmph'
  | 'hmph_small'
  | 'pebble_kick'
  | 'pebble_1'
  | 'pebble_2'
  | 'pebble_3'
  | 'pebble_4'
  | 'slump_down'
  | 'slump_sigh'
  | 'slump_up'
  | 'stretch_up'
  | 'stretch_yawn'
  | 'stretch_sigh'
  | 'look_a'
  | 'look_b'
  | 'scratch_tick'
  | 'scratch_hmm'
  | 'sniff_1'
  | 'sniff_2'
  | 'achoo'
  | 'sneeze_shake'

export interface BuddyMoveCue {
  /** Seconds from the move's start when this sound cue lands on the animation beat. */
  at: number
  cue: BuddyMoveCueKind
}

/**
 * Sound beat timestamps (seconds from move start) aligned with each evaluator above.
 * Typed over every BuddyMoveId so a newly added move cannot be forgotten.
 */
export const BUDDY_MOVE_CUES: Readonly<Record<BuddyMoveId, readonly BuddyMoveCue[]>> = {
  twirl: [
    { at: 0.34, cue: 'twirl_whirl' },
    { at: 1.54, cue: 'twirl_settle' },
  ],
  wiggle: [
    { at: 0.38, cue: 'wiggle_a' },
    { at: 0.72, cue: 'wiggle_b' },
    { at: 1.06, cue: 'wiggle_a' },
    { at: 1.40, cue: 'wiggle_b' },
    { at: 1.74, cue: 'wiggle_a' },
  ],
  clap: [
    { at: 1.41, cue: 'clap' },
    { at: 1.81, cue: 'clap' },
    { at: 2.21, cue: 'clap' },
    { at: 2.61, cue: 'clap' },
  ],
  hum: [
    { at: 0.34, cue: 'hum_a' },
    { at: 1.56, cue: 'hum_b' },
  ],
  backflip: [
    { at: 0.12, cue: 'flip_wind' },
    { at: 0.48, cue: 'flip_up' },
    { at: 1.58, cue: 'flip_land' },
    { at: 1.88, cue: 'flip_tada' },
  ],
  jumping_jacks: [
    { at: 0.30, cue: 'jack_up' },
    { at: 0.84, cue: 'jack_down' },
    { at: 1.18, cue: 'jack_up' },
    { at: 1.72, cue: 'jack_down' },
    { at: 2.06, cue: 'jack_up' },
    { at: 2.60, cue: 'jack_down' },
  ],
  robot_dance: [
    { at: 0.20, cue: 'servo_a' },
    { at: 0.70, cue: 'servo_b' },
    { at: 1.20, cue: 'servo_c' },
    { at: 1.70, cue: 'servo_b' },
    { at: 2.20, cue: 'servo_a' },
    { at: 2.70, cue: 'servo_c' },
  ],
  victory: [
    { at: 0.42, cue: 'fanfare_1' },
    { at: 1.24, cue: 'fanfare_2' },
  ],
  peekaboo: [
    { at: 1.18, cue: 'peek_hush' },
    { at: 2.02, cue: 'peek_spy' },
    { at: 3.24, cue: 'peek_boo' },
  ],
  toe_circle: [
    { at: 0.85, cue: 'toe_swirl_a' },
    { at: 1.97, cue: 'toe_swirl_b' },
  ],
  stomp: [
    { at: 0.78, cue: 'stomp' },
    { at: 1.50, cue: 'stomp' },
    { at: 2.22, cue: 'stomp' },
  ],
  hmph: [
    { at: 1.08, cue: 'hmph' },
    { at: 2.54, cue: 'hmph_small' },
  ],
  kick_pebble: [
    { at: 1.22, cue: 'pebble_kick' },
    { at: 1.54, cue: 'pebble_1' },
    { at: 1.92, cue: 'pebble_2' },
    { at: 2.22, cue: 'pebble_3' },
    { at: 2.46, cue: 'pebble_4' },
  ],
  slump: [
    { at: 0.42, cue: 'slump_down' },
    { at: 1.68, cue: 'slump_sigh' },
    { at: 2.65, cue: 'slump_up' },
  ],
  big_stretch: [
    { at: 0.42, cue: 'stretch_up' },
    { at: 1.36, cue: 'stretch_yawn' },
    { at: 2.34, cue: 'stretch_sigh' },
  ],
  look_out: [
    { at: 0.90, cue: 'look_a' },
    { at: 2.05, cue: 'look_b' },
  ],
  scratch_head: [
    { at: 0.66, cue: 'scratch_tick' },
    { at: 1.02, cue: 'scratch_tick' },
    { at: 1.38, cue: 'scratch_tick' },
    { at: 1.82, cue: 'scratch_hmm' },
  ],
  sneeze: [
    { at: 0.18, cue: 'sniff_1' },
    { at: 0.66, cue: 'sniff_2' },
    { at: 1.14, cue: 'achoo' },
    { at: 2.24, cue: 'sneeze_shake' },
  ],
}

const moveWeightScratch = new Float64Array(BUDDY_MOVE_IDS.length)

/**
 * Picks a move weighted by the current feelings distribution, skipping moves in `recent`
 * and moves that do not fit where PIP stands. Those `fitting` what it stands at come more often.
 */
export function pickFeelingMove(
  probs: Readonly<Record<Pip3DEmotionId, number>>,
  recent: readonly BuddyMoveId[],
  canRun: (spec: BuddyMoveSpec) => boolean,
  rand: () => number,
  options?: { upbeatOnly?: boolean; bondStage?: BondStageIndex; fitting?: readonly BuddyMoveId[] },
): BuddyMoveId | null {
  const upbeatOnly = options?.upbeatOnly ?? false
  const bondStage = options?.bondStage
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
    // Friendship nudges polite vs silly moves only on top of what the current feeling already allows.
    if (bondStage !== undefined && score > 0) {
      score *= bondMoveMultiplier(id, bondStage)
    }
    if (options?.fitting?.includes(id)) score *= FITTING_MOVE_WEIGHT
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
