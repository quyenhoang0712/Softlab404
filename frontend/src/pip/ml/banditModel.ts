import {
  PIP_ACTION_ARMS,
  PIP_FEATURE_NAMES,
  type PipActionArmId,
  type PipArmScore,
  type PipCommandPrediction,
  type PipLearningEvent,
  type PipModelSnapshot,
  type PipPredictionResult,
  type PipRewardEntry,
} from '../types'
import {
  categorizeCommand,
  extractContextVector,
  sanitizeCommandVerb,
  type CommandCategory,
  type SafeCommandVerb,
} from './features'
import {
  addOuterProductInPlace,
  addScaledVectorInPlace,
  createIdentityMatrix,
  createZeroVector,
  dot,
  invertMatrix,
  l2Norm,
  matVecMul,
} from './linearAlgebra'
import { computeBoundedReward } from './reward'
import type { PipStorageBackend } from './storage'

const PIP_MODEL_VERSION = 'linucb-v1.1'
/** Up to here a reward went to whichever action was rewarded before it, so what its arms learned says nothing. */
const MISCREDITED_VERSION = 'linucb-v1.0'
const PIP_ARCHITECTURE = 'Disjoint LinUCB Contextual Bandit (d=8, K=6) + Online Markov Command Predictor'
const FEATURE_DIM = PIP_FEATURE_NAMES.length
const DEFAULT_ALPHA = 0.65
const DEFAULT_LAMBDA = 1.0
const MAX_REWARD_HISTORY = 60
const MAX_LEARNING_HISTORY = 40

/** A reaction later than this is no longer about what PIP did. */
const CREDIT_WINDOW_MS = 60_000

// What PIP may propose on the front Terminal: only commands shown there (see FRONT_COMMANDS).
// Kept at 8 entries so the Laplace smoothing below gives the same probabilities as before.
const SUGGESTABLE_COMMANDS = [
  'join lab',
  'help',
  'about',
  'status',
  'lang',
  'sound',
  'clear',
  'pip help',
] as const

// Learned verbs still include hidden ones (rooms, neofetch…); each maps to the front command it stands for.
const VERB_TO_SUGGESTION: Partial<Record<SafeCommandVerb, string>> = {
  joinroom: 'join lab',
  enterroom: 'join lab',
  enter: 'join lab',
  cd: 'join lab',
  rooms: 'join lab',
  ls: 'join lab',
  help: 'help',
  about: 'about',
  neofetch: 'about',
  history: 'help',
  lang: 'lang',
  language: 'lang',
  pip: 'pip help',
}

/** What PIP did last, and the context it chose it in. */
interface PendingAction {
  arm: PipActionArmId
  context: number[]
  at: number
  rewarded: boolean
}

interface ArmMatrices {
  A: number[][]
  b: number[]
  pulls: number
  rewardSum: number
}

export interface SerializedPipModelState {
  modelVersion: string
  alpha: number
  lambda: number
  sampleCount: number
  cumulativeReward: number
  suggestionsShown: number
  suggestionsAccepted: number
  suggestionsDismissed: number
  arms: Record<PipActionArmId, ArmMatrices>
  categoryCounts: Record<CommandCategory, number>
  commandCounts: Record<string, number>
  markovTransitions: Record<string, Record<string, number>>
  lastCommandVerb: SafeCommandVerb | null
  rewardHistory: PipRewardEntry[]
  learningHistory: PipLearningEvent[]
  lastFeatureVector: number[]
  lastChosenArm: PipActionArmId | null
}

function createInitialArms(lambda: number): Record<PipActionArmId, ArmMatrices> {
  const arms = {} as Record<PipActionArmId, ArmMatrices>
  for (const arm of PIP_ACTION_ARMS) {
    arms[arm] = {
      A: createIdentityMatrix(FEATURE_DIM, lambda),
      b: createZeroVector(FEATURE_DIM),
      pulls: 0,
      rewardSum: 0,
    }
  }
  return arms
}

/**
 * Real on-device Contextual Multi-Armed Bandit (Disjoint LinUCB) +
 * Online First-Order Markov Command Predictor.
 *
 * - Scores every action arm for the moment; decisionEngine.ts does the best one, and the visitor's
 *   reaction to it comes back here (recordAction, then recordFeedback).
 * - Learns online from real user feedback, suggestion accept/dismiss,
 *   interaction frequency, session duration, idle time, and command groups.
 * - Never fabricates accuracy or synthetic training samples.
 * - Stores zero sensitive text, tokens, passwords, or raw arguments.
 */
