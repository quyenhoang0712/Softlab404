/**
 * Pure rock-paper-scissors state machine with injected clock and RNG.
 * Best of 5 (first to 3 wins), "oẳn - tù - tì" / "rock - paper - scissors" countdown,
 * then a capture window that ends once a hand has held its sign, or on the steadiest seen (friendly retry if none),
 * and strict pre-window commitment so PIP never peeks at or cheats against the player's hand.
 */

import { handSignToRps, type HandSign, type RpsSign } from './handSigns.ts'
import {
  createRpsLearner,
  resolveRpsRound,
  type DetectedHabit,
  type RpsLearner,
  type RpsRoundResult,
} from './rpsLearner.ts'

export type { HandSign, RpsSign } from './handSigns.ts'
export {
  RPS_SIGNS,
  RPS_STORAGE_KEY,
  RPS_STORAGE_VERSION,
  RpsLearner,
  counterSign,
  createRpsLearner,
  loadRpsLearner,
  resolveRpsRound,
  sanitizeLearnerSnapshot,
  saveRpsLearner,
  type DetectedHabit,
  type HabitKind,
  type RpsLearnerSnapshot,
  type RpsRoundResult,
  type StorageLike,
} from './rpsLearner.ts'

export type RpsPhase = 'idle' | 'countdown' | 'window' | 'reveal' | 'match_over'
export type RpsOutcome = RpsRoundResult | 'retry'
export type RpsBeatIndex = 0 | 1 | 2

export const RPS_BEATS = {
  vi: ['Oẳn…', 'Tù…', 'Tì!'],
  en: ['Rock…', 'Paper…', 'Scissors!'],
} as const

export const RPS_SIGN_LABELS: Readonly<Record<RpsSign, { readonly vi: string; readonly en: string }>> = {
  rock: { vi: 'Búa', en: 'Rock' },
  paper: { vi: 'Bao', en: 'Paper' },
  scissors: { vi: 'Kéo', en: 'Scissors' },
}

export interface RpsConfig {
  /** Best-of-N match length (default 5 -> first to 3 wins). */
  bestOf?: number
  /** Duration of each countdown beat in ms. */
  beatMs?: number
  /** Longest the hand is read after the last beat, in ms. */
  windowMs?: number
  /** From the last beat, ms in which the hand is still changing and is not read. */
  settleMs?: number
  /** A sign held this long is the player's: the window ends there. */
  holdMs?: number
  /** Pause showing the round outcome before auto-advancing or manual next. */
  revealMs?: number
}

export interface RpsCommitment {
  readonly round: number
  readonly committedAt: number
  readonly windowOpensAt: number
  readonly locked: boolean
}

export interface RpsSnapshot {
  readonly phase: RpsPhase
  readonly round: number
  readonly bestOf: number
  readonly winsNeeded: number
  readonly beat: RpsBeatIndex | null
  readonly windowRemainingMs: number
  readonly windowProgress: number
  readonly pipScore: number
  readonly playerScore: number
  readonly pipSign: RpsSign | null
  readonly playerSign: RpsSign | null
  readonly outcome: RpsOutcome | null
  readonly matchWinner: 'pip' | 'player' | null
  /** Picked with a button or key while PIP still counts; it is played on the last beat. */
  readonly chosenSign: RpsSign | null
  /** Live candidate seen inside the capture window (for subtle UI feedback). */
  readonly seenSign: RpsSign | null
  readonly commitment: RpsCommitment | null
  readonly habit: DetectedHabit | null
  /** Increments once whenever a round or match outcome resolves (used for polite one-time announcements). */
  readonly resultSeq: number
}

interface WindowTally {
  frames: number
  confSum: number
  maxStreak: number
}

export interface CreateRpsGameOptions {
  clock?: () => number
  random?: () => number
  learner?: RpsLearner
  config?: RpsConfig
}

const DEFAULT_BEST_OF = 5
const DEFAULT_BEAT_MS = 850
const DEFAULT_WINDOW_MS = 3000
const DEFAULT_SETTLE_MS = 350
const DEFAULT_HOLD_MS = 700
const DEFAULT_REVEAL_MS = 3600
/** Rounds in a row without a hand before the game waits to be asked: nobody may be there. */
const MAX_RETRIES = 2
/** A second press this soon after a result is the first one's echo, not the next round's choice. */
const ECHO_MS = 350

