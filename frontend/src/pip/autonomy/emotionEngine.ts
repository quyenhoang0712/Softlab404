import type { PipExpressionId } from '../animation/expressions'
import {
  FEELING_EMOTIONS,
  createFeelings,
  type FeelingContext,
  type FeelingEvent,
  type Feelings,
  type FeelingsInstance,
  type FeelingsModelWeights,
  type FeelingsSnapshot,
} from '../feelings/feelingsModel'
import feelingsModelWeights from '../feelings/model.json' with { type: 'json' }
import { reasonFor, type GameEnd } from '../feelings/reasons'
import { DEFAULT_INTERNAL_STATE, type PipInternalState } from './internalState'
import type { PipLongTermMemoryState } from './memory'

export const PIP_MOOD_IDS = ['happy', 'bored', 'tired', 'curious'] as const
export type PipMoodId = (typeof PIP_MOOD_IDS)[number]

/** The six expressive 3D room emotions: happy (vui), sad (buồn), sulky (dỗi), excited (hào hứng), shy (ngượng), sleepy (buồn ngủ). */
export const PIP_3D_EMOTION_IDS = ['happy', 'sad', 'sulky', 'excited', 'shy', 'sleepy'] as const
export type Pip3DEmotionId = (typeof PIP_3D_EMOTION_IDS)[number]

export interface Pip3DEmotionState {
  emotion: Pip3DEmotionId
  reason: { vi: string; en: string }
  sinceMs: number
}

export type PipMoodScores = Record<PipMoodId, number>

export interface PipMoodState {
  mood: PipMoodId
  intensity: number
  scores: PipMoodScores
  reason: { vi: string; en: string }
  sinceMs: number
  /** Expressive 6-emotion state for 3D PIP (eyes, posture, speed, sound, and cause). */
  emotion3d?: Pip3DEmotionState
  /** Raw distribution and affect from the recurrent emotion network. */
  feelings?: Feelings
}

export interface PersistedFeelingsSnapshot {
  snapshot: FeelingsSnapshot
  savedAtMs: number
  visitStartMs?: number
}

export type PipActivityKind =
  | 'tick'
  | 'click'
  | 'head_pat'
  | 'hover'
  | 'poke_spam'
  | 'command_ok'
  | 'command_err'
  | 'feedback_pos'
  | 'feedback_neg'
  | 'suggestion_accept'
  | 'suggestion_dismiss'
  | 'room_enter'
  | 'room_exit'
  | 'workspace_open'
  | 'workspace_close'
  | 'camera_start'
  | 'camera_stop'
  | 'gesture_ok'
  | 'lighting_night'
  | 'lighting_day'
  | 'mischief_knock'
  | 'mischief_zap'
  | 'mischief_righted'
  | 'found_hiding'
  | 'prop_play'
  | 'prop_lamp'
  | 'music_play'
  | 'ignored'
  | 'pip_command'
  | 'hide_seek'
  | 'rest'
  | 'wake'
  | 'say_greeting'
  | 'say_how_are_you'
  | 'say_thanks'
  | 'say_praise'
  | 'say_insult'
  | 'say_love'
  | 'say_goodbye'
  | 'say_sorry'
  | 'say_laugh'

export interface PipActivitySignal {
  kind: PipActivityKind
  detail?: string
  durationMs?: number
  idleSec?: number
  nowMs?: number
  hour?: number
}

export interface EmotionEvalContext {
  idleSec?: number
  isSleeping?: boolean
  nowMs?: number
  force?: boolean
  hour?: number
}

export interface PipEmotionEngineOptions {
  /** Local clock hour in [0, 24) for a given timestamp. Injectable for deterministic tests. */
  hourOf?: (nowMs: number) => number
  /** True when reloading while PIP was already put to sleep. */
  initialSleeping?: boolean
  /** Initial familiarity [0, 1] sourced from long-term friendship when available. */
  initialFamiliarity?: number
}

