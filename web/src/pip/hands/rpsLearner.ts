/**
 * Online habit learner and bounded local storage for PIP's rock-paper-scissors game.
 * Combines low-order Markov contexts (unigram, order-1, order-2) and an outcome-conditioned
 * shift model (win-stay / lose-shift) with exponential decay and uniform priors.
 * Stores only bounded numeric counts on this device — never pictures, landmarks, or typed text.
 */

import type { RpsSign } from './handSigns.ts'

export const RPS_SIGNS: readonly RpsSign[] = ['rock', 'paper', 'scissors'] as const
export type RpsRoundResult = 'pip_win' | 'player_win' | 'draw'

export type HabitKind =
  | 'favorite_rock'
  | 'favorite_paper'
  | 'favorite_scissors'
  | 'repeat_after_win'
  | 'repeat_often'
  | 'shift_after_loss'
  | 'cycle_rps'

export interface DetectedHabit {
  readonly kind: HabitKind
  /** Empirical support share in [0, 1] from the decayed counts. */
  readonly share: number
  readonly effectiveSamples: number
}

export interface RpsLearnerSnapshot {
  readonly version: number
  readonly totalRounds: number
  readonly totalMatches: number
  readonly pipWins: number
  readonly playerWins: number
  readonly draws: number
  readonly unigram: readonly [number, number, number]
  readonly order1: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ]
  readonly order2: readonly (readonly [number, number, number])[]
  readonly outcomeShift: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ]
  readonly weights: readonly [number, number, number, number]
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const RPS_STORAGE_KEY = 'softlab.pip.rps.v1'
export const RPS_STORAGE_VERSION = 1
const MAX_STORAGE_BYTES = 4096
const MAX_COUNT = 100
const MAX_STAT = 100_000
const MIN_WEIGHT = 0.1
const MAX_WEIGHT = 8

const DECAY_GLOBAL = 0.96
const DECAY_CONTEXT = 0.92
const PRIOR = 0.5
const EXPLORATION_RATE = 0.22
const MIN_EDGE = 0.05

type Triple = [number, number, number]

function zeroTriple(): Triple {
  return [0, 0, 0]
}

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo
  return n < lo ? lo : n > hi ? hi : n
}

function signIndex(sign: RpsSign): 0 | 1 | 2 {
  return sign === 'rock' ? 0 : sign === 'paper' ? 1 : 2
}

function outcomeIndex(result: RpsRoundResult): 0 | 1 | 2 {
  return result === 'player_win' ? 0 : result === 'pip_win' ? 1 : 2
}

/** What beats `sign` (rock -> paper -> scissors -> rock). */
export function counterSign(sign: RpsSign): RpsSign {
  return sign === 'rock' ? 'paper' : sign === 'paper' ? 'scissors' : 'rock'
}

/** Resolves a single RPS round from PIP's and the visitor's signs. */
export function resolveRpsRound(player: RpsSign, pip: RpsSign): RpsRoundResult {
  if (player === pip) return 'draw'
  if (
    (player === 'rock' && pip === 'scissors') ||
    (player === 'paper' && pip === 'rock') ||
    (player === 'scissors' && pip === 'paper')
  ) {
    return 'player_win'
  }
  return 'pip_win'
}

function normalizeTriple(counts: readonly [number, number, number]): [number, number, number] {
  const s0 = counts[0] + PRIOR
  const s1 = counts[1] + PRIOR
  const s2 = counts[2] + PRIOR
  const total = s0 + s1 + s2
  return [s0 / total, s1 / total, s2 / total]
}

function rowSum(row: readonly [number, number, number]): number {
  return row[0] + row[1] + row[2]
}

function sanitizeTriple(raw: unknown): Triple | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null
  const out: Triple = [0, 0, 0]
  for (let i = 0; i < 3; i++) {
    const v = raw[i]
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null
    out[i] = clamp(v, 0, MAX_COUNT)
  }
  return out
}

function sanitizeMatrix(raw: unknown, rows: number): Triple[] | null {
  if (!Array.isArray(raw) || raw.length !== rows) return null
  const out: Triple[] = []
  for (let i = 0; i < rows; i++) {
    const row = sanitizeTriple(raw[i])
    if (!row) return null
    out.push(row)
  }
  return out
}