export class RpsGame {
  private readonly clock: () => number
  private readonly random: () => number
  readonly learner: RpsLearner
  private readonly bestOf: number
  private readonly winsNeeded: number
  private readonly beatMs: number
  private readonly windowMs: number
  private readonly settleMs: number
  private readonly holdMs: number
  private readonly revealMs: number

  private phase: RpsPhase = 'idle'
  private round = 0
  private phaseStartedAt = 0
  private windowOpensAt = 0
  private windowEndsAt = 0

  private pipScore = 0
  private playerScore = 0
  private matchWinner: 'pip' | 'player' | null = null

  // PIP's committed move for the current round, locked before the window opens.
  private committedPipSign: RpsSign | null = null
  private committedAt = 0
  private revealedPipSign: RpsSign | null = null
  private playerSign: RpsSign | null = null
  private chosenSign: RpsSign | null = null
  private outcome: RpsOutcome | null = null
  private resultSeq = 0
  private handsSeen = true
  private retries = 0

  // Capture-window voting state: steadiest sign (longest streak, then confidence sum) wins.
  private tallies: Record<RpsSign, WindowTally> = {
    rock: { frames: 0, confSum: 0, maxStreak: 0 },
    paper: { frames: 0, confSum: 0, maxStreak: 0 },
    scissors: { frames: 0, confSum: 0, maxStreak: 0 },
  }
  private currentStreakSign: RpsSign | null = null
  private currentStreakLen = 0
  private currentStreakSince = 0
  private lastSeenSign: RpsSign | null = null
  private lastHabit: DetectedHabit | null = null

  constructor(options: CreateRpsGameOptions = {}) {
    this.clock = options.clock ?? (() => Date.now())
    this.random = options.random ?? Math.random
    this.learner = options.learner ?? createRpsLearner()
    const cfg = options.config ?? {}
    this.bestOf = Math.max(1, Math.round(cfg.bestOf ?? DEFAULT_BEST_OF) | 1)
    this.winsNeeded = Math.ceil(this.bestOf / 2)
    this.beatMs = Math.max(150, cfg.beatMs ?? DEFAULT_BEAT_MS)
    this.windowMs = Math.max(250, cfg.windowMs ?? DEFAULT_WINDOW_MS)
    this.settleMs = Math.max(0, cfg.settleMs ?? DEFAULT_SETTLE_MS)
    this.holdMs = Math.max(0, cfg.holdMs ?? DEFAULT_HOLD_MS)
    this.revealMs = Math.max(400, cfg.revealMs ?? DEFAULT_REVEAL_MS)
  }

  /** Whether a camera reads the hand. Without one a round waits for a press, and the next does not begin by itself. */
  setCamera(ready: boolean, now = this.clock()): void {
    if (this.handsSeen === ready) return
    this.handsSeen = ready
    if (this.phase === 'countdown' || this.phase === 'window') {
      this.windowEndsAt = ready ? Math.max(this.windowOpensAt, now) + this.windowMs : Infinity
    }
  }

  /** Whether time alone will change anything. */
  isTimed(): boolean {
    if (this.phase === 'countdown') return true
    if (this.phase === 'window') return this.handsSeen
    return this.phase === 'reveal' && this.handsSeen && this.retries < MAX_RETRIES
  }

  /** Starts a fresh best-of-5 match and immediately begins round 1 countdown. */
  startMatch(now = this.clock()): RpsSnapshot {
    this.pipScore = 0
    this.playerScore = 0
    this.round = 0
    this.retries = 0
    this.matchWinner = null
    this.lastHabit = null
    this.learner.resetSessionHistory()
    return this.beginRound(now)
  }

  /** Quick rematch after a finished match (or restarts cleanly from any phase). */
  rematch(now = this.clock()): RpsSnapshot {
    return this.startMatch(now)
  }

  /** Returns to idle without mutating learned counts. */
  stop(): RpsSnapshot {
    this.phase = 'idle'
    this.committedPipSign = null
    this.revealedPipSign = null
    this.playerSign = null
    this.outcome = null
    this.resetWindowTallies()
    return this.getSnapshot()
  }

