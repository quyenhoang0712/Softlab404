import type { Hand, Point } from '../hands'

export type GestureId = 'SGP-001' | 'SGP-003' | 'SGP-004' | 'SGP-005' | 'SGP-006' | (string & {})

export type GesturePhase =
  | 'IDLE'
  | 'DETECTED'
  | 'CHARGING'
  | 'CONFIRMED'
  | 'EXECUTED'
  | 'COOLDOWN'

export type MotionDirection = 'stationary' | 'up' | 'down' | 'left' | 'right'

export interface FingerFeature {
  readonly straight: boolean
  readonly curled: boolean
  readonly pipAngle: number
  readonly dipAngle: number
  readonly normalizedReach: number
}

export interface HandMotion {
  readonly speed: number
  readonly dx: number
  readonly dy: number
  readonly direction: MotionDirection
}

export interface HandFeatures {
  readonly hand: Hand
  readonly handedness: 'Left' | 'Right' | '?'
  readonly score: number
  readonly palmScale: number
  readonly center: Point
  readonly landmarkVisibility: number
  readonly fingers: {
    readonly thumb: FingerFeature
    readonly index: FingerFeature
    readonly middle: FingerFeature
    readonly ring: FingerFeature
    readonly pinky: FingerFeature
  }
  readonly normalizedTipDistances: {
    readonly thumbToIndex: number
    readonly indexToMiddle: number
    readonly thumbToPinky: number
  }
  readonly motion: HandMotion
  readonly poseStability: number
}

export interface GestureCommandTarget {
  readonly id: string
  readonly payload: Record<string, unknown>
}

export interface GestureDefinition {
  readonly id: GestureId
  readonly name: string
  readonly enabled: boolean
  readonly requiredHands: number
  readonly requiredPose: (hands: readonly HandFeatures[]) => HandFeatures | null
  readonly motionCondition?: (owner: HandFeatures) => boolean
  readonly holdDurationMs: number
  readonly confidenceThreshold: number
  readonly minStability?: number
  readonly cooldownMs: number
  readonly maxGapMs: number
  readonly cancelCondition?: (hands: readonly HandFeatures[], owner: HandFeatures | null) => boolean
  readonly priority: number
  readonly targetCommand?: GestureCommandTarget
}

export interface GestureSnapshot {
  readonly activeId: GestureId | null
  readonly activeName: string | null
  readonly phase: GesturePhase
  readonly progress: number
  readonly elapsedMs: number
  readonly handLabel: 'Left' | 'Right' | '?'
  readonly cooldownRemainingMs: number
  readonly lastConfirmedId: GestureId | null
  readonly lastExecutedId: GestureId | null
  readonly lastReason: string
}
