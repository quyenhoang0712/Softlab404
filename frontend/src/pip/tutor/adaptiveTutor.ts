import {
  addOuterProductInPlace,
  addScaledVectorInPlace,
  createIdentityMatrix,
  createZeroVector,
  dot,
  invertMatrix,
  matVecMul,
} from '../ml/linearAlgebra'

const TEACHING_ACTIONS = [
  'do_not_disturb',
  'short_hint',
  'syntax_explain',
  'show_example',
  'step_by_step',
  'suggest_practice',
] as const

export type TeachingActionId = (typeof TEACHING_ACTIONS)[number]

export interface TeachingContextInput {
  skillMastery: number        // BKT P(L_t) for active skill [0, 1]
  overallMastery: number      // BKT mean mastery [0, 1]
  recentErrorRate: number     // recent command error ratio [0, 1]
  interactionRate: number     // normalized interaction rate [0, 1]
  idleRatio: number           // normalized idle ratio [0, 1]
  explicitHelpAsked: number   // 1 if user ran pip ask/explain/tutor else 0
  independentRatio: number    // ratio of independent successes [0, 1]
}

export interface TeachingDecision {
  action: TeachingActionId
  scaffoldingFaded: boolean
  scores: { action: TeachingActionId; ucb: number; expected: number; pulls: number }[]
  contextVector: number[]
}

interface TeachingArm {
  A: number[][]
  b: number[]
  pulls: number
  rewardSum: number
}

const DIM = 8
const ALPHA = 0.55
const LAMBDA = 1.0

function makeArms(): Record<TeachingActionId, TeachingArm> {
  const arms = {} as Record<TeachingActionId, TeachingArm>
  for (const act of TEACHING_ACTIONS) {
    arms[act] = {
      A: createIdentityMatrix(DIM, LAMBDA),
      b: createZeroVector(DIM),
      pulls: 0,
      rewardSum: 0,
    }
  }
  return arms
}

/**
 * Phase 6: Adaptive Teaching Engine powered by Disjoint LinUCB.
 *
 * - Personalizes teaching style across 6 pedagogical actions.
 * - Automatically fades guidance (prefers `do_not_disturb` / `short_hint`) for
 *   skills the user has already mastered according to BKT (P(L) >= 0.80).
 * - NEVER automatically penalizes ignored suggestions as negative feedback.
 */
export class AdaptiveTeachingEngine {
  private arms: Record<TeachingActionId, TeachingArm> = makeArms()
  private sampleCount = 0
  private lastAction: TeachingActionId = 'short_hint'
  private lastContext: number[] = createZeroVector(DIM)

  extractVector(ctx: TeachingContextInput): number[] {
    const clamp = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0))
    return [
      clamp(ctx.skillMastery),
      clamp(ctx.overallMastery),
      clamp(ctx.recentErrorRate),
      clamp(ctx.interactionRate),
      clamp(ctx.idleRatio),
      0, // Was 'in a lesson', which PIP no longer has: what visitors' browsers saved counts on eight places.
      clamp(ctx.explicitHelpAsked),
      clamp(ctx.independentRatio),
    ]
  }

  selectAction(ctx: TeachingContextInput): TeachingDecision {
    const x = this.extractVector(ctx)
    this.lastContext = x

    // Scaffolding fade-out: when user has mastered this skill & did NOT ask explicitly,
    // stay unobtrusive (do_not_disturb) unless an error just occurred.
    if (ctx.skillMastery >= 0.8 && ctx.explicitHelpAsked === 0 && ctx.recentErrorRate < 0.25) {
      this.lastAction = 'do_not_disturb'
      return {
        action: 'do_not_disturb',
        scaffoldingFaded: true,
        scores: this.scoreAll(x),
        contextVector: x,
      }
    }

    const scores = this.scoreAll(x)
    // Filter out do_not_disturb if user explicitly asked for help
    const eligible =
      ctx.explicitHelpAsked > 0
        ? scores.filter(s => s.action !== 'do_not_disturb')
        : scores

    let best = eligible[0]
    for (let i = 1; i < eligible.length; i++) {
      if (eligible[i].ucb > best.ucb + 1e-9) best = eligible[i]
    }

    this.lastAction = best.action
    return {
      action: best.action,
      scaffoldingFaded: false,
      scores,
      contextVector: x,
    }
  }

  /**
   * Updates LinUCB parameters ONLY on real explicit feedback or verified
   * independent task completion. Never called on passive ignore!
   */
  recordOutcome(reward: number, actionOverride?: TeachingActionId): void {
    const r = Math.max(-1, Math.min(1, reward))
    const act = actionOverride ?? this.lastAction
    const arm = this.arms[act]
    addOuterProductInPlace(arm.A, this.lastContext)
    addScaledVectorInPlace(arm.b, this.lastContext, r)
    arm.pulls += 1
    arm.rewardSum += r
    this.sampleCount += 1
  }

  getStats() {
    const perAction = {} as Record<TeachingActionId, { pulls: number; meanReward: number }>
    for (const act of TEACHING_ACTIONS) {
      const a = this.arms[act]
      perAction[act] = {
        pulls: a.pulls,
        meanReward: a.pulls > 0 ? Number((a.rewardSum / a.pulls).toFixed(4)) : 0,
      }
    }
    return {
      sampleCount: this.sampleCount,
      lastAction: this.lastAction,
      perAction,
    }
  }

  reset(): void {
    this.arms = makeArms()
    this.sampleCount = 0
    this.lastAction = 'short_hint'
    this.lastContext = createZeroVector(DIM)
  }

  exportState() {
    return {
      arms: structuredClone(this.arms),
      sampleCount: this.sampleCount,
      lastAction: this.lastAction,
    }
  }

  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const data = raw as { arms?: Record<TeachingActionId, TeachingArm>; sampleCount?: number; lastAction?: TeachingActionId }
    if (!data.arms) return false
    for (const act of TEACHING_ACTIONS) {
      if (!data.arms[act] || !Array.isArray(data.arms[act].A) || data.arms[act].A.length !== DIM) {
        return false
      }
    }
    this.arms = structuredClone(data.arms)
    this.sampleCount = typeof data.sampleCount === 'number' ? data.sampleCount : 0
    this.lastAction = data.lastAction ?? 'short_hint'
    return true
  }

  private scoreAll(x: readonly number[]) {
    return TEACHING_ACTIONS.map(action => {
      const arm = this.arms[action]
      const aInv = invertMatrix(arm.A)
      const theta = matVecMul(aInv, arm.b)
      const expected = dot(theta, x)
      const aInvX = matVecMul(aInv, x)
      const bonus = ALPHA * Math.sqrt(Math.max(0, dot(x, aInvX)))
      return {
        action,
        expected: Number(expected.toFixed(4)),
        ucb: Number((expected + bonus).toFixed(4)),
        pulls: arm.pulls,
      }
    })
  }
}
