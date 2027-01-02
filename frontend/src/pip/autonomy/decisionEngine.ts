import type { PipActionArmId, PipAnimationId, PipArmScore } from '../types'
import type { SpatialAnchorId } from '../spatial/terminalEnvironment'
import type { PipExpressionId } from '../animation/expressions'
import { moodToDefaultExpression, type Pip3DEmotionId, type PipMoodId, type PipMoodState } from './emotionEngine'
import type { PipInternalState } from './internalState'
import { MAX_DECISION_LOG } from './memory'
import { pickFeelingMove, type BuddyMoveId, type BuddyMoveSpec } from '../body/buddyMoves'

/** How many recently chosen autonomous 2D movements are excluded so idle variety never feels repetitive. */
export const RECENT_2D_MOVES_LIMIT = 4

/** Goals the moment itself calls for: nothing is tried out while the visitor works or is stuck. */
const RULE_LED_GOALS: ReadonlySet<AutonomousGoalId> = new Set(['avoid_interruption', 'assist_user'])
/** How far below the most useful goal another may be and still be worth trying. */
const SENSIBLE_GAP = 0.45
/** Away for longer than this, the visitor sees nothing of what PIP tries. */
const AWAY_SEC = 60
/** Scores this close say nothing yet: the more useful goal goes first. */
const SCORE_TIE = 0.01

/** Number of calm observe_user cycles between autonomous 2D idle movements so they stay unobtrusive. */
const IDLE_MOVE_CADENCE = 4

const REST_MOVE_IDS: ReadonlySet<BuddyMoveId> = new Set(['big_stretch', 'slump', 'hum'])
const EXPLORE_MOVE_IDS: ReadonlySet<BuddyMoveId> = new Set([
  'look_out',
  'scratch_head',
  'kick_pebble',
  'toe_circle',
  'sneeze',
  'hum',
  'peekaboo',
])
const SOCIAL_MOVE_IDS: ReadonlySet<BuddyMoveId> = new Set([
  'clap',
  'wiggle',
  'twirl',
  'peekaboo',
  'hmph',
  'toe_circle',
  'look_out',
  'scratch_head',
])

function feelingProbsFromMood(moodState?: PipMoodState): Readonly<Record<Pip3DEmotionId, number>> | null {
  if (!moodState) return null
  if (moodState.feelings?.p) return moodState.feelings.p
  if (moodState.emotion3d?.emotion) {
    const out: Record<Pip3DEmotionId, number> = {
      happy: 0,
      sad: 0,
      sulky: 0,
      excited: 0,
      shy: 0,
      sleepy: 0,
    }
    out[moodState.emotion3d.emotion] = 1
    return out
  }
  switch (moodState.mood) {
    case 'happy':
      return { happy: 0.72, excited: 0.28, shy: 0, sulky: 0, sad: 0, sleepy: 0 }
    case 'curious':
      return { happy: 0.6, shy: 0.4, excited: 0, sulky: 0, sad: 0, sleepy: 0 }
    case 'bored':
      return { sulky: 0.5, sad: 0.5, happy: 0, excited: 0, shy: 0, sleepy: 0 }
    case 'tired':
      return { sleepy: 1, happy: 0, excited: 0, shy: 0, sulky: 0, sad: 0 }
  }
}

export const AUTONOMOUS_GOALS = [
  'observe_user',
  'explore_terminal',
  'assist_user',
  'teach_commands',
  'play',
  'social_interaction',
  'rest',
  'sleep',
  'return_home',
  'avoid_interruption',
] as const

export type AutonomousGoalId = (typeof AUTONOMOUS_GOALS)[number]

export type UserCognitiveState = 'focused' | 'struggling' | 'needs_help' | 'available'

export interface DecisionEngineAblationConfig {
  useUtilityAI?: boolean
  useLinUCB?: boolean
  useCooldowns?: boolean
  useBKT?: boolean
  /** Optional RNG override for deterministic testing of autonomous movement variety. */
  rand?: () => number
}

export function classifyUserCognitiveState(p: PerceptionState): UserCognitiveState {
  if (p.isUserTyping) return 'focused'
  if (p.recentErrorCount >= 2 || (p.recentErrorCount >= 1 && p.idleSec >= 6)) {
    return 'needs_help'
  }
  if (p.recentErrorCount >= 1) {
    return 'struggling'
  }
  if (p.isUserReading) return 'focused'
  return 'available'
}