export class PipBanditModel {
  private alpha = DEFAULT_ALPHA
  private lambda = DEFAULT_LAMBDA
  private arms: Record<PipActionArmId, ArmMatrices> = createInitialArms(DEFAULT_LAMBDA)
  private sampleCount = 0
  private cumulativeReward = 0
  private suggestionsShown = 0
  private suggestionsAccepted = 0
  private suggestionsDismissed = 0

  private sessionStartMs: number
  private lastInteractionMs: number
  private recentInteractionTimestamps: number[] = []
  private categoryCounts: Record<CommandCategory, number> = {
    exploration: 0,
    navigation: 0,
    pip: 0,
    system: 0,
  }
  private commandCounts: Record<string, number> = {}
  private markovTransitions: Record<string, Record<string, number>> = {}
  private lastCommandVerb: SafeCommandVerb | null = null

  private rewardHistory: PipRewardEntry[] = []
  private learningHistory: PipLearningEvent[] = []
  private lastFeatureVector: number[] = new Array<number>(FEATURE_DIM).fill(0)
  private lastChosenArm: PipActionArmId | null = null
  private lastPrediction: PipPredictionResult | null = null
  private pending: PendingAction | null = null

  constructor(nowMs = Date.now()) {
    this.sessionStartMs = nowMs
    this.lastInteractionMs = nowMs
    this.lastFeatureVector = this.computeContextVector(nowMs)
  }

  computeContextVector(nowMs = Date.now()): number[] {
    this.pruneOldInteractions(nowMs)
    const vec = extractContextVector({
      nowMs,
      sessionStartMs: this.sessionStartMs,
      lastInteractionMs: this.lastInteractionMs,
      recentInteractionTimestamps: this.recentInteractionTimestamps,
      categoryCounts: this.categoryCounts,
      suggestionsShown: this.suggestionsShown,
      suggestionsAccepted: this.suggestionsAccepted,
    })
    this.lastFeatureVector = vec
    return vec
  }

  scoreArms(contextVector: readonly number[]): PipArmScore[] {
    const scores: PipArmScore[] = []
    for (const arm of PIP_ACTION_ARMS) {
      const m = this.arms[arm]
      const aInv = invertMatrix(m.A)
      const theta = matVecMul(aInv, m.b)
      const expectedReward = dot(theta, contextVector)
      const aInvX = matVecMul(aInv, contextVector)
      const variance = Math.max(0, dot(contextVector, aInvX))
      const uncertaintyBonus = this.alpha * Math.sqrt(variance)
      const ucbScore = expectedReward + uncertaintyBonus
      scores.push({
        arm,
        expectedReward: Number(expectedReward.toFixed(4)),
        uncertaintyBonus: Number(uncertaintyBonus.toFixed(4)),
        ucbScore: Number(ucbScore.toFixed(4)),
        pulls: m.pulls,
        meanReward: m.pulls > 0 ? Number((m.rewardSum / m.pulls).toFixed(4)) : 0,
      })
    }
    return scores
  }

  predictCommand(): PipCommandPrediction {
    // 1. First-order Markov transition from last safe command verb
    if (this.lastCommandVerb && this.markovTransitions[this.lastCommandVerb]) {
      const nextMap = this.markovTransitions[this.lastCommandVerb]
      const entries = Object.entries(nextMap)
      const total = entries.reduce((acc, [, c]) => acc + c, 0)
      if (total > 0) {
        entries.sort((a, b) => b[1] - a[1])
        const [bestVerb, count] = entries[0]
        const mapped = VERB_TO_SUGGESTION[bestVerb as SafeCommandVerb] ?? 'help'
        // Laplace-smoothed transition probability
        const prob = (count + 1) / (total + SUGGESTABLE_COMMANDS.length)
        return {
          command: mapped,
          probability: Number(prob.toFixed(3)),
          reason: 'markov',
        }
      }
    }

    // 2. Fallback to empirical command frequency
    const freqEntries = Object.entries(this.commandCounts).filter(([v]) => v in VERB_TO_SUGGESTION)
    const totalFreq = freqEntries.reduce((acc, [, c]) => acc + c, 0)
    if (totalFreq > 0) {
      freqEntries.sort((a, b) => b[1] - a[1])
      const [topVerb, count] = freqEntries[0]
      const mapped = VERB_TO_SUGGESTION[topVerb as SafeCommandVerb] ?? 'join lab'
      const prob = (count + 1) / (totalFreq + SUGGESTABLE_COMMANDS.length)
      return {
        command: mapped,
        probability: Number(prob.toFixed(3)),
        reason: 'frequency',
      }
    }

    // 3. Uniform prior before any commands are observed
    return {
      command: 'join lab',
      probability: Number((1 / SUGGESTABLE_COMMANDS.length).toFixed(3)),
      reason: 'prior',
    }
  }