const TOP_SWITCH_MARGIN = 0.08
const HOVER_COOLDOWN_MS = 20_000
const RECENT_WINDOW_MS = 60_000
const MAX_RECENT_EVENTS = 24
export const FEELINGS_RESTORE_MAX_AGE_MS = 30 * 60_000
const MAX_CLOCK_SKEW_MS = 60_000

const MODEL_WEIGHTS = feelingsModelWeights as unknown as FeelingsModelWeights

/** What 'pip ml model' says about the network. */
export const FEELINGS_MODEL_INFO = {
  cells: MODEL_WEIGHTS.sizes.hidden,
  stories: (MODEL_WEIGHTS.training as { scenarios?: number } | undefined)?.scenarios ?? 0,
}

function clamp01(v: number): number {
  return Number(Math.max(0, Math.min(1, v)).toFixed(4))
}

function defaultHourOf(nowMs: number): number {
  const d = new Date(nowMs)
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600
}

function cloneFeelings(f: Feelings): Feelings {
  return {
    p: { ...f.p },
    valence: f.valence,
    arousal: f.arousal,
    top: f.top,
    second: f.second,
  }
}

function secondEmotionFor(p: Record<Pip3DEmotionId, number>, top: Pip3DEmotionId): Pip3DEmotionId {
  let best: Pip3DEmotionId = top === FEELING_EMOTIONS[0] ? FEELING_EMOTIONS[1] : FEELING_EMOTIONS[0]
  for (const em of FEELING_EMOTIONS) {
    if (em !== top && p[em] > p[best]) best = em
  }
  return best
}

export function moodToDefaultExpression(mood: PipMoodId, intensity = 0.5): PipExpressionId {
  switch (mood) {
    case 'happy':
      return intensity >= 0.78 ? 'excited' : 'happy'
    case 'bored':
      return 'bored'
    case 'tired':
      return 'sleepy'
    case 'curious':
    default:
      return 'curious'
  }
}

interface RecentActivityEntry {
  kind: PipActivityKind
  atMs: number
}

interface PositiveHistoryBias {
  happy: number
  curious: number
}

/**
 * Owns PIP's recurrent emotion network (`feelingsModel.ts` + `model.json`) and derives
 * both the 6 expressive 3D emotions and the 4 coherent 2D moods from the same feelings.
 */
export class PipEmotionEngine {
  private readonly feelings: FeelingsInstance
  private readonly hourOf: (nowMs: number) => number
  private current: PipMoodState
  private current3d: Pip3DEmotionState
  private recent: RecentActivityEntry[] = []
  private successStreak = 0
  private cameraActive = false
  private sleeping = false
  private lastGame: GameEnd | null = null
  private sleepTransition = false
  private friendshipFamiliarity: number | null = null
  private historyBias: PositiveHistoryBias = { happy: 0, curious: 0 }
  private visitStartMs: number | null = null
  private lastHoverStepMs: number | null = null
  private hasEvaluated = false
  private felt = 0
  private earlyActivities: PipActivitySignal[] | null = []

  constructor(nowMs = Date.now(), options?: PipEmotionEngineOptions) {
    this.feelings = createFeelings(MODEL_WEIGHTS)
    this.hourOf = options?.hourOf ?? defaultHourOf
    this.sleeping = Boolean(options?.initialSleeping)
    if (typeof options?.initialFamiliarity === 'number' && Number.isFinite(options.initialFamiliarity)) {
      this.friendshipFamiliarity = clamp01(options.initialFamiliarity)
    }
    const init = this.buildInitialState(nowMs)
    this.current3d = init.emotion3d
    this.current = init.moodState
  }

