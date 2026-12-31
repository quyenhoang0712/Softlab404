import type { PipRewardEntry } from '../types'

export type PipRewardSource = PipRewardEntry['source']

/**
 * Principled, bounded reward table for PIP's online Disjoint LinUCB bandit.
 * All rewards lie strictly in [-1, +1] to keep ridge updates well-conditioned.
 */
const PIP_REWARD_WEIGHTS: Record<PipRewardSource, number> = {
  explicit_positive: 1.0,
  explicit_negative: -1.0,
  suggestion_accepted: 0.85,
  suggestion_dismissed: -0.65,
  suggestion_ignored: -0.30,
  interaction_click: 0.35,
  hidden_penalty: -0.45,
} as const

/**
 * Computes bounded reward with transparent anti-intrusion shaping:
 * If a suggestion is dismissed or ignored while the user is actively typing
 * (interactionRate > 0.5), adds a -0.15 intrusion penalty so LinUCB learns
 * faster to select quiet_observe during focused sessions.
 */
export function computeBoundedReward(
  source: PipRewardSource,
  contextVector?: readonly number[],
): number {
  let base = PIP_REWARD_WEIGHTS[source]
  const interactionRate = contextVector?.[0] ?? 0
  if (
    (source === 'suggestion_dismissed' || source === 'suggestion_ignored') &&
    interactionRate > 0.5
  ) {
    base -= 0.15
  }
  return Number(Math.max(-1, Math.min(1, base)).toFixed(3))
}