function sanitizeStat(raw: unknown, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return fallback
  return Math.min(MAX_STAT, Math.floor(raw))
}

/**
 * Validates and bounds an untrusted persisted payload. Preserves valid fields from older
 * or partial versions rather than wiping everything when one optional field is missing.
 */
export function sanitizeLearnerSnapshot(raw: unknown): RpsLearnerSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  if (obj.version !== undefined && (typeof obj.version !== 'number' || !Number.isInteger(obj.version) || obj.version < 1)) {
    return null
  }

  const unigram = sanitizeTriple(obj.unigram) ?? zeroTriple()
  const order1 = sanitizeMatrix(obj.order1, 3) ?? [zeroTriple(), zeroTriple(), zeroTriple()]
  const order2 = sanitizeMatrix(obj.order2, 9) ?? Array.from({ length: 9 }, zeroTriple)
  const outcomeShift = sanitizeMatrix(obj.outcomeShift, 3) ?? [zeroTriple(), zeroTriple(), zeroTriple()]

  let weights: [number, number, number, number] = [1, 1, 1, 1]
  if (Array.isArray(obj.weights) && obj.weights.length === 4) {
    const parsed = obj.weights.map(w =>
      typeof w === 'number' && Number.isFinite(w) ? clamp(w, MIN_WEIGHT, MAX_WEIGHT) : 1,
    )
    weights = [parsed[0], parsed[1], parsed[2], parsed[3]]
  }

  const totalRounds = sanitizeStat(obj.totalRounds, 0)
  const totalMatches = sanitizeStat(obj.totalMatches, 0)
  const pipWins = sanitizeStat(obj.pipWins, 0)
  const playerWins = sanitizeStat(obj.playerWins, 0)
  const draws = sanitizeStat(obj.draws, 0)

  // Reject completely unrelated objects that contain none of our expected fields.
  const hasKnownField =
    obj.unigram !== undefined ||
    obj.order1 !== undefined ||
    obj.totalRounds !== undefined ||
    obj.totalMatches !== undefined
  if (!hasKnownField) return null

  return {
    version: RPS_STORAGE_VERSION,
    totalRounds,
    totalMatches,
    pipWins,
    playerWins,
    draws,
    unigram,
    order1: [order1[0], order1[1], order1[2]],
    order2,
    outcomeShift: [outcomeShift[0], outcomeShift[1], outcomeShift[2]],
    weights,
  }
}

export class RpsLearner {
  private totalRounds = 0
  private totalMatches = 0
  private pipWins = 0
  private playerWins = 0
  private draws = 0
  private unigram: Triple = zeroTriple()
  private order1: [Triple, Triple, Triple] = [zeroTriple(), zeroTriple(), zeroTriple()]
  private order2: Triple[] = Array.from({ length: 9 }, zeroTriple)
  private outcomeShift: [Triple, Triple, Triple] = [zeroTriple(), zeroTriple(), zeroTriple()]
  private weights: [number, number, number, number] = [1, 1, 1, 1]

  // Short in-session history (not persisted): only the last two player signs and last outcome.
  private prevPlayer: 0 | 1 | 2 | null = null
  private prev2Player: 0 | 1 | 2 | null = null
  private prevOutcome: 0 | 1 | 2 | null = null

  constructor(initial?: unknown) {
    if (initial !== undefined) this.importSnapshot(initial)
  }

  resetSessionHistory(): void {
    this.prevPlayer = null
    this.prev2Player = null
    this.prevOutcome = null
  }

  resetAll(): void {
    this.totalRounds = 0
    this.totalMatches = 0
    this.pipWins = 0
    this.playerWins = 0
    this.draws = 0
    this.unigram = zeroTriple()
    this.order1 = [zeroTriple(), zeroTriple(), zeroTriple()]
    this.order2 = Array.from({ length: 9 }, zeroTriple)
    this.outcomeShift = [zeroTriple(), zeroTriple(), zeroTriple()]
    this.weights = [1, 1, 1, 1]
    this.resetSessionHistory()
  }

