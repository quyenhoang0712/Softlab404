/**
 * Phase 3: PIP Internal State & Personality Variables.
 *
 * IMPORTANT DISTINCTION:
 * These 8 variables model simulated behavioral disposition (personality state)
 * driven by time, context, and interactions. They are strictly separated from
 * learned ML parameters (LinUCB matrices, BKT probabilities, Markov counts)
 * and do NOT represent consciousness or real emotions.
 */

export interface PipInternalState {
  irritability: number
  patience: number
  anger: number
  energy: number           // [0, 1] PIP's battery: drains while awake, charges only in the dock or asleep
  boredom: number          // [0, 1] rises during long idle or repetitive actions, drops on novelty/play
  curiosity: number        // [0, 1] rises when idle/exploring new events, settles after exploring
  attention: number        // [0, 1] rises when user types/clicks/hovers, decays during long idle
  familiarity: number      // [0, 1] grows gradually with cumulative positive interactions
  playfulness: number      // [0, 1] rises with pats/games/energy, drops when tired or annoyed
  confidence: number       // [0, 1] rises with successful guidance & BKT progress, dips on errors
  helpfulness: number      // [0, 1] rises when user asks/errs, relaxes when user is proficient
  socialPreference: number // [0, 1] adapts gently to user engagement vs hide/dismiss signals
}

export const DEFAULT_INTERNAL_STATE: PipInternalState = {
  energy: 0.82,
  boredom: 0.15,
  irritability: 0.70,
  patience: 0.40,
  anger: 0,
  curiosity: 0.90,
  attention: 0.55,
  familiarity: 0.22,
  playfulness: 0.85,
  confidence: 0.85,
  helpfulness: 0.95,
  socialPreference: 0.56,
}

export type PipInteractionKind =
  | 'click'
  | 'head_pat'
  | 'hover'
  | 'poke_spam'
  | 'hide'
  | 'return_wake'
  | 'command_ok'
  | 'command_err'
  | 'lesson_pass'
  | 'feedback_pos'
  | 'feedback_neg'
  | 'room_enter'
  | 'workspace_new'
  | 'workspace_repeat'
  | 'workspace_long'
  | 'camera_start'
  | 'camera_stop'
  | 'gesture_ok'
  | 'lighting_night'
  | 'lighting_day'
  | 'suggestion_dismiss'
  | 'mischief_effort'
  | 'mischief_knock'
  | 'mischief_zap'
  | 'mischief_righted'
  | 'nap_rest'
  | 'pip_command'

function clamp01(v: number): number {
  return Number(Math.max(0, Math.min(1, v)).toFixed(4))
}

/** Energy is not rounded: a few seconds' drain is smaller than four decimals can hold. */
const clampEnergy = (v: number) => Math.max(0, Math.min(1, v))

/** PIP's battery, as shares of a full charge. */
export const PIP_BATTERY = {
  /** Awake and still: 0.5% a minute. */
  idlePerMin: 0.005,
  /** Walking, playing, up to mischief: 3% a minute. */
  activePerMin: 0.03,
  /** In the dock or asleep: 20% to full in 8 minutes. */
  chargePerMin: 0.1,
  /** Away from the page: empty to full in 5 hours. */
  awayPerMin: 1 / 300,
  /** Below this PIP is running low (complains & walks slower). */
  low: 0.2,
  /** Below this PIP automatically returns to its dock and charges until full. */
  critical: 0.1,
} as const

/** The energy after time away from the page (closed, or its tab hidden): it comes back over hours. */
export function recoverOfflineEnergy(energy: number, leftAtMs: number, nowMs = Date.now()): number {
  const safeEnergy = Number.isFinite(energy) ? energy : DEFAULT_INTERNAL_STATE.energy
  if (!Number.isFinite(leftAtMs) || !Number.isFinite(nowMs) || leftAtMs <= 0 || nowMs <= leftAtMs) {
    return clampEnergy(safeEnergy)
  }
  return clampEnergy(safeEnergy + ((nowMs - leftAtMs) / 60_000) * PIP_BATTERY.awayPerMin)
}

export class PipInternalStateController {
  private state: PipInternalState

  constructor(initial?: Partial<PipInternalState>) {
    this.state = { ...DEFAULT_INTERNAL_STATE, ...initial }
  }

  getState(): PipInternalState {
    return { ...this.state }
  }