  /** Starts the next round (or retries the same round after a 'retry'). */
  nextRound(now = this.clock()): RpsSnapshot {
    if (this.phase === 'match_over') return this.startMatch(now)
    this.retries = 0
    return this.beginRound(now)
  }

  private beginRound(now: number): RpsSnapshot {
    this.round += 1
    this.phase = 'countdown'
    this.phaseStartedAt = now
    this.windowOpensAt = now + this.beatMs * 3
    this.windowEndsAt = this.handsSeen ? this.windowOpensAt + this.windowMs : Infinity

    // Fair play: PIP chooses and locks its sign BEFORE the capture window ever opens.
    this.committedPipSign = this.learner.choosePipSign(this.random)
    this.committedAt = now
    this.revealedPipSign = null
    this.playerSign = null
    this.outcome = null
    this.resetWindowTallies()
    return this.getSnapshot(now)
  }

  private resetWindowTallies(): void {
    this.tallies.rock = { frames: 0, confSum: 0, maxStreak: 0 }
    this.tallies.paper = { frames: 0, confSum: 0, maxStreak: 0 }
    this.tallies.scissors = { frames: 0, confSum: 0, maxStreak: 0 }
    this.currentStreakSign = null
    this.currentStreakLen = 0
    this.lastSeenSign = null
    this.chosenSign = null
  }

  /**
   * Feeds a live camera hand sign during the capture window.
   * Ignored outside the window and while the hand still changes; never influences PIP's already-committed sign.
   */
  observeHand(sign: HandSign, confidence: number, now = this.clock()): RpsSnapshot {
    this.tick(now)
    if (this.phase !== 'window' || now < this.windowOpensAt + this.settleMs) return this.getSnapshot(now)

    const rps = handSignToRps(sign)
    const safeConf = Number.isFinite(confidence) ? Math.max(0, Math.min(1, confidence)) : 0
    if (!rps || safeConf <= 0) {
      this.currentStreakSign = null
      this.currentStreakLen = 0
      return this.getSnapshot(now)
    }

    this.lastSeenSign = rps
    if (this.currentStreakSign === rps) {
      this.currentStreakLen += 1
    } else {
      this.currentStreakSign = rps
      this.currentStreakLen = 1
      this.currentStreakSince = now
    }
    const tally = this.tallies[rps]
    tally.frames += 1
    tally.confSum += safeConf
    if (this.currentStreakLen > tally.maxStreak) {
      tally.maxStreak = this.currentStreakLen
    }
    if (now - this.currentStreakSince >= this.holdMs) this.resolveWithPlayerSign(rps, now)
    return this.getSnapshot(now)
  }

  /**
   * Keyboard / button fallback (keys 1, 2, 3 or the three buttons): plays the exact same
   * game and learner against PIP's pre-committed sign. PIP counts every round: a sign picked before the
   * last beat waits for it, and can be changed until then.
   */
  submitChoice(sign: RpsSign, now = this.clock()): RpsSnapshot {
    this.tick(now)
    if ((this.phase === 'reveal' || this.phase === 'match_over') && now - this.phaseStartedAt < ECHO_MS) return this.getSnapshot(now)
    if (this.phase === 'idle' || this.phase === 'match_over') {
      this.startMatch(now)
    } else if (this.phase === 'reveal') {
      this.beginRound(now)
    }
    // At this point phase is 'countdown' or 'window' and PIP's sign is already committed.
    if (this.phase === 'countdown') this.chosenSign = sign
    else this.resolveWithPlayerSign(sign, now)
    return this.getSnapshot(now)
  }

  /** Advances phase timers deterministically based on `now`. */
  tick(now = this.clock()): RpsSnapshot {
    if (this.phase === 'countdown') {
      if (this.chosenSign && now >= this.windowOpensAt) {
        this.resolveWithPlayerSign(this.chosenSign, now)
      } else if (now >= this.windowEndsAt) {
        this.phase = 'window'
        this.finishWindow(now)
      } else if (now >= this.windowOpensAt) {
        this.phase = 'window'
      }
    } else if (this.phase === 'window') {
      if (now >= this.windowEndsAt) {
        this.finishWindow(now)
      }
    } else if (this.phase === 'reveal') {
      if (this.isTimed() && now - this.phaseStartedAt >= this.revealMs) {
        this.beginRound(now)
      }
    }
    return this.getSnapshot(now)
  }

