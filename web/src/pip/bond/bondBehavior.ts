import type { Feelings } from '../feelings/feelingsModel'
import type { BuddyMoveId } from '../../scene/buddyMoves'
import type { BondStageIndex } from './bondModel.ts'

/**
 * Maps PIP's friendship stage (1..5) onto subtle 3D room behavior multipliers.
 * Noticeable between stage 1 (Stranger) and stage 5 (Best Friend), subtle between
 * neighbours; feelings always win when PIP is sulky, sad, or sleepy.
 */

export interface BondBehaviorTuning {
  /** Stop closeness weight shift along the visitor-facing axis (-0.55..+0.95; 0 at stage 3). */
  readonly closenessBias: number
  /** Odds of glancing warmly toward the visitor when pausing at a stop (0.15..0.74). */
  readonly visitorLookChance: number
  /** Multiplier on idle pause before stepping out / approaching (1.35..0.72; 1.0 at stage 3). */
  readonly approachDelayScale: number
  /** Odds a friendly pat/click triggers a playful upbeat move instead of a simple hop (0.25..0.75). */
  readonly patMoveChance: number
  /** Scale on pat hop height (0.78..1.24; 1.0 at stage 3). */
  readonly patHopScale: number
  /** Seconds PIP lingers facing the visitor after a pat (2.4..4.0; 3.0 at stage 3). */
  readonly patAttentionSec: number
}

const STAGE_TUNING: Readonly<Record<BondStageIndex, BondBehaviorTuning>> = {
  1: {
    closenessBias: -0.55,
    visitorLookChance: 0.15,
    approachDelayScale: 1.35,
    patMoveChance: 0.25,
    patHopScale: 0.78,
    patAttentionSec: 2.4,
  },
  2: {
    closenessBias: -0.25,
    visitorLookChance: 0.28,
    approachDelayScale: 1.18,
    patMoveChance: 0.38,
    patHopScale: 0.88,
    patAttentionSec: 2.7,
  },
  3: {
    closenessBias: 0,
    visitorLookChance: 0.42,
    approachDelayScale: 1.0,
    patMoveChance: 0.5,
    patHopScale: 1.0,
    patAttentionSec: 3.0,
  },
  4: {
    closenessBias: 0.45,
    visitorLookChance: 0.58,
    approachDelayScale: 0.85,
    patMoveChance: 0.62,
    patHopScale: 1.12,
    patAttentionSec: 3.5,
  },
  5: {
    closenessBias: 0.95,
    visitorLookChance: 0.74,
    approachDelayScale: 0.72,
    patMoveChance: 0.75,
    patHopScale: 1.24,
    patAttentionSec: 4.0,
  },
}

/** Polite/reserved moves favoured with newer visitors; silly/show-off moves favoured with close/best friends. */
const POLITE_MOVES: ReadonlySet<BuddyMoveId> = new Set([
  'look_out',
  'scratch_head',
  'hum',
  'toe_circle',
  'big_stretch',
  'sneeze',
  'clap',
])

const SILLY_MOVES: ReadonlySet<BuddyMoveId> = new Set([
  'backflip',
  'robot_dance',
  'wiggle',
  'jumping_jacks',
  'peekaboo',
  'twirl',
  'victory',
])

const POLITE_MULT: Readonly<Record<BondStageIndex, number>> = {
  1: 1.65,
  2: 1.3,
  3: 1.0,
  4: 0.8,
  5: 0.6,
}

const SILLY_MULT: Readonly<Record<BondStageIndex, number>> = {
  1: 0.25,
  2: 0.55,
  3: 1.0,
  4: 1.35,
  5: 1.9,
}

/** True when negative or sleepy feelings should override warm friendship eagerness. */
export function feelingsOverrideBond(feelings: Feelings | null | undefined): boolean {
  if (!feelings) return false
  if (feelings.top === 'sulky' || feelings.top === 'sad' || feelings.top === 'sleepy') return true
  if ((feelings.p.sulky ?? 0) >= 0.35 || (feelings.p.sad ?? 0) >= 0.35 || (feelings.p.sleepy ?? 0) >= 0.45) return true
  return false
}

/** Returns effective 3D behavior tuning for `stage`, damped whenever feelings take precedence. */
export function bondBehaviorFor(stage: BondStageIndex, feelings?: Feelings | null): BondBehaviorTuning {
  const base = STAGE_TUNING[stage] ?? STAGE_TUNING[3]
  if (!feelingsOverrideBond(feelings)) return base
  // Feelings always win: a sulky, sad, or sleepy PIP does not eagerly crowd or show off for a best friend.
  return {
    closenessBias: Math.min(0, base.closenessBias),
    visitorLookChance: 0,
    approachDelayScale: Math.max(1.0, base.approachDelayScale),
    patMoveChance: Math.min(0.25, base.patMoveChance),
    patHopScale: Math.min(0.85, base.patHopScale),
    patAttentionSec: Math.min(2.6, base.patAttentionSec),
  }
}

/**
 * Stage multiplier for spontaneous move selection.
 * Negative feeling moves (stomp, hmph, kick_pebble, slump) are untouched (1.0) so feelings always win.
 */
export function bondMoveMultiplier(moveId: BuddyMoveId, stage: BondStageIndex): number {
  if (POLITE_MOVES.has(moveId)) return POLITE_MULT[stage] ?? 1
  if (SILLY_MOVES.has(moveId)) return SILLY_MULT[stage] ?? 1
  return 1
}
