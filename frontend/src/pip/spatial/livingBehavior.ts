import type { PipActionArmId, PipAnimationId } from '../types'
import type { SpatialAnchorId } from './terminalEnvironment'

export interface LivingDecision {
  anchor: SpatialAnchorId
  animation: PipAnimationId
  urgent: boolean
  reason: string
}

const DESKTOP_EXPLORE_ANCHORS: readonly SpatialAnchorId[] = [
  'top_left',
  'top_center',
  'top_right',
  'title_peek',
  'left_mid',
  'right_mid',
  'footer_left',
  'footer_right',
  'bottom_left',
  'bottom_right',
  'behind_edge',
]

const COMPACT_SAFE_ANCHORS: readonly SpatialAnchorId[] = [
  'top_left',
  'top_center',
  'top_right',
  'bottom_left',
  'bottom_right',
]

/**
 * Phase 5 & 8: Bridges Contextual LinUCB action arms to natural living spatial behaviors.
 *
 * Clear separation of responsibilities:
 * - Hard UI safety invariants (typing quietness, compact screen bounds, anti-repetition)
 *   are enforced here BEFORE locomotion.
 * - Contextual LinUCB selects behavioral intent (`arm`) from real context & feedback.
 * - Movement engine handles pathfinding & physics to reach the chosen anchor.
 */
export class PipLivingBehaviorPlanner {
  private lastAnchor: SpatialAnchorId = 'top_right'
  private lastAnimation: PipAnimationId = 'sitting'
  private stepCursor = 0

  planFromBanditArm(params: {
    arm: PipActionArmId
    isCompact: boolean
    isUserTyping: boolean
    idleSec: number
    currentAnchor: SpatialAnchorId
  }): LivingDecision {
    const { arm, isCompact, isUserTyping, idleSec, currentAnchor } = params
    this.stepCursor = (this.stepCursor + 1) % 1000

    // Hard UI invariant: while user is actively typing, stay quiet & out of the way
    if (isUserTyping) {
      const quietAnims: PipAnimationId[] = ['sitting', 'breathing', 'idle', 'cursor_tracking']
      const anim = this.pickNonRepeating(quietAnims, this.lastAnimation)
      this.lastAnimation = anim
      return {
        anchor: currentAnchor,
        animation: anim,
        urgent: false,
        reason: 'typing_quiet_guard',
      }
    }

    // Long idle -> cozy nap in a Terminal corner
    if (idleSec >= 45 || arm === 'rest_nap') {
      const restAnchor: SpatialAnchorId = this.stepCursor % 2 === 0 ? 'bottom_right' : 'bottom_left'
      this.lastAnchor = restAnchor
      this.lastAnimation = 'sleep'
      return {
        anchor: restAnchor,
        animation: idleSec >= 45 ? 'sleep' : 'yawn',
        urgent: false,
        reason: 'corner_rest',
      }
    }

    const pool = isCompact ? COMPACT_SAFE_ANCHORS : DESKTOP_EXPLORE_ANCHORS

    if (arm === 'quiet_observe') {
      const perch: SpatialAnchorId = this.pickNonRepeating(
        isCompact ? ['top_right', 'top_left', 'bottom_right'] : ['top_right', 'top_center', 'bottom_right', 'behind_edge'],
        this.lastAnchor,
      )
      const anim = this.pickNonRepeating<PipAnimationId>(['sitting', 'breathing', 'idle', 'head_tilt'], this.lastAnimation)
      this.lastAnchor = perch
      this.lastAnimation = anim
      return { anchor: perch, animation: anim, urgent: false, reason: 'linucb_quiet_observe' }
    }

    if (arm === 'curious_react') {
      const perch: SpatialAnchorId = this.pickNonRepeating(
        isCompact ? ['top_center', 'top_left'] : ['title_peek', 'behind_edge', 'left_mid', 'right_mid', 'top_center'],
        this.lastAnchor,
      )
      const anim = this.pickNonRepeating<PipAnimationId>(['peek', 'curious', 'head_tilt', 'hanging'], this.lastAnimation)
      this.lastAnchor = perch
      this.lastAnimation = anim
      return { anchor: perch, animation: anim, urgent: false, reason: 'linucb_curious_react' }
    }

    if (arm === 'playful_cheer') {
      const perch: SpatialAnchorId = this.pickNonRepeating(
        isCompact ? ['top_center', 'top_right'] : ['top_center', 'top_left', 'footer_right', 'bottom_left'],
        this.lastAnchor,
      )
      const anim = this.pickNonRepeating<PipAnimationId>(['bounce', 'happy', 'dance', 'jump'], this.lastAnimation)
      this.lastAnchor = perch
      this.lastAnimation = anim
      return { anchor: perch, animation: anim, urgent: false, reason: 'linucb_playful_cheer' }
    }

    if (arm === 'assist_suggest') {
      const perch: SpatialAnchorId = isCompact ? 'top_right' : 'input_edge'
      const anim = this.pickNonRepeating<PipAnimationId>(['curious', 'sitting', 'thinking'], this.lastAnimation)
      this.lastAnchor = perch
      this.lastAnimation = anim
      return { anchor: perch, animation: anim, urgent: false, reason: 'linucb_assist_suggest' }
    }

    // scan_focus -> explore Terminal edges
    const exploreAnchor = this.pickNonRepeating(pool, this.lastAnchor)
    const exploreAnim = this.pickNonRepeating<PipAnimationId>(['scanning', 'curious', 'sitting'], this.lastAnimation)
    this.lastAnchor = exploreAnchor
    this.lastAnimation = exploreAnim
    return { anchor: exploreAnchor, animation: exploreAnim, urgent: false, reason: 'linucb_scan_focus' }
  }

  private pickNonRepeating<T>(items: readonly T[], previous: T): T {
    const filtered = items.filter(i => i !== previous)
    const source = filtered.length > 0 ? filtered : items
    return source[this.stepCursor % source.length]
  }
}