  /**
   * Drains or charges the battery over `dtSec`: the only thing that moves it with time.
   * `activityRate` scales active drain (e.g. 1 walking, 1.5 running/antics).
   */
  tickEnergy(dtSec: number, { isCharging, isMoving, activityRate = 1 }: { isCharging: boolean; isMoving: boolean; activityRate?: number }): number {
    const rate = Math.max(0.5, Math.min(2.5, activityRate))
    const perMin = isCharging ? PIP_BATTERY.chargePerMin : -(isMoving ? PIP_BATTERY.activePerMin * rate : PIP_BATTERY.idlePerMin)
    this.state.energy = clampEnergy(this.state.energy + (Math.max(0, dtSec) / 60) * perMin)
    return this.state.energy
  }

  /**
   * Advances the rest of the internal state over elapsed time `dtSec` (energy has its own clock, tickEnergy).
   */
  tick(dtSec: number, params: { isSleeping: boolean; isMoving: boolean; isCharging?: boolean; idleSec: number }): PipInternalState {
    const dtMin = Math.min(1, Math.max(0, dtSec / 60))
    const s = this.state

    s.anger = clamp01(s.anger - dtMin * 3)
    if (params.isSleeping || params.isCharging) {
      if (params.isSleeping) s.attention = clamp01(s.attention - dtMin * 0.12)
      s.boredom = clamp01(s.boredom - dtMin * 0.14)
    } else if (params.isMoving) {
      s.curiosity = clamp01(s.curiosity - dtMin * 0.08)
      s.boredom = clamp01(s.boredom - dtMin * 0.12)
    } else {
      s.curiosity = clamp01(s.curiosity + dtMin * 0.06)
    }

    if (!params.isSleeping && params.idleSec > 25) {
      s.attention = clamp01(s.attention - dtMin * 0.15)
      s.playfulness = clamp01(s.playfulness - dtMin * 0.05)
      const boredomRate = params.idleSec > 60 ? 0.36 : 0.22
      s.boredom = clamp01(s.boredom + dtMin * boredomRate)
    }

    return this.getState()
  }