  private pickSteadiestSign(): RpsSign | null {
    let best: RpsSign | null = null
    let bestStreak = 0
    let bestConf = 0
    let bestFrames = 0

    for (const sign of ['rock', 'paper', 'scissors'] as const) {
      const t = this.tallies[sign]
      if (t.frames === 0) continue
      const better =
        best === null ||
        t.maxStreak > bestStreak ||
        (t.maxStreak === bestStreak && t.confSum > bestConf) ||
        (t.maxStreak === bestStreak && t.confSum === bestConf && t.frames > bestFrames)
      if (better) {
        best = sign
        bestStreak = t.maxStreak
        bestConf = t.confSum
        bestFrames = t.frames
      }
    }
    return best
  }

  private finishWindow(now: number): void {
    const picked = this.pickSteadiestSign()
    if (!picked) {
      // Nothing sure seen in the window: friendly retry, not a loss, no learner update.
      this.playerSign = null
      this.revealedPipSign = null
      this.outcome = 'retry'
      this.retries += 1
      this.phase = 'reveal'
      this.phaseStartedAt = now
      this.resultSeq += 1
      return
    }
    this.resolveWithPlayerSign(picked, now)
  }

  private resolveWithPlayerSign(player: RpsSign, now: number): void {
    const pip = this.committedPipSign ?? this.learner.choosePipSign(this.random)
    const result = resolveRpsRound(player, pip)

    this.revealedPipSign = pip
    this.playerSign = player
    this.outcome = result
    this.retries = 0
    this.resultSeq += 1
    this.learner.observeRound(player, result)

    if (result === 'pip_win') this.pipScore += 1
    else if (result === 'player_win') this.playerScore += 1

    if (this.pipScore >= this.winsNeeded || this.playerScore >= this.winsNeeded) {
      this.matchWinner = this.pipScore >= this.winsNeeded ? 'pip' : 'player'
      this.phase = 'match_over'
      this.phaseStartedAt = now
      this.learner.recordMatchComplete()
      this.lastHabit = this.learner.detectHabit()
    } else {
      this.phase = 'reveal'
      this.phaseStartedAt = now
      this.lastHabit = this.learner.detectHabit()
    }
  }

  /**
   * Read-only view of the current game state. During countdown/window `pipSign` stays null
   * (hidden until reveal), while `commitment.locked` confirms PIP has already committed.
   */
  getSnapshot(now = this.clock()): RpsSnapshot {
    let beat: RpsBeatIndex | null = null
    if (this.phase === 'countdown') {
      const elapsed = Math.max(0, now - this.phaseStartedAt)
      const idx = Math.min(2, Math.floor(elapsed / this.beatMs))
      beat = idx as RpsBeatIndex
    }

    const windowRemainingMs =
      this.phase === 'window' ? Math.max(0, this.windowEndsAt - now) : 0
    const windowProgress =
      this.phase === 'window'
        ? Math.max(0, Math.min(1, (now - this.windowOpensAt) / this.windowMs))
        : 0

    const commitment: RpsCommitment | null =
      this.committedPipSign !== null
        ? {
            round: this.round,
            committedAt: this.committedAt,
            windowOpensAt: this.windowOpensAt,
            locked: true,
          }
        : null

    return {
      phase: this.phase,
      round: this.round,
      bestOf: this.bestOf,
      winsNeeded: this.winsNeeded,
      beat,
      windowRemainingMs,
      windowProgress,
      pipScore: this.pipScore,
      playerScore: this.playerScore,
      pipSign: this.phase === 'reveal' || this.phase === 'match_over' ? this.revealedPipSign : null,
      playerSign: this.playerSign,
      outcome: this.outcome,
      matchWinner: this.matchWinner,
      chosenSign: this.phase === 'countdown' ? this.chosenSign : null,
      seenSign: this.phase === 'window' ? this.lastSeenSign : null,
      commitment,
      habit: this.lastHabit,
      resultSeq: this.resultSeq,
    }
  }
}

export function createRpsGame(options?: CreateRpsGameOptions): RpsGame {
  return new RpsGame(options)
}