  /**
   * PIP has just done `arm`: what the visitor does next is about that. The action before it is settled first. Nothing
   * came of it though the visitor was there to react, so it is worth nothing (0), which is not a dislike; with nobody
   * there it teaches nothing.
   */
  recordAction(arm: PipActionArmId, nowMs = Date.now()): void {
    const before = this.pending
    if (before && !before.rewarded && this.lastInteractionMs > before.at) {
      addOuterProductInPlace(this.arms[before.arm].A, before.context)
      this.arms[before.arm].pulls += 1
    }
    const context = this.computeContextVector(nowMs)
    this.pending = { arm, context, at: nowMs, rewarded: false }
    this.lastChosenArm = arm
    this.lastPrediction = {
      chosenArm: arm, armScores: this.scoreArms(context), suggestedCommand: this.predictCommand(), contextVector: context, timestamp: nowMs,
    }
  }

  /** The visitor is there: a moved pointer or a key, which is no command and no touch of PIP. */
  noteVisitor(atMs: number): void {
    this.lastInteractionMs = Math.max(this.lastInteractionMs, atMs)
  }

  recordInteraction(nowMs = Date.now()): void {
    this.lastInteractionMs = nowMs
    this.recentInteractionTimestamps.push(nowMs)
    this.pruneOldInteractions(nowMs)
    this.computeContextVector(nowMs)
  }

  recordCommand(rawInput: string, nowMs = Date.now()): SafeCommandVerb {
    const verb = sanitizeCommandVerb(rawInput)
    this.recordInteraction(nowMs)

    if (verb !== 'other') {
      const cat = categorizeCommand(verb)
      this.categoryCounts[cat] += 1
      this.commandCounts[verb] = (this.commandCounts[verb] ?? 0) + 1

      if (this.lastCommandVerb && this.lastCommandVerb !== 'other') {
        if (!this.markovTransitions[this.lastCommandVerb]) {
          this.markovTransitions[this.lastCommandVerb] = {}
        }
        const row = this.markovTransitions[this.lastCommandVerb]
        row[verb] = (row[verb] ?? 0) + 1
      }
      this.lastCommandVerb = verb

      this.pushLearningEvent({
        timestamp: nowMs,
        type: 'command',
        detail: `Observed safe command group: ${cat} (${verb})`,
        sampleCount: this.sampleCount,
      })
    }

    this.computeContextVector(nowMs)
    return verb
  }

  recordSuggestionShown(): void {
    this.suggestionsShown += 1
  }

  recordSuggestionOutcome(accepted: boolean, nowMs = Date.now(), ignored = false): PipRewardEntry {
    if (!ignored) {
      this.recordInteraction(nowMs)
    }
    if (accepted) {
      this.suggestionsAccepted += 1
    } else {
      this.suggestionsDismissed += 1
    }
    const source = accepted
      ? 'suggestion_accepted'
      : ignored
        ? 'suggestion_ignored'
        : 'suggestion_dismissed'
    const context = this.computeContextVector(nowMs)
    const reward = computeBoundedReward(source, context)
    return this.recordFeedback(reward, source, 'assist_suggest', nowMs)
  }