export interface PerceptionState {
  nowMs: number
  pointerNearPip: boolean
  isUserTyping: boolean
  isUserReading: boolean
  idleSec: number
  recentErrorCount: number
  recentSuccessCount: number
  roomOnline: boolean
  isCompactViewport: boolean
  currentAnchor: SpatialAnchorId
  bktOverallMastery: number
}

export interface GoalCandidateEvaluation {
  goal: AutonomousGoalId
  eligible: boolean
  blockedReason?: string
  baseUtility: number
  /** LinUCB's score for its kind of action at this moment. */
  ucb: number
  cost: number
  finalUtility: number
  priority: number
  cooldownRemainingSec: number
  interruptible: boolean
}

export interface ActiveActionPlan {
  goal: AutonomousGoalId
  targetAnchor: SpatialAnchorId
  animation: PipAnimationId
  expression: PipExpressionId
  linkedBanditArm: PipActionArmId
  completionCondition: string
  interruptible: boolean
}

export interface AutonomousDecisionRecord {
  timestamp: number
  userState: UserCognitiveState
  mood?: PipMoodId
  perception: PerceptionState
  internalState: PipInternalState
  candidates: GoalCandidateEvaluation[]
  chosenGoal: AutonomousGoalId
  plan: ActiveActionPlan
  reason: string
  /** Whether the moment left no choice, or LinUCB chose among the sensible goals. */
  chosenBy: 'rules' | 'linucb'
  actualReward?: number
}

interface GoalDefinition {
  id: AutonomousGoalId
  priority: number
  cost: number
  cooldownSec: number
  interruptible: boolean
  linkedArm: PipActionArmId
  completionCondition: string
}

const GOAL_DEFINITIONS: Record<AutonomousGoalId, GoalDefinition> = {
  avoid_interruption: {
    id: 'avoid_interruption',
    priority: 10,
    cost: 0.02,
    cooldownSec: 4,
    interruptible: true,
    linkedArm: 'quiet_observe',
    completionCondition: 'User pauses typing for > 4.5s',
  },
  assist_user: {
    id: 'assist_user',
    priority: 9,
    cost: 0.06,
    cooldownSec: 6,
    interruptible: true,
    linkedArm: 'assist_suggest',
    completionCondition: 'Guidance delivered near relevant UI landmark',
  },
  teach_commands: {
    id: 'teach_commands',
    priority: 7,
    cost: 0.18,
    cooldownSec: 28,
    interruptible: true,
    linkedArm: 'assist_suggest',
    completionCondition: 'User practices or declines tutorial step',
  },
  sleep: {
    id: 'sleep',
    priority: 6,
    cost: 0.01,
    cooldownSec: 25,
    interruptible: true,
    linkedArm: 'rest_nap',
    completionCondition: 'Energy >= 0.85 or user returns',
  },
  rest: {
    id: 'rest',
    priority: 5,
    cost: 0.04,
    cooldownSec: 16,
    interruptible: true,
    linkedArm: 'rest_nap',
    completionCondition: 'Energy recovers above 0.65',
  },
  social_interaction: {
    id: 'social_interaction',
    priority: 6,
    cost: 0.10,
    cooldownSec: 14,
    interruptible: true,
    linkedArm: 'curious_react',
    completionCondition: 'User greeted or acknowledged',
  },
  play: {
    id: 'play',
    priority: 4,
    cost: 0.20,
    cooldownSec: 22,
    interruptible: true,
    linkedArm: 'playful_cheer',
    completionCondition: 'Playful flourish or hide-and-seek completed',
  },
  explore_terminal: {
    id: 'explore_terminal',
    priority: 4,
    cost: 0.15,
    cooldownSec: 16,
    interruptible: true,
    linkedArm: 'scan_focus',
    completionCondition: 'Arrived at target Terminal edge/corner',
  },
  return_home: {
    id: 'return_home',
    priority: 3,
    cost: 0.08,
    cooldownSec: 20,
    interruptible: true,
    linkedArm: 'quiet_observe',
    completionCondition: 'Perched at top_right roof home',
  },
  observe_user: {
    id: 'observe_user',
    priority: 2,
    cost: 0.03,
    cooldownSec: 6,
    interruptible: true,
    linkedArm: 'quiet_observe',
    completionCondition: 'Quiet observation cycle finished',
  },
}

