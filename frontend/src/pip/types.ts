export const PIP_ANIMATION_IDS = [
  'idle',
  'breathing',
  'blinking',
  'double_blink',
  'peek',
  'jump',
  'bounce',
  'landing',
  'cursor_tracking',
  'head_tilt',
  'curious',
  'walking',
  'running',
  'hiding',
  'thinking',
  'processing',
  'scanning',
  'happy',
  'confused',
  'surprised',
  'angry',
  'sleep',
  'wake_up',
  'yawn',
  'dance',
  'celebration',
  'greeting',
  'pixel_disintegration',
  'pixel_reconstruction',
  'learning',
  'prediction',
  'error_recovery',
  'training',
  'model_update',
  'climbing',
  'sliding',
  'hanging',
  'sitting',
  'crawling',
  'corner_turn',
  'falling_recovery',
  // Shared with 3D PIP (BUDDY_MOVE_IDS in scene/buddyMoves.ts)
  'twirl',
  'wiggle',
  'clap',
  'hum',
  'backflip',
  'jumping_jacks',
  'robot_dance',
  'victory',
  'peekaboo',
  'toe_circle',
  'stomp',
  'hmph',
  'kick_pebble',
  'slump',
  'big_stretch',
  'look_out',
  'scratch_head',
  'sneeze',
] as const

export type PipAnimationId = (typeof PIP_ANIMATION_IDS)[number]

export type PipMlOverlayMode =
  | 'none'
  | 'training'
  | 'inference'
  | 'prediction'
  | 'learning'
  | 'error'
  | 'update'

export type PipThemeMode = 'day' | 'night'

export interface PipPose {
  bodyX: number
  bodyY: number
  bodyRotate: number
  bodyScaleX: number
  bodyScaleY: number
  bodyOpacity: number

  leftEarRotate: number
  leftEarY: number
  rightEarRotate: number
  rightEarY: number

  leftEyeX: number
  leftEyeY: number
  leftEyeScaleX: number
  leftEyeScaleY: number
  leftEyeRotate: number
  leftEyeSquint: number

  rightEyeX: number
  rightEyeY: number
  rightEyeScaleX: number
  rightEyeScaleY: number
  rightEyeRotate: number
  rightEyeSquint: number

  leftFootX: number
  leftFootY: number
  leftFootRotate: number
  rightFootX: number
  rightFootY: number
  rightFootRotate: number

  eyeScanProgress: number
  pixelScatter: number
  glitchOffset: number
  mlOverlay: PipMlOverlayMode
}

export type PipActionArmId =
  | 'quiet_observe'
  | 'curious_react'
  | 'playful_cheer'
  | 'assist_suggest'
  | 'scan_focus'
  | 'rest_nap'

export const PIP_ACTION_ARMS: readonly PipActionArmId[] = [
  'quiet_observe',
  'curious_react',
  'playful_cheer',
  'assist_suggest',
  'scan_focus',
  'rest_nap',
] as const

export const PIP_FEATURE_NAMES = [
  'interactionRate',
  'sessionDuration',
  'idleRatio',
  'cmdExploration',
  'cmdNavigation',
  'cmdPip',
  'acceptanceRate',
  'timeOfDay',
] as const

type PipFeatureName = (typeof PIP_FEATURE_NAMES)[number]

export interface PipArmScore {
  arm: PipActionArmId
  expectedReward: number
  uncertaintyBonus: number
  ucbScore: number
  pulls: number
  meanReward: number
}

export interface PipCommandPrediction {
  command: string
  probability: number
  reason: 'markov' | 'frequency' | 'prior'
}

export interface PipPredictionResult {
  chosenArm: PipActionArmId
  armScores: PipArmScore[]
  suggestedCommand: PipCommandPrediction | null
  contextVector: number[]
  timestamp: number
}

export interface PipRewardEntry {
  timestamp: number
  /** The action it was for; null when PIP had done nothing of its own just before. */
  arm: PipActionArmId | null
  reward: number
  source:
    | 'explicit_positive'
    | 'explicit_negative'
    | 'suggestion_accepted'
    | 'suggestion_dismissed'
    | 'suggestion_ignored'
    | 'interaction_click'
    | 'hidden_penalty'
}

export interface PipLearningEvent {
  timestamp: number
  type: 'feedback' | 'command' | 'reset'
  detail: string
  rewardDelta?: number
  sampleCount: number
}

export interface PipModelSnapshot {
  architecture: string
  modelVersion: string
  storageBackend: 'indexeddb' | 'localstorage' | 'memory'
  featureDim: number
  armCount: number
  alpha: number
  lambda: number
  sampleCount: number
  cumulativeReward: number
  meanReward: number
  suggestionsShown: number
  suggestionsAccepted: number
  suggestionsDismissed: number
  acceptanceRate: number
  featureNames: readonly PipFeatureName[]
  lastFeatureVector: number[]
  armScores: PipArmScore[]
  actionDistribution: Record<PipActionArmId, number>
  rewardHistory: PipRewardEntry[]
  learningHistory: PipLearningEvent[]
  maturityProgress: number
  lastPrediction: PipPredictionResult | null
  parameterL2Norm: number
}