  recordFeedback(
    rawReward: number,
    source: PipRewardEntry['source'],
    armOverride?: PipActionArmId,
    nowMs = Date.now(),
  ): PipRewardEntry {
    const reward = Math.max(-1, Math.min(1, rawReward))
    const now = this.computeContextVector(nowMs)
    const done = this.pending && nowMs - this.pending.at <= CREDIT_WINDOW_MS ? this.pending : null
    const arm = armOverride ?? done?.arm ?? null
    // The reward belongs to the context PIP chose in, not to the one after the visitor's reaction.
    const context = done && done.arm === arm ? done.context : now
    if (done && done.arm === arm) done.rewarded = true

    // Real Disjoint LinUCB ridge update: A_a <- A_a + x x^T, b_a <- b_a + r * x
    // A pat out of the blue (in the lab, say, where other rules move PIP) is counted and teaches no arm.
    if (arm) {
      const m = this.arms[arm]
      addOuterProductInPlace(m.A, context)
      addScaledVectorInPlace(m.b, context, reward)
      m.pulls += 1
      m.rewardSum += reward
    }

    this.sampleCount += 1
    this.cumulativeReward += reward
    if (arm) this.lastChosenArm = arm

    const entry: PipRewardEntry = {
      timestamp: nowMs,
      arm,
      reward: Number(reward.toFixed(3)),
      source,
    }
    this.rewardHistory.push(entry)
    if (this.rewardHistory.length > MAX_REWARD_HISTORY) {
      this.rewardHistory.shift()
    }

    this.pushLearningEvent({
      timestamp: nowMs,
      type: 'feedback',
      detail: arm ? `LinUCB update on ${arm} (${source})` : `Reward without a recent action (${source})`,
      rewardDelta: entry.reward,
      sampleCount: this.sampleCount,
    })

    return entry
  }

  reset(nowMs = Date.now()): void {
    this.arms = createInitialArms(this.lambda)
    this.sampleCount = 0
    this.cumulativeReward = 0
    this.suggestionsShown = 0
    this.suggestionsAccepted = 0
    this.suggestionsDismissed = 0
    this.categoryCounts = { exploration: 0, navigation: 0, pip: 0, system: 0 }
    this.commandCounts = {}
    this.markovTransitions = {}
    this.lastCommandVerb = null
    this.rewardHistory = []
    this.learningHistory = [
      {
        timestamp: nowMs,
        type: 'reset',
        detail: 'Model parameters reset to ridge prior (A = I, b = 0)',
        sampleCount: 0,
      },
    ]
    this.lastChosenArm = null
    this.lastPrediction = null
    this.pending = null
    this.recentInteractionTimestamps = []
    this.sessionStartMs = nowMs
    this.lastInteractionMs = nowMs
    this.lastFeatureVector = this.computeContextVector(nowMs)
  }

  computeParameterL2Norm(): number {
    let sqSum = 0
    for (const arm of PIP_ACTION_ARMS) {
      const m = this.arms[arm]
      const theta = matVecMul(invertMatrix(m.A), m.b)
      const n = l2Norm(theta)
      sqSum += n * n
    }
    return Number(Math.sqrt(sqSum).toFixed(4))
  }

  getSnapshot(nowMs = Date.now(), storageBackend: PipStorageBackend = 'memory'): PipModelSnapshot {
    const context = this.computeContextVector(nowMs)
    const armScores = this.scoreArms(context)
    const actionDistribution = {} as Record<PipActionArmId, number>
    for (const arm of PIP_ACTION_ARMS) {
      actionDistribution[arm] = this.arms[arm].pulls
    }

    const acceptanceRate =
      this.suggestionsShown > 0
        ? Number((this.suggestionsAccepted / this.suggestionsShown).toFixed(4))
        : 0

    // Honest sample maturity indicator (0..100% toward 30 real samples across arms), NOT fabricated accuracy.
    const maturityProgress = Math.min(100, Math.round((this.sampleCount / 30) * 100))

    return {
      architecture: PIP_ARCHITECTURE,
      modelVersion: PIP_MODEL_VERSION,
      storageBackend,
      featureDim: FEATURE_DIM,
      armCount: PIP_ACTION_ARMS.length,
      alpha: this.alpha,
      lambda: this.lambda,
      sampleCount: this.sampleCount,
      cumulativeReward: Number(this.cumulativeReward.toFixed(3)),
      meanReward: this.sampleCount > 0 ? Number((this.cumulativeReward / this.sampleCount).toFixed(4)) : 0,
      suggestionsShown: this.suggestionsShown,
      suggestionsAccepted: this.suggestionsAccepted,
      suggestionsDismissed: this.suggestionsDismissed,
      acceptanceRate,
      featureNames: PIP_FEATURE_NAMES,
      lastFeatureVector: context,
      armScores,
      actionDistribution,
      rewardHistory: [...this.rewardHistory],
      learningHistory: [...this.learningHistory],
      maturityProgress,
      lastPrediction: this.lastPrediction,
      parameterL2Norm: this.computeParameterL2Norm(),
    }
  }