  /** Predicts the player's next sign probabilities [rock, paper, scissors]. Starts strictly uniform. */
  predictPlayer(): [number, number, number] {
    const mix: [number, number, number] = [0.25 / 3, 0.25 / 3, 0.25 / 3]

    const addExpert = (expertIdx: 0 | 1 | 2 | 3, probs: [number, number, number], sum: number) => {
      if (sum <= 0) return
      const support = sum / (sum + 1.5)
      const w = this.weights[expertIdx] * support
      mix[0] += w * probs[0]
      mix[1] += w * probs[1]
      mix[2] += w * probs[2]
    }

    addExpert(0, normalizeTriple(this.unigram), rowSum(this.unigram))

    if (this.prevPlayer !== null) {
      const r1 = this.order1[this.prevPlayer]
      addExpert(1, normalizeTriple(r1), rowSum(r1))
    }

    if (this.prev2Player !== null && this.prevPlayer !== null) {
      const r2 = this.order2[this.prev2Player * 3 + this.prevPlayer]
      addExpert(2, normalizeTriple(r2), rowSum(r2))
    }

    if (this.prevPlayer !== null && this.prevOutcome !== null) {
      const rs = this.outcomeShift[this.prevOutcome]
      const shiftProbs = normalizeTriple(rs)
      // Map relative shifts (0=stay, 1=+1, 2=+2) back into absolute [rock, paper, scissors].
      const absProbs: [number, number, number] = [0, 0, 0]
      absProbs[this.prevPlayer] = shiftProbs[0]
      absProbs[(this.prevPlayer + 1) % 3] = shiftProbs[1]
      absProbs[(this.prevPlayer + 2) % 3] = shiftProbs[2]
      addExpert(3, absProbs, rowSum(rs))
    }

    const total = mix[0] + mix[1] + mix[2]
    return [mix[0] / total, mix[1] / total, mix[2] / total]
  }

  /**
   * Picks PIP's next sign BEFORE the player's window opens.
   * Plays the expected-value counter most of the time, mixing in uniform random play so PIP stays beatable.
   */
  choosePipSign(random: () => number = Math.random): RpsSign {
    const [pRock, pPaper, pScissors] = this.predictPlayer()
    const ev: [number, number, number] = [
      pScissors - pPaper, // rock beats scissors, loses to paper
      pRock - pScissors,  // paper beats rock, loses to scissors
      pPaper - pRock,     // scissors beats paper, loses to rock
    ]
    const maxEv = Math.max(ev[0], ev[1], ev[2])
    const minEv = Math.min(ev[0], ev[1], ev[2])

    const rExplore = clamp(random(), 0, 0.999999)
    if (maxEv - minEv < MIN_EDGE || rExplore < EXPLORATION_RATE) {
      const rPick = clamp(random(), 0, 0.999999)
      return RPS_SIGNS[Math.floor(rPick * 3)]
    }

    const best: RpsSign[] = []
    for (let i = 0; i < 3; i++) {
      if (maxEv - ev[i] <= 1e-6) best.push(RPS_SIGNS[i])
    }
    if (best.length === 1) return best[0]
    const rTie = clamp(random(), 0, 0.999999)
    return best[Math.floor(rTie * best.length)]
  }