/**
 * Phase 2: Autonomous Cognitive Decision Engine.
 *
 * Cycle: Perception -> Memory -> Goal Selection -> Planning -> Action -> Feedback -> Learning.
 * - The rules say which goals are allowed and sensible now; LinUCB chooses among those, by what this visitor
 *   has liked in moments like this one and what it has hardly tried (chooseGoal).
 * - Every goal has preconditions, priority, cost, cooldown, completion condition, and interruptibility.
 * - Produces an explicit human-readable `reason` for every decision (zero random animation spam).
 */
export class PipAutonomousDecisionEngine {
  private lastGoalAt: Partial<Record<AutonomousGoalId, number>> = {}
  private currentGoal: AutonomousGoalId = 'observe_user'
  private lastDecision: AutonomousDecisionRecord | null = null
  private history: AutonomousDecisionRecord[] = []
  private cycleCursor = 0
  private recentMoves: BuddyMoveId[] = []
  private recentArms: PipActionArmId[] = []
  private idleCyclesSinceMove = 0
  private readonly rand: () => number
  private readonly config: Required<Omit<DecisionEngineAblationConfig, 'rand'>>

  constructor(config?: DecisionEngineAblationConfig) {
    this.rand = config?.rand ?? Math.random
    this.config = {
      useUtilityAI: config?.useUtilityAI ?? true,
      useLinUCB: config?.useLinUCB ?? true,
      useCooldowns: config?.useCooldowns ?? true,
      useBKT: config?.useBKT ?? true,
    }
  }

  decide(
    perception: PerceptionState,
    internal: PipInternalState,
    banditScores: readonly PipArmScore[],
    moodState?: PipMoodState,
  ): AutonomousDecisionRecord {
    const userState = classifyUserCognitiveState(perception)
    const scoreByArm = new Map<PipActionArmId, PipArmScore>(banditScores.map(s => [s.arm, s]))
    const candidates: GoalCandidateEvaluation[] = []

    for (const goalId of AUTONOMOUS_GOALS) {
      const def = GOAL_DEFINITIONS[goalId]
      const lastMs = this.lastGoalAt[goalId] ?? 0
      const elapsedSec = (perception.nowMs - lastMs) / 1000
      const rawCooldown = Math.max(0, Number((def.cooldownSec - elapsedSec).toFixed(1)))
      const cooldownRemainingSec = this.config.useCooldowns ? rawCooldown : 0

      const { eligible, blockedReason } = this.checkPreconditions(
        goalId,
        perception,
        internal,
        cooldownRemainingSec,
        userState,
      )
      const baseUtility = this.config.useUtilityAI
        ? this.computeBaseUtility(goalId, perception, internal, userState, moodState)
        : 0.5
      const armScore = scoreByArm.get(def.linkedArm)
      const finalUtility = eligible ? Number((baseUtility - def.cost).toFixed(4)) : -1

      candidates.push({
        goal: goalId,
        eligible,
        blockedReason,
        baseUtility: Number(baseUtility.toFixed(4)),
        ucb: armScore?.ucbScore ?? 0,
        cost: def.cost,
        finalUtility,
        priority: def.priority,
        cooldownRemainingSec,
        interruptible: def.interruptible,
      })
    }

    const eligibleList = candidates.filter(c => c.eligible)
    eligibleList.sort((a, b) => b.finalUtility - a.finalUtility || b.priority - a.priority)
    const { winner, chosenBy } = this.chooseGoal(eligibleList, scoreByArm, perception.idleSec > AWAY_SEC) ?? { winner: candidates.find(c => c.goal === 'observe_user')!, chosenBy: 'rules' as const }

    const plan = this.buildPlan(winner.goal, perception, internal, moodState)
    const why = this.explainDecision(winner, perception, internal, userState, moodState)
    const reason = chosenBy === 'linucb' ? `${why} LinUCB chose ${plan.linkedBanditArm} (ucb=${winner.ucb.toFixed(2)}).` : why
    this.recentArms = [...this.recentArms, plan.linkedBanditArm].slice(-2)

    this.currentGoal = winner.goal
    this.lastGoalAt[winner.goal] = perception.nowMs
    this.cycleCursor = (this.cycleCursor + 1) % 1000

    const record: AutonomousDecisionRecord = {
      timestamp: perception.nowMs,
      userState,
      mood: moodState?.mood,
      perception: { ...perception },
      internalState: { ...internal },
      candidates,
      chosenGoal: winner.goal,
      plan,
      reason,
      chosenBy,
    }

    this.lastDecision = record
    this.history.push(record)
    if (this.history.length > MAX_DECISION_LOG) {
      this.history.shift()
    }
    return record
  }