  private buildInitialState(nowMs: number): { moodState: PipMoodState; emotion3d: Pip3DEmotionState } {
    const ctx: FeelingContext = {
      t: 0,
      energy: DEFAULT_INTERNAL_STATE.energy,
      asleep: this.sleeping,
      familiarity: this.friendshipFamiliarity ?? DEFAULT_INTERNAL_STATE.familiarity,
      hour: this.hourOf(nowMs),
    }
    const f = this.feelings.peek(ctx)
    const reason = reasonFor(f, null, ctx)
    const emotion3d: Pip3DEmotionState = {
      emotion: f.top,
      reason,
      sinceMs: nowMs,
    }
    const { mood, scores, intensity } = this.derive2dMood(f, f.top, DEFAULT_INTERNAL_STATE, this.sleeping, nowMs, true)
    return {
      emotion3d,
      moodState: {
        mood,
        intensity,
        scores,
        reason,
        sinceMs: nowMs,
        emotion3d: { ...emotion3d, reason: { ...emotion3d.reason } },
        feelings: cloneFeelings(f),
      },
    }
  }

  /** Synchronizes sleep state from persisted presence (e.g. after reload while asleep). */
  setSleeping(asleep: boolean): void {
    if (asleep !== this.sleeping) {
      this.sleeping = asleep
      // Clearing sleep is a discrete state change: don't hold onto the old asleep top via hysteresis.
      this.sleepTransition = true
    }
  }

  /** Feeds long-term friendship [0, 1] into the network's existing familiarity input. */
  setFriendshipFamiliarity(familiarity: number | null): void {
    if (familiarity === null) {
      this.friendshipFamiliarity = null
      return
    }
    this.friendshipFamiliarity = Number.isFinite(familiarity) ? clamp01(familiarity) : 0
  }

  isSleeping(): boolean {
    return this.sleeping
  }

  /** How many events have reached the network since the page loaded. */
  get feltCount(): number {
    return this.felt
  }

  /** Returns events felt before saved state finished loading and stops buffering further ones. */
  consumeEarlyActivities(): PipActivitySignal[] {
    const out = this.earlyActivities ?? []
    this.earlyActivities = null
    return out
  }

  getState(): PipMoodState {
    return {
      ...this.current,
      scores: { ...this.current.scores },
      reason: { ...this.current.reason },
      emotion3d: { ...this.current3d, reason: { ...this.current3d.reason } },
      ...(this.current.feelings ? { feelings: cloneFeelings(this.current.feelings) } : {}),
    }
  }

  /**
   * Incorporates persisted long-term interaction history into the positive 2D tie-break
   * (`happy` vs `curious`) without mutating stored memory. Familiarity carries the long
   * bond directly into the emotion network.
   */
  applyHistoryContext(memory: PipLongTermMemoryState, nowMs = Date.now()): PipMoodState {
    const p = memory.interactionPatterns
    const posFb = memory.voluntaryFeedback.filter(f => f.helpful).length
    const positiveBond = Math.min(0.14, p.headPats * 0.015 + posFb * 0.02 + memory.teachingHistory.length * 0.01)
    const awayMs = memory.lastInteractionMs > 0 ? Math.max(0, nowMs - memory.lastInteractionMs) : 0
    const longAbsence = awayMs >= 180_000

    this.historyBias = {
      happy: Number(positiveBond.toFixed(4)),
      curious: Number(Math.min(0.10, (memory.room01.totalObservations > 0 ? 0.04 : 0) + (longAbsence ? 0.05 : 0)).toFixed(4)),
    }

    return this.evaluate(memory.internalState, { nowMs })
  }

  exportFeelingsSnapshot(nowMs = Date.now()): PersistedFeelingsSnapshot {
    return {
      snapshot: this.feelings.snapshot(),
      savedAtMs: nowMs,
      ...(this.visitStartMs !== null ? { visitStartMs: this.visitStartMs } : {}),
    }
  }