  /** Updates counts and expert weights after a round finishes. */
  observeRound(playerSign: RpsSign, result: RpsRoundResult): void {
    const pIdx = signIndex(playerSign)
    const oIdx = outcomeIndex(result)

    // 1) Score each active expert BEFORE updating its counts so weights reflect true out-of-sample accuracy.
    const updateWeight = (expertIdx: 0 | 1 | 2 | 3, probs: [number, number, number], sum: number) => {
      if (sum < 0.8) return
      const surprise = probs[pIdx] - 1 / 3
      const next = Math.pow(this.weights[expertIdx], 0.95) * Math.exp(0.95 * surprise)
      this.weights[expertIdx] = clamp(next, MIN_WEIGHT, MAX_WEIGHT)
    }

    updateWeight(0, normalizeTriple(this.unigram), rowSum(this.unigram))
    if (this.prevPlayer !== null) {
      const r1 = this.order1[this.prevPlayer]
      updateWeight(1, normalizeTriple(r1), rowSum(r1))
    }
    if (this.prev2Player !== null && this.prevPlayer !== null) {
      const r2 = this.order2[this.prev2Player * 3 + this.prevPlayer]
      updateWeight(2, normalizeTriple(r2), rowSum(r2))
    }
    if (this.prevPlayer !== null && this.prevOutcome !== null) {
      const rs = this.outcomeShift[this.prevOutcome]
      const shiftProbs = normalizeTriple(rs)
      const shift = ((pIdx - this.prevPlayer + 3) % 3) as 0 | 1 | 2
      const absProbs: [number, number, number] = [0, 0, 0]
      absProbs[pIdx] = shiftProbs[shift]
      updateWeight(3, absProbs, rowSum(rs))
    }

    // 2) Decay and increment matching context counts (keeps counts bounded and adaptive).
    for (let i = 0; i < 3; i++) this.unigram[i] = clamp(this.unigram[i] * DECAY_GLOBAL, 0, MAX_COUNT)
    this.unigram[pIdx] = clamp(this.unigram[pIdx] + 1, 0, MAX_COUNT)

    if (this.prevPlayer !== null) {
      const r1 = this.order1[this.prevPlayer]
      for (let i = 0; i < 3; i++) r1[i] = clamp(r1[i] * DECAY_CONTEXT, 0, MAX_COUNT)
      r1[pIdx] = clamp(r1[pIdx] + 1, 0, MAX_COUNT)
    }

    if (this.prev2Player !== null && this.prevPlayer !== null) {
      const r2 = this.order2[this.prev2Player * 3 + this.prevPlayer]
      for (let i = 0; i < 3; i++) r2[i] = clamp(r2[i] * DECAY_CONTEXT, 0, MAX_COUNT)
      r2[pIdx] = clamp(r2[pIdx] + 1, 0, MAX_COUNT)
    }

    if (this.prevPlayer !== null && this.prevOutcome !== null) {
      const shift = ((pIdx - this.prevPlayer + 3) % 3) as 0 | 1 | 2
      const rs = this.outcomeShift[this.prevOutcome]
      for (let i = 0; i < 3; i++) rs[i] = clamp(rs[i] * DECAY_CONTEXT, 0, MAX_COUNT)
      rs[shift] = clamp(rs[shift] + 1, 0, MAX_COUNT)
    }

    // 3) Advance counters and session history.
    this.totalRounds = Math.min(MAX_STAT, this.totalRounds + 1)
    if (result === 'pip_win') this.pipWins = Math.min(MAX_STAT, this.pipWins + 1)
    else if (result === 'player_win') this.playerWins = Math.min(MAX_STAT, this.playerWins + 1)
    else this.draws = Math.min(MAX_STAT, this.draws + 1)

    this.prev2Player = this.prevPlayer
    this.prevPlayer = pIdx
    this.prevOutcome = oIdx
  }

  recordMatchComplete(): void {
    this.totalMatches = Math.min(MAX_STAT, this.totalMatches + 1)
  }

  /**
   * Returns a teasingly observable player habit ONLY when enough games have been played
   * and the decayed counts strongly support it (never fabricates habits against random play).
   */
  detectHabit(): DetectedHabit | null {
    if (this.totalMatches < 2 || this.totalRounds < 8) return null

    let best: DetectedHabit | null = null
    const consider = (kind: HabitKind, share: number, effectiveSamples: number) => {
      if (!best || share > best.share) {
        best = { kind, share, effectiveSamples }
      }
    }

    // 1) Favorite sign bias (e.g. throws rock more than half the time).
    const uniSum = rowSum(this.unigram)
    if (uniSum >= 6) {
      const kinds: readonly HabitKind[] = ['favorite_rock', 'favorite_paper', 'favorite_scissors']
      for (let i = 0; i < 3; i++) {
        const share = this.unigram[i] / uniSum
        if (share >= 0.54) consider(kinds[i], share, uniSum)
      }
    }

    // 2) Global transition habits: repeating the same sign or cycling R->P->S->R / S->P->R->S.
    // Checked before outcome-specific shifts so a pure cycler is called out as a cycler.
    const o1Sum = rowSum(this.order1[0]) + rowSum(this.order1[1]) + rowSum(this.order1[2])
    if (o1Sum >= 6) {
      const diag = this.order1[0][0] + this.order1[1][1] + this.order1[2][2]
      const diagShare = diag / o1Sum
      if (diagShare >= 0.60) consider('repeat_often', diagShare, o1Sum)

      const fwd = this.order1[0][1] + this.order1[1][2] + this.order1[2][0]
      const rev = this.order1[0][2] + this.order1[2][1] + this.order1[1][0]
      const cycleShare = Math.max(fwd, rev) / o1Sum
      if (cycleShare >= 0.62) consider('cycle_rps', cycleShare, o1Sum)
    }

    // 3) Repeats after winning (classic win-stay habit).
    const winRow = this.outcomeShift[0]
    const winSum = rowSum(winRow)
    if (winSum >= 3.5) {
      const stayShare = winRow[0] / winSum
      if (stayShare >= 0.68) consider('repeat_after_win', stayShare, winSum)
    }

    // 4) Always switches in a consistent direction after losing (classic lose-shift habit).
    const lossRow = this.outcomeShift[1]
    const lossSum = rowSum(lossRow)
    if (lossSum >= 3.5) {
      const shiftShare = (lossRow[1] + lossRow[2]) / lossSum
      const domShift = Math.max(lossRow[1], lossRow[2]) / lossSum
      if (domShift >= 0.65 && shiftShare >= 0.85) consider('shift_after_loss', domShift, lossSum)
    }

    return best
  }