  /** `ranked`: the goals allowed now, the most useful first. Null when there are none. */
  private chooseGoal(
    ranked: readonly GoalCandidateEvaluation[],
    scores: ReadonlyMap<PipActionArmId, PipArmScore>,
    away: boolean,
  ): { winner: GoalCandidateEvaluation; chosenBy: 'rules' | 'linucb' } | null {
    const top = ranked[0]
    if (!top) return null
    if (!this.config.useLinUCB || away || RULE_LED_GOALS.has(top.goal) || scores.size === 0) return { winner: top, chosenBy: 'rules' }
    const armOf = (c: GoalCandidateEvaluation) => GOAL_DEFINITIONS[c.goal].linkedArm
    let open = ranked.filter(c => !RULE_LED_GOALS.has(c.goal) && c.finalUtility >= top.finalUtility - SENSIBLE_GAP)
    // The same kind of thing twice running makes way for another, unless the visitor has shown that they dislike all others.
    const [first, second] = this.recentArms
    const others = first && first === second
      ? open.filter(c => armOf(c) !== first && (scores.get(armOf(c))?.expectedReward ?? 0) > -0.05)
      : []
    if (others.length > 0) open = others
    const best = Math.max(...open.map(c => c.ucb))
    return { winner: open.find(c => c.ucb >= best - SCORE_TIE)!, chosenBy: 'linucb' }
  }

  attachActualReward(reward: number): void {
    if (this.lastDecision) {
      this.lastDecision.actualReward = Number(reward.toFixed(3))
    }
  }

  getCurrentGoal(): AutonomousGoalId {
    return this.currentGoal
  }

  getLastDecision(): AutonomousDecisionRecord | null {
    return this.lastDecision
  }

  getDecisionHistory(): AutonomousDecisionRecord[] {
    return [...this.history]
  }

  reset(): void {
    this.lastGoalAt = {}
    this.currentGoal = 'observe_user'
    this.lastDecision = null
    this.history = []
    this.recentMoves = []
    this.recentArms = []
    this.idleCyclesSinceMove = 0
  }

  private pickAutonomousMove(
    moodState: PipMoodState | undefined,
    canRun: (spec: BuddyMoveSpec) => boolean = () => true,
  ): BuddyMoveId | null {
    const probs = feelingProbsFromMood(moodState)
    if (!probs) return null
    const chosen = pickFeelingMove(probs, this.recentMoves, canRun, this.rand)
    if (!chosen) return null
    this.recentMoves.push(chosen)
    if (this.recentMoves.length > RECENT_2D_MOVES_LIMIT) {
      this.recentMoves.shift()
    }
    return chosen
  }

  private checkPreconditions(
    goal: AutonomousGoalId,
    p: PerceptionState,
    s: PipInternalState,
    cooldownRem: number,
    userState: UserCognitiveState,
  ): { eligible: boolean; blockedReason?: string } {
    // Allow urgent error assistance to bypass cooldown when user is genuinely stuck
    const bypassCooldown = goal === 'assist_user' && userState === 'needs_help'
    if (cooldownRem > 0 && !bypassCooldown && goal !== 'avoid_interruption' && goal !== 'observe_user') {
      return { eligible: false, blockedReason: `cooldown (${cooldownRem}s)` }
    }
    if (goal === 'avoid_interruption') {
      if (userState !== 'focused') {
        return { eligible: false, blockedReason: `user state is ${userState}` }
      }
      return { eligible: true }
    }
    // Hard UI safety invariant: never jump/play/explore/teach while user is focused (typing or reading)
    if (userState === 'focused' && (goal === 'play' || goal === 'explore_terminal' || goal === 'teach_commands' || goal === 'social_interaction')) {
      return { eligible: false, blockedReason: 'blocked while user is focused' }
    }
    if (goal === 'assist_user' && (p.recentErrorCount === 0 || p.isUserTyping)) {
      return { eligible: false, blockedReason: p.isUserTyping ? 'waiting until user finishes typing' : 'no recent command error' }
    }
    const effectiveMastery = this.config.useBKT ? p.bktOverallMastery : 0.25
    if (goal === 'teach_commands' && effectiveMastery >= 0.78) {
      return { eligible: false, blockedReason: 'user already proficient' }
    }
    if (goal === 'sleep' && s.energy > 0.42 && p.idleSec < 45) {
      return { eligible: false, blockedReason: 'energy sufficient & not long idle' }
    }
    if (goal === 'rest' && s.energy > 0.72) {
      return { eligible: false, blockedReason: 'energy already high' }
    }
    if (goal === 'return_home' && p.currentAnchor === 'top_right') {
      return { eligible: false, blockedReason: 'already at home perch' }
    }
    return { eligible: true }
  }