  /** What just happened. A bit of play costs a little energy on top of the minutes it takes; nothing here charges. */
  onInteraction(kind: PipInteractionKind): PipInternalState {
    const s = this.state
    switch (kind) {
      case 'click':
        s.attention = clamp01(s.attention + 0.14)
        s.familiarity = clamp01(s.familiarity + 0.03)
        s.playfulness = clamp01(s.playfulness + 0.06)
        s.socialPreference = clamp01(s.socialPreference + 0.04)
        s.boredom = clamp01(s.boredom - 0.18)
        break
      case 'head_pat':
        s.familiarity = clamp01(s.familiarity + 0.06)
        s.playfulness = clamp01(s.playfulness + 0.10)
        s.socialPreference = clamp01(s.socialPreference + 0.07)
        s.boredom = clamp01(s.boredom - 0.26)
        break
      case 'hover':
        s.attention = clamp01(s.attention + 0.05)
        s.curiosity = clamp01(s.curiosity + 0.03)
        s.boredom = clamp01(s.boredom - 0.08)
        break
      case 'poke_spam':
        s.anger = clamp01(s.anger + s.irritability)
        s.playfulness = clamp01(s.playfulness - 0.14)
        s.energy = clampEnergy(s.energy - 0.01)
        s.attention = clamp01(s.attention + 0.12)
        s.curiosity = clamp01(s.curiosity - 0.16)
        s.boredom = clamp01(s.boredom + 0.18)
        break
      case 'hide':
        s.socialPreference = clamp01(s.socialPreference - 0.10)
        s.attention = clamp01(s.attention - 0.15)
        s.boredom = clamp01(s.boredom + 0.08)
        break
      case 'return_wake':
        s.attention = clamp01(s.attention + 0.25)
        s.curiosity = clamp01(s.curiosity + 0.12)
        s.boredom = clamp01(s.boredom - 0.22)
        break
      case 'command_ok':
        s.confidence = clamp01(s.confidence + 0.03)
        s.attention = clamp01(s.attention + 0.04)
        s.playfulness = clamp01(s.playfulness + 0.03)
        s.boredom = clamp01(s.boredom - 0.12)
        s.energy = clampEnergy(s.energy - 0.001)
        break
      case 'command_err':
        s.helpfulness = clamp01(s.helpfulness + 0.12)
        s.attention = clamp01(s.attention + 0.10)
        s.curiosity = clamp01(s.curiosity + 0.06)
        s.boredom = clamp01(s.boredom - 0.12)
        break
      case 'lesson_pass':
        s.confidence = clamp01(s.confidence + 0.10)
        s.familiarity = clamp01(s.familiarity + 0.05)
        s.playfulness = clamp01(s.playfulness + 0.08)
        s.boredom = clamp01(s.boredom - 0.24)
        break
      case 'feedback_pos':
        s.confidence = clamp01(s.confidence + 0.08)
        s.socialPreference = clamp01(s.socialPreference + 0.06)
        s.familiarity = clamp01(s.familiarity + 0.04)
        s.playfulness = clamp01(s.playfulness + 0.06)
        s.boredom = clamp01(s.boredom - 0.20)
        break
      case 'feedback_neg':
        s.confidence = clamp01(s.confidence - 0.12)
        s.playfulness = clamp01(s.playfulness - 0.14)
        s.socialPreference = clamp01(s.socialPreference - 0.08)
        s.boredom = clamp01(s.boredom + 0.18)
        break
      case 'room_enter':
        s.curiosity = clamp01(s.curiosity + 0.16)
        s.attention = clamp01(s.attention + 0.15)
        s.playfulness = clamp01(s.playfulness + 0.06)
        s.boredom = clamp01(s.boredom - 0.25)
        break
      case 'workspace_new':
        s.curiosity = clamp01(s.curiosity + 0.18)
        s.attention = clamp01(s.attention + 0.12)
        s.boredom = clamp01(s.boredom - 0.28)
        break
      case 'workspace_repeat':
        s.boredom = clamp01(s.boredom + 0.14)
        s.curiosity = clamp01(s.curiosity - 0.06)
        s.energy = clampEnergy(s.energy - 0.002)
        break
      case 'workspace_long':
        s.energy = clampEnergy(s.energy - 0.01)
        s.attention = clamp01(s.attention - 0.05)
        s.boredom = clamp01(s.boredom + 0.06)
        break
      case 'camera_start':
        s.curiosity = clamp01(s.curiosity + 0.22)
        s.attention = clamp01(s.attention + 0.18)
        s.boredom = clamp01(s.boredom - 0.30)
        break
      case 'camera_stop':
        s.curiosity = clamp01(s.curiosity - 0.06)
        s.boredom = clamp01(s.boredom + 0.05)
        break
      case 'gesture_ok':
        s.playfulness = clamp01(s.playfulness + 0.10)
        s.curiosity = clamp01(s.curiosity + 0.10)
        s.confidence = clamp01(s.confidence + 0.05)
        s.boredom = clamp01(s.boredom - 0.24)
        break
      case 'lighting_night':
        s.playfulness = clamp01(s.playfulness - 0.04)
        break
      case 'lighting_day':
        s.attention = clamp01(s.attention + 0.06)
        break
      case 'suggestion_dismiss':
        s.boredom = clamp01(s.boredom + 0.14)
        s.socialPreference = clamp01(s.socialPreference - 0.05)
        break
      case 'mischief_effort':
        s.energy = clampEnergy(s.energy - 0.02)
        s.boredom = clamp01(s.boredom - 0.20)
        s.playfulness = clamp01(s.playfulness + 0.05)
        break
      case 'mischief_knock':
        s.energy = clampEnergy(s.energy - 0.02)
        s.boredom = clamp01(s.boredom - 0.28)
        s.playfulness = clamp01(s.playfulness + 0.08)
        s.curiosity = clamp01(s.curiosity + 0.08)
        break
      case 'mischief_zap':
        s.energy = clampEnergy(s.energy - 0.05)
        s.playfulness = clamp01(s.playfulness - 0.16)
        s.boredom = clamp01(s.boredom - 0.18)
        s.curiosity = clamp01(s.curiosity - 0.06)
        break
      case 'mischief_righted':
        s.familiarity = clamp01(s.familiarity + 0.04)
        s.playfulness = clamp01(s.playfulness + 0.10)
        s.boredom = clamp01(s.boredom - 0.16)
        break
      case 'nap_rest':
        s.attention = clamp01(s.attention - 0.14)
        s.boredom = clamp01(s.boredom - 0.16)
        break
      case 'pip_command':
        s.attention = clamp01(s.attention + 0.10)
        s.curiosity = clamp01(s.curiosity + 0.10)
        s.boredom = clamp01(s.boredom - 0.18)
        break
    }
    return this.getState()
  }

  reset(): void {
    this.state = { ...DEFAULT_INTERNAL_STATE }
  }

  importState(raw: unknown): boolean {
    if (!raw || typeof raw !== 'object') return false
    const d = raw as Partial<PipInternalState>
    for (const key of Object.keys(DEFAULT_INTERNAL_STATE) as (keyof PipInternalState)[]) {
      if (typeof d[key] === 'number' && Number.isFinite(d[key])) {
        this.state[key] = key === 'energy' ? clampEnergy(d[key]!) : clamp01(d[key]!)
      }
    }
    return true
  }
}