  /**
   * Restores a saved feelings snapshot if it is valid and under 30 minutes old, counting
   * elapsed wall-clock time as time passed. Longer absences and corrupt payloads are ignored.
   */
  restoreFeelingsSnapshot(raw: unknown, nowMs = Date.now()): boolean {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return false
    const obj = raw as Record<string, unknown>
    if (typeof obj.savedAtMs !== 'number' || !Number.isFinite(obj.savedAtMs) || obj.savedAtMs <= 0) {
      return false
    }
    const awayMs = nowMs - obj.savedAtMs
    if (awayMs >= FEELINGS_RESTORE_MAX_AGE_MS || awayMs < -MAX_CLOCK_SKEW_MS) {
      return false
    }
    if (!this.feelings.restore(obj.snapshot)) {
      return false
    }

    const snap = this.feelings.snapshot()
    const hasMemory = snap.lastT > 0 || snap.h.some(v => v !== 0)
    if (hasMemory) {
      const effectiveAwayMs = Math.max(0, awayMs)
      const savedStart = obj.visitStartMs
      if (
        typeof savedStart === 'number' &&
        Number.isFinite(savedStart) &&
        savedStart > 0 &&
        savedStart <= obj.savedAtMs &&
        (obj.savedAtMs - savedStart) / 1000 + 1e-3 >= snap.lastT
      ) {
        this.visitStartMs = Math.min(savedStart, nowMs - snap.lastT * 1000)
      } else {
        this.visitStartMs = nowMs - (snap.lastT * 1000 + effectiveAwayMs)
      }
    } else {
      this.visitStartMs = null
    }
    this.recent = []
    this.successStreak = 0
    this.cameraActive = false
    this.lastHoverStepMs = null
    this.hasEvaluated = false
    return true
  }

  reset(nowMs = Date.now()): void {
    this.feelings.reset()
    this.recent = []
    this.successStreak = 0
    this.cameraActive = false
    this.sleeping = false
    this.sleepTransition = false
    this.historyBias = { happy: 0, curious: 0 }
    this.visitStartMs = null
    this.lastHoverStepMs = null
    this.hasEvaluated = false
    this.earlyActivities = null
    const init = this.buildInitialState(nowMs)
    this.current3d = init.emotion3d
    this.current = init.moodState
  }

  /**
   * Records a user or room signal, maps it to a FeelingEvent step when applicable,
   * and evaluates PIP's 6D feelings + 2D mood.
   */
  recordActivity(signal: PipActivitySignal, internal: PipInternalState): PipMoodState {
    const now = signal.nowMs ?? Date.now()
    if (this.earlyActivities !== null && signal.kind !== 'tick' && this.earlyActivities.length < 64) {
      this.earlyActivities.push({ ...signal, nowMs: now })
    }
    this.pruneWindow(now)

    const event = this.toFeelingEvent(signal, now)
    if (signal.kind === 'prop_play') this.lastGame = signal.detail === 'pip_won' || signal.detail === 'you_won' ? signal.detail : null

    if (signal.kind !== 'tick') {
      if (signal.kind !== 'hover' || event !== null) {
        this.recent.push({ kind: signal.kind, atMs: now })
        if (this.recent.length > MAX_RECENT_EVENTS) this.recent.shift()
      }
    }

    this.updateActivityBookkeeping(signal.kind)

    const isSleeping = this.sleeping || signal.kind === 'rest'
    if (event !== null) {
      if (this.visitStartMs === null) {
        this.visitStartMs = now
      }
      const stepCtx = this.buildFeelingContext(internal, isSleeping, now, signal.hour)
      this.feelings.step(event, stepCtx)
      this.felt += 1
    }

    return this.evaluateInternal(
      internal,
      {
        idleSec: signal.idleSec ?? 0,
        isSleeping,
        nowMs: now,
        hour: signal.hour,
      },
      event !== null,
    )
  }

  evaluate(internal: PipInternalState, ctx: EmotionEvalContext = {}): PipMoodState {
    return this.evaluateInternal(internal, ctx, false)
  }