  private computeBaseUtility(
    goal: AutonomousGoalId,
    p: PerceptionState,
    s: PipInternalState,
    userState: UserCognitiveState,
    moodState?: PipMoodState,
  ): number {
    const effectiveMastery = this.config.useBKT ? p.bktOverallMastery : 0.25
    const mood = moodState?.mood
    switch (goal) {
      case 'avoid_interruption':
        return (p.isUserTyping ? 0.96 : 0.84) + (1 - s.socialPreference) * 0.12
      case 'assist_user':
        if (userState === 'needs_help') {
          return Math.min(1, 0.92 + s.helpfulness * 0.08)
        }
        return Math.min(1, 0.78 + s.helpfulness * 0.18)
      case 'teach_commands':
        return (1 - effectiveMastery) * 0.50 + s.helpfulness * 0.22 + (p.idleSec > 14 ? 0.14 : 0) + (mood === 'curious' ? 0.06 : 0)
      case 'sleep':
        return (1 - s.energy) * 0.85 + Math.min(0.45, p.idleSec / 120) + (mood === 'tired' ? 0.18 : 0)
      case 'rest':
        return (1 - s.energy) * 0.65 + (p.idleSec > 18 ? 0.15 : 0) + (mood === 'tired' ? 0.22 : 0)
      case 'social_interaction':
        return (p.pointerNearPip ? 0.45 : 0.15) + s.socialPreference * 0.35 + s.familiarity * 0.18 + (mood === 'happy' ? 0.10 : 0)
      case 'play':
        return s.playfulness * 0.52 + s.energy * 0.28 - (p.isUserReading ? 0.35 : 0) + (mood === 'happy' ? 0.10 : mood === 'bored' ? 0.14 : mood === 'tired' ? -0.22 : 0)
      case 'explore_terminal':
        return s.curiosity * 0.58 + s.energy * 0.24 - (p.isCompactViewport ? 0.18 : 0) + (mood === 'bored' ? 0.18 : mood === 'curious' ? 0.12 : mood === 'tired' ? -0.18 : 0)
      case 'return_home':
        return p.currentAnchor !== 'top_right' ? 0.32 + (1 - s.curiosity) * 0.22 : 0
      case 'observe_user':
        return 0.36 + s.attention * 0.26 + (mood === 'curious' ? 0.08 : mood === 'bored' ? -0.08 : 0)
    }
  }