  exportSnapshot(): RpsLearnerSnapshot {
    const round3 = (n: number) => Number(clamp(n, 0, MAX_COUNT).toFixed(3))
    const copy3 = (t: Triple): [number, number, number] => [round3(t[0]), round3(t[1]), round3(t[2])]
    return {
      version: RPS_STORAGE_VERSION,
      totalRounds: this.totalRounds,
      totalMatches: this.totalMatches,
      pipWins: this.pipWins,
      playerWins: this.playerWins,
      draws: this.draws,
      unigram: copy3(this.unigram),
      order1: [copy3(this.order1[0]), copy3(this.order1[1]), copy3(this.order1[2])],
      order2: this.order2.map(copy3),
      outcomeShift: [copy3(this.outcomeShift[0]), copy3(this.outcomeShift[1]), copy3(this.outcomeShift[2])],
      weights: [
        Number(this.weights[0].toFixed(3)),
        Number(this.weights[1].toFixed(3)),
        Number(this.weights[2].toFixed(3)),
        Number(this.weights[3].toFixed(3)),
      ],
    }
  }

  importSnapshot(raw: unknown): boolean {
    const clean = sanitizeLearnerSnapshot(raw)
    if (!clean) return false
    this.totalRounds = clean.totalRounds
    this.totalMatches = clean.totalMatches
    this.pipWins = clean.pipWins
    this.playerWins = clean.playerWins
    this.draws = clean.draws
    this.unigram = [...clean.unigram]
    this.order1 = [[...clean.order1[0]], [...clean.order1[1]], [...clean.order1[2]]]
    this.order2 = clean.order2.map(r => [...r] as Triple)
    this.outcomeShift = [[...clean.outcomeShift[0]], [...clean.outcomeShift[1]], [...clean.outcomeShift[2]]]
    this.weights = [...clean.weights]
    return true
  }
}

export function createRpsLearner(initial?: unknown): RpsLearner {
  return new RpsLearner(initial)
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage
  } catch {
    // Private mode or blocked storage access.
  }
  return null
}

/** Loads and validates saved RPS counts without ever throwing. */
export function loadRpsLearner(storage: StorageLike | null = defaultStorage()): RpsLearner {
  const learner = new RpsLearner()
  if (!storage) return learner
  try {
    const raw = storage.getItem(RPS_STORAGE_KEY)
    if (!raw || raw.length > MAX_STORAGE_BYTES) return learner
    const parsed: unknown = JSON.parse(raw)
    learner.importSnapshot(parsed)
  } catch {
    // Corrupt JSON or blocked storage: start fresh in memory without erasing unknown external data.
  }
  return learner
}

/** Saves bounded numeric counts; survives full or missing storage silently. */
export function saveRpsLearner(
  learner: RpsLearner,
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!storage) return false
  try {
    const serialized = JSON.stringify(learner.exportSnapshot())
    if (serialized.length > MAX_STORAGE_BYTES) return false
    storage.setItem(RPS_STORAGE_KEY, serialized)
    return true
  } catch {
    return false
  }
}