  private evaluateInternal(
    internal: PipInternalState,
    ctx: EmotionEvalContext,
    eventJustCame: boolean,
  ): PipMoodState {
    const now = ctx.nowMs ?? Date.now()
    const isSleeping = ctx.isSleeping ?? this.sleeping
    this.pruneWindow(now)

    const feelingCtx = this.buildFeelingContext(internal, isSleeping, now, ctx.hour)
    const feelings = this.feelings.peek(feelingCtx)
    const wasEvaluated = this.hasEvaluated

    const prevTop = this.current3d.emotion
    const forceSwitch = Boolean(ctx.force) || this.sleepTransition
    this.sleepTransition = false
    let nextTop = prevTop
    if (
      !wasEvaluated ||
      eventJustCame ||
      forceSwitch ||
      feelings.top === prevTop ||
      feelings.p[feelings.top] - feelings.p[prevTop] >= TOP_SWITCH_MARGIN
    ) {
      nextTop = feelings.top
    }

    const next3dSinceMs = wasEvaluated && nextTop === prevTop ? this.current3d.sinceMs : now
    const attribution = this.feelings.because(feelingCtx)
    const feelingsForReason: Feelings =
      nextTop === feelings.top
        ? feelings
        : { ...feelings, top: nextTop, second: secondEmotionFor(feelings.p, nextTop) }
    const reason = reasonFor(feelingsForReason, attribution, feelingCtx, this.lastGame)

    const { mood: nextMood, scores, intensity } = this.derive2dMood(
      feelings,
      nextTop,
      internal,
      isSleeping,
      now,
      !wasEvaluated || eventJustCame || forceSwitch,
    )

    const nextMoodSinceMs = wasEvaluated && nextMood === this.current.mood ? this.current.sinceMs : now
    this.hasEvaluated = true
    this.current3d = {
      emotion: nextTop,
      reason,
      sinceMs: next3dSinceMs,
    }
    this.current = {
      mood: nextMood,
      intensity,
      scores,
      reason,
      sinceMs: nextMoodSinceMs,
      emotion3d: { ...this.current3d, reason: { ...this.current3d.reason } },
      feelings: cloneFeelings(feelings),
    }
    return this.getState()
  }

  private toFeelingEvent(signal: PipActivitySignal, nowMs: number): FeelingEvent | null {
    if (signal.kind === 'tick') return null
    if (signal.kind === 'prop_play' && signal.detail === 'lamp') return 'prop_lamp'
    if (signal.kind === 'hover') {
      if (this.lastHoverStepMs !== null && nowMs - this.lastHoverStepMs < HOVER_COOLDOWN_MS) {
        return null
      }
      this.lastHoverStepMs = nowMs
      return 'hover'
    }
    return signal.kind
  }

  private updateActivityBookkeeping(kind: PipActivityKind): void {
    switch (kind) {
      case 'rest':
        this.sleeping = true
        break
      case 'wake':
        this.sleeping = false
        break
      case 'camera_start':
        this.sleeping = false
        this.cameraActive = true
        break
      case 'camera_stop':
        this.cameraActive = false
        break
      case 'suggestion_accept':
      case 'command_ok':
        this.sleeping = false
        this.successStreak += 1
        break
      case 'command_err':
      case 'feedback_neg':
        this.sleeping = false
        this.successStreak = 0
        break
      case 'tick':
      case 'lighting_night':
      case 'lighting_day':
      case 'room_exit':
      case 'workspace_close':
      case 'hover':
      case 'ignored':
      case 'suggestion_dismiss':
        break
      default:
        this.sleeping = false
        break
    }
  }

  private buildFeelingContext(
    internal: PipInternalState,
    isSleeping: boolean,
    nowMs: number,
    hourOverride?: number,
  ): FeelingContext {
    const t = this.visitStartMs === null ? 0 : Math.max(0, (nowMs - this.visitStartMs) / 1000)
    return {
      t,
      energy: internal.energy,
      asleep: isSleeping,
      familiarity: this.friendshipFamiliarity ?? internal.familiarity,
      hour: hourOverride ?? this.hourOf(nowMs),
    }
  }