  private buildPlan(goal: AutonomousGoalId, p: PerceptionState, s: PipInternalState, moodState?: PipMoodState): ActiveActionPlan {
    const def = GOAL_DEFINITIONS[goal]
    const compact = p.isCompactViewport
    const mood = moodState?.mood

    switch (goal) {
      case 'avoid_interruption':
        return {
          goal,
          targetAnchor: p.currentAnchor,
          animation: 'sitting',
          expression: 'focused',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      case 'assist_user':
        return {
          goal,
          targetAnchor: compact ? 'top_right' : 'error_spot',
          animation: 'curious',
          expression: 'thinking',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      case 'teach_commands':
        return {
          goal,
          targetAnchor: compact ? 'top_center' : 'help_btn',
          animation: 'learning',
          expression: 'curious',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      case 'sleep':
        return {
          goal,
          targetAnchor: this.cycleCursor % 2 === 0 ? 'bottom_right' : 'bottom_left',
          animation: 'sleep',
          expression: 'sleepy',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      case 'rest': {
        const restMove =
          this.cycleCursor % 2 === 1
            ? this.pickAutonomousMove(moodState, spec => REST_MOVE_IDS.has(spec.id))
            : null
        return {
          goal,
          targetAnchor: 'top_right',
          animation: restMove ?? 'yawn',
          expression: 'sleepy',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      }
      case 'social_interaction': {
        const socialMove =
          this.cycleCursor % 2 === 1
            ? this.pickAutonomousMove(moodState, spec => SOCIAL_MOVE_IDS.has(spec.id))
            : null
        return {
          goal,
          targetAnchor: compact ? 'top_center' : 'input_edge',
          animation: socialMove ?? 'greeting',
          expression: s.familiarity > 0.5 ? 'happy' : 'curious',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      }
      case 'play': {
        const anchors: SpatialAnchorId[] = compact
          ? ['top_center', 'top_left']
          : ['behind_edge', 'title_peek', 'top_center', 'footer_left']
        const target = anchors[this.cycleCursor % anchors.length]
        let animation: PipAnimationId =
          target === 'behind_edge' ? 'hiding' : target === 'title_peek' ? 'peek' : 'bounce'
        if (target === 'title_peek') {
          animation = this.pickAutonomousMove(moodState, spec => spec.id === 'peekaboo') ?? 'peek'
        } else if (target !== 'behind_edge') {
          animation = this.pickAutonomousMove(moodState) ?? 'bounce'
        }
        return {
          goal,
          targetAnchor: target,
          animation,
          expression: 'playful',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      }
      case 'explore_terminal': {
        const anchors: SpatialAnchorId[] = compact
          ? ['top_left', 'top_center', 'bottom_right']
          : ['top_left', 'left_mid', 'footer_left', 'right_mid', 'top_center', 'bottom_left']
        const filtered = anchors.filter(a => a !== p.currentAnchor)
        const target = filtered[this.cycleCursor % filtered.length] ?? 'top_center'
        const hanging = target === 'left_mid' || target === 'right_mid'
        const exploreMove =
          !hanging && this.cycleCursor % 2 === 1
            ? this.pickAutonomousMove(moodState, spec => EXPLORE_MOVE_IDS.has(spec.id))
            : null
        return {
          goal,
          targetAnchor: target,
          animation: hanging ? 'hanging' : (exploreMove ?? 'curious'),
          expression: mood === 'bored' ? 'bored' : 'curious',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      }
      case 'return_home':
        return {
          goal,
          targetAnchor: 'top_right',
          animation: 'sitting',
          expression: mood === 'tired' ? 'sleepy' : mood === 'bored' ? 'bored' : 'neutral',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      case 'observe_user':
      default: {
        let animation: PipAnimationId = mood === 'tired' ? 'yawn' : 'idle'
        // Replace only occasional idle turns with a feeling-suited movement so idle stays calm.
        this.idleCyclesSinceMove += 1
        if (this.idleCyclesSinceMove >= IDLE_MOVE_CADENCE) {
          const idleMove = this.pickAutonomousMove(moodState)
          if (idleMove) {
            animation = idleMove
            this.idleCyclesSinceMove = 0
          }
        }
        return {
          goal: 'observe_user',
          targetAnchor: p.currentAnchor,
          animation,
          expression: moodState ? moodToDefaultExpression(moodState.mood, moodState.intensity) : 'neutral',
          linkedBanditArm: def.linkedArm,
          completionCondition: def.completionCondition,
          interruptible: def.interruptible,
        }
      }
    }
  }

  private explainDecision(
    winner: GoalCandidateEvaluation,
    p: PerceptionState,
    s: PipInternalState,
    userState: UserCognitiveState,
    moodState?: PipMoodState,
  ): string {
    const moodTag = moodState ? `, mood=${moodState.mood}` : ''
    switch (winner.goal) {
      case 'avoid_interruption':
        return `User state=${userState} (${p.isUserTyping ? 'typing' : 'reading'}); staying quiet (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'assist_user':
        return `User state=${userState} (${p.recentErrorCount} error(s), idle=${Math.round(p.idleSec)}s); assisting promptly (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'teach_commands':
        return `Estimated BKT mastery is ${Math.round(p.bktOverallMastery * 100)}%; offering gentle guidance (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'sleep':
        return `Low energy (${s.energy.toFixed(2)}) or extended idle (${Math.round(p.idleSec)}s); napping in corner (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'rest':
        return `Energy dipped to ${s.energy.toFixed(2)}; resting at roof perch (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'play':
        return `High playfulness (${s.playfulness.toFixed(2)}) & energy (${s.energy.toFixed(2)}) while user is free (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'explore_terminal':
        return `Curiosity (${s.curiosity.toFixed(2)}) / boredom (${s.boredom.toFixed(2)}) drove exploration to a new Terminal anchor (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'social_interaction':
        return `User attention/proximity detected (social=${s.socialPreference.toFixed(2)}, U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      case 'return_home':
        return `Settling back to home roof perch (U=${winner.finalUtility.toFixed(2)}${moodTag}).`
      default:
        return `Quietly observing Terminal context (attention=${s.attention.toFixed(2)}, U=${winner.finalUtility.toFixed(2)}${moodTag}).`
    }
  }
}