  exportState(): SerializedPipModelState {
    return {
      modelVersion: PIP_MODEL_VERSION,
      alpha: this.alpha,
      lambda: this.lambda,
      sampleCount: this.sampleCount,
      cumulativeReward: this.cumulativeReward,
      suggestionsShown: this.suggestionsShown,
      suggestionsAccepted: this.suggestionsAccepted,
      suggestionsDismissed: this.suggestionsDismissed,
      arms: structuredClone(this.arms),
      categoryCounts: { ...this.categoryCounts },
      commandCounts: { ...this.commandCounts },
      markovTransitions: structuredClone(this.markovTransitions),
      lastCommandVerb: this.lastCommandVerb,
      rewardHistory: [...this.rewardHistory],
      learningHistory: [...this.learningHistory],
      lastFeatureVector: [...this.lastFeatureVector],
      lastChosenArm: this.lastChosenArm,
    }
  }

  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const data = raw as Partial<SerializedPipModelState>
    const miscredited = data.modelVersion === MISCREDITED_VERSION
    if ((data.modelVersion !== PIP_MODEL_VERSION && !miscredited) || !data.arms) return false

    // Validate all arm matrices have exact FEATURE_DIM x FEATURE_DIM dimensions
    for (const arm of PIP_ACTION_ARMS) {
      const m = data.arms[arm]
      if (
        !m ||
        !Array.isArray(m.A) ||
        m.A.length !== FEATURE_DIM ||
        !Array.isArray(m.b) ||
        m.b.length !== FEATURE_DIM
      ) {
        return false
      }
    }

    this.alpha = typeof data.alpha === 'number' ? data.alpha : DEFAULT_ALPHA
    this.lambda = typeof data.lambda === 'number' ? data.lambda : DEFAULT_LAMBDA
    this.arms = miscredited ? createInitialArms(this.lambda) : structuredClone(data.arms)
    this.sampleCount = typeof data.sampleCount === 'number' ? data.sampleCount : 0
    this.cumulativeReward = typeof data.cumulativeReward === 'number' ? data.cumulativeReward : 0
    this.suggestionsShown = typeof data.suggestionsShown === 'number' ? data.suggestionsShown : 0
    this.suggestionsAccepted = typeof data.suggestionsAccepted === 'number' ? data.suggestionsAccepted : 0
    this.suggestionsDismissed = typeof data.suggestionsDismissed === 'number' ? data.suggestionsDismissed : 0
    if (data.categoryCounts) this.categoryCounts = { ...data.categoryCounts }
    if (data.commandCounts) this.commandCounts = { ...data.commandCounts }
    if (data.markovTransitions) this.markovTransitions = structuredClone(data.markovTransitions)
    this.lastCommandVerb = data.lastCommandVerb ?? null
    this.rewardHistory = Array.isArray(data.rewardHistory) ? data.rewardHistory.slice(-MAX_REWARD_HISTORY) : []
    this.learningHistory = Array.isArray(data.learningHistory) ? data.learningHistory.slice(-MAX_LEARNING_HISTORY) : []
    this.lastChosenArm = data.lastChosenArm ?? null
    if (Array.isArray(data.lastFeatureVector) && data.lastFeatureVector.length === FEATURE_DIM) {
      this.lastFeatureVector = [...data.lastFeatureVector]
    }
    return true
  }

  private pruneOldInteractions(nowMs: number): void {
    const cutoff = nowMs - 120_000
    while (this.recentInteractionTimestamps.length > 0 && this.recentInteractionTimestamps[0] < cutoff) {
      this.recentInteractionTimestamps.shift()
    }
  }

  private pushLearningEvent(event: PipLearningEvent): void {
    this.learningHistory.push(event)
    if (this.learningHistory.length > MAX_LEARNING_HISTORY) {
      this.learningHistory.shift()
    }
  }
}
