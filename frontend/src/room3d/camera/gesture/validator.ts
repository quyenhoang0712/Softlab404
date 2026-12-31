import type { GestureDefinition, HandFeatures } from './types'

export interface ValidationOutcome {
  valid: boolean
  reason?: string
}

const MIN_PALM_SCALE = 0.035
const MIN_LANDMARK_VISIBILITY = 0.9

export function validateGestureCandidate(
  def: GestureDefinition,
  hands: readonly HandFeatures[],
  owner: HandFeatures | null,
): ValidationOutcome {
  if (!def.enabled) return { valid: false, reason: 'gesture_disabled' }
  if (hands.length < def.requiredHands) return { valid: false, reason: 'insufficient_hands' }
  if (!owner) return { valid: false, reason: 'pose_mismatch' }
  if (owner.handedness === '?') return { valid: false, reason: 'unknown_handedness' }
  if (owner.score < def.confidenceThreshold) return { valid: false, reason: 'low_confidence' }
  if (owner.palmScale < MIN_PALM_SCALE) return { valid: false, reason: 'hand_too_small' }
  if (owner.landmarkVisibility < MIN_LANDMARK_VISIBILITY) return { valid: false, reason: 'partial_landmarks' }
  const minStability = def.minStability ?? 0.35
  if (owner.poseStability < minStability) return { valid: false, reason: 'unstable_pose' }
  if (def.motionCondition && !def.motionCondition(owner)) return { valid: false, reason: 'motion_mismatch' }
  if (def.cancelCondition && def.cancelCondition(hands, owner)) return { valid: false, reason: 'cancelled_by_condition' }
  return { valid: true }
}
