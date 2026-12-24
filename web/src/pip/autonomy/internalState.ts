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
  energy: number           // [0, 1] depletes with motion/play, recovers during rest/sleep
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

/**
 * Recovers energy based on elapsed offline time since last interaction.
 * Returning after a long absence (>= 10 min) restores energy to full (1.0).
 */
export function recoverOfflineEnergy(energy: number, lastInteractionMs: number, nowMs = Date.now()): number {
  if (lastInteractionMs <= 0 || nowMs <= lastInteractionMs) return clamp01(energy)
  const awayMin = (nowMs - lastInteractionMs) / 60_000
  if (awayMin >= 10) return 1
  return clamp01(energy + awayMin * 0.1)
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
   * Advances internal state organically over elapsed time `dtSec`.
   */
  tick(dtSec: number, params: { isSleeping: boolean; isMoving: boolean; isCharging?: boolean; idleSec: number }): PipInternalState {
    const dtMin = Math.min(1, Math.max(0, dtSec / 60))
    const s = this.state

    s.anger = clamp01(s.anger - dtMin * 3)
    if (params.isSleeping || params.isCharging) {
      s.energy = clamp01(s.energy + dtMin * 0.34)
      if (params.isSleeping) s.attention = clamp01(s.attention - dtMin * 0.12)
      s.boredom = clamp01(s.boredom - dtMin * 0.14)
    } else if (params.isMoving) {
      // Gentle slow drain while walking/playing
      s.energy = clamp01(s.energy - dtMin * 0.07)
      s.curiosity = clamp01(s.curiosity - dtMin * 0.08)
      s.boredom = clamp01(s.boredom - dtMin * 0.12)
    } else {
      // Gentle resting recovery when standing still
      s.energy = clamp01(s.energy + dtMin * 0.05)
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
        s.energy = clamp01(s.energy + 0.04)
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
        s.energy = clamp01(s.energy - 0.06)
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
        s.energy = clamp01(s.energy - 0.01)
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
        s.energy = clamp01(s.energy - 0.02)
        break
      case 'workspace_long':
        s.energy = clamp01(s.energy - 0.10)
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
        s.energy = clamp01(s.energy - 0.08)
        s.playfulness = clamp01(s.playfulness - 0.04)
        break
      case 'lighting_day':
        s.energy = clamp01(s.energy + 0.04)
        s.attention = clamp01(s.attention + 0.06)
        break
      case 'suggestion_dismiss':
        s.boredom = clamp01(s.boredom + 0.14)
        s.socialPreference = clamp01(s.socialPreference - 0.05)
        break
      case 'mischief_effort':
        s.energy = clamp01(s.energy - 0.12)
        s.boredom = clamp01(s.boredom - 0.20)
        s.playfulness = clamp01(s.playfulness + 0.05)
        break
      case 'mischief_knock':
        s.energy = clamp01(s.energy - 0.08)
        s.boredom = clamp01(s.boredom - 0.28)
        s.playfulness = clamp01(s.playfulness + 0.08)
        s.curiosity = clamp01(s.curiosity + 0.08)
        break
      case 'mischief_zap':
        s.energy = clamp01(s.energy - 0.24)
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
        s.energy = clamp01(s.energy + 0.18)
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
        this.state[key] = clamp01(d[key]!)
      }
    }
    return true
  }
}