  private derive2dMood(
    feelings: Feelings,
    top3d: Pip3DEmotionId,
    internal: PipInternalState,
    isSleeping: boolean,
    nowMs: number,
    allowImmediateSplit: boolean,
  ): { mood: PipMoodId; scores: PipMoodScores; intensity: number } {
    const novelty = this.computeNovelty(nowMs)
    const energy = internal.energy
    const boredom = internal.boredom

    const curiousBoost = this.hasRecentKind(nowMs, ['camera_start', 'pip_command', 'mischief_knock', 'wake'], 25_000) ? 0.14 : 0
    const curiousScore = clamp01(
      internal.curiosity * 0.54 +
        novelty * 0.26 +
        curiousBoost +
        this.historyBias.curious +
        (this.cameraActive ? 0.14 : 0) +
        internal.attention * 0.14 -
        (isSleeping ? 0.45 : 0) -
        (internal.anger > 0.3 ? 0.25 : 0) -
        (energy < 0.3 ? (0.3 - energy) * 0.8 : 0) -
        boredom * 0.22,
    )

    const streakBonus = Math.min(0.18, this.successStreak * 0.05)
    const happyBoost = this.hasRecentKind(
      nowMs,
      ['head_pat', 'feedback_pos', 'gesture_ok', 'suggestion_accept', 'mischief_righted', 'hide_seek'],
      45_000,
    )
      ? 0.24
      : 0
    const happyScore = clamp01(
      internal.playfulness * 0.38 +
        internal.confidence * 0.24 +
        internal.familiarity * 0.14 +
        streakBonus +
        happyBoost +
        this.historyBias.happy -
        (isSleeping ? 0.45 : 0) -
        internal.anger * 0.55 -
        boredom * 0.28 -
        (1 - energy) * 0.32,
    )

    let mood: PipMoodId
    if (top3d === 'sleepy') {
      mood = 'tired'
    } else if (top3d === 'sad' || top3d === 'sulky') {
      mood = 'bored'
    } else {
      const preferred: PipMoodId = curiousScore > happyScore ? 'curious' : 'happy'
      const prev = this.current?.mood
      if (
        !allowImmediateSplit &&
        (prev === 'happy' || prev === 'curious') &&
        preferred !== prev &&
        Math.abs(curiousScore - happyScore) < TOP_SWITCH_MARGIN
      ) {
        mood = prev
      } else {
        mood = preferred
      }
    }

    const posMass = clamp01(feelings.p.happy + feelings.p.excited + feelings.p.shy)
    const maxHC = Math.max(happyScore, curiousScore, 0.001)
    const scores: PipMoodScores = {
      happy: clamp01(posMass * (happyScore / maxHC)),
      curious: clamp01(posMass * (curiousScore / maxHC)),
      bored: clamp01(feelings.p.sad + feelings.p.sulky),
      tired: clamp01(feelings.p.sleepy),
    }

    // Guarantee scores strictly agree with mood (e.g. when a 3-emotion bucket sum exceeds a single top emotion).
    const activeScore = scores[mood]
    for (const id of PIP_MOOD_IDS) {
      if (id !== mood && scores[id] > activeScore) {
        scores[id] = clamp01(Math.max(0, activeScore - 0.01))
      }
    }

    return {
      mood,
      scores,
      intensity: scores[mood],
    }
  }

  private pruneWindow(nowMs: number): void {
    const cutoff = nowMs - RECENT_WINDOW_MS
    while (this.recent.length > 0 && this.recent[0].atMs < cutoff) {
      this.recent.shift()
    }
  }

  private hasRecentKind(nowMs: number, kinds: readonly PipActivityKind[], maxAgeMs: number): boolean {
    const cutoff = nowMs - maxAgeMs
    return this.recent.some(e => e.atMs >= cutoff && kinds.includes(e.kind))
  }

  private computeNovelty(nowMs: number): number {
    const cutoff = nowMs - RECENT_WINDOW_MS
    let novelHits = 0
    for (const entry of this.recent) {
      if (
        entry.atMs >= cutoff &&
        (entry.kind === 'camera_start' ||
          entry.kind === 'room_enter' ||
          entry.kind === 'workspace_open' ||
          entry.kind === 'gesture_ok' ||
          entry.kind === 'hover')
      ) {
        novelHits += 1
      }
    }
    return Math.min(1, novelHits * 0.28)
  }
}
