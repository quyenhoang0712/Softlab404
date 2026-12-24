import type { PipPose } from '../types'

export const PIP_EXPRESSION_IDS = [
  'neutral', 'angry', 'rage', 'smug', 'sleeping', 'embarrassed',
  'happy',
  'curious',
  'confused',
  'surprised',
  'sleepy',
  'thinking',
  'playful',
  'annoyed',
  'excited',
  'focused',
  'proud',
  'bored',
] as const

export type PipExpressionId = (typeof PIP_EXPRESSION_IDS)[number]

export interface ExpressionDelta {
  bodyRotate?: number
  bodyScaleX?: number
  bodyScaleY?: number
  leftEarRotate?: number
  rightEarRotate?: number
  leftEyeScaleX?: number
  leftEyeScaleY?: number
  leftEyeRotate?: number
  leftEyeSquint?: number
  rightEyeScaleX?: number
  rightEyeScaleY?: number
  rightEyeRotate?: number
  rightEyeSquint?: number
  eyeOffsetY?: number
}

// The existing ear channels drive the pixel robot’s articulated arms.
export const PIP_EXPRESSIONS: Record<PipExpressionId, ExpressionDelta> = {
  neutral: {},
  angry: { leftEyeRotate: 22, rightEyeRotate: -22, leftEyeScaleY: -0.48, rightEyeScaleY: -0.48, leftEarRotate: -46, rightEarRotate: 46 },
  rage: { bodyRotate: -5, leftEyeRotate: 32, rightEyeRotate: -32, leftEyeScaleY: -0.65, rightEyeScaleY: -0.65, leftEarRotate: 135, rightEarRotate: -135 },
  smug: { bodyRotate: 5, rightEyeScaleY: -0.64, leftEyeSquint: 0.38, leftEarRotate: -58, rightEarRotate: 58 },
  sleeping: { bodyRotate: 8, leftEyeScaleY: -0.9, rightEyeScaleY: -0.9, leftEarRotate: 9, rightEarRotate: -7 },
  embarrassed: { bodyScaleY: -0.08, bodyRotate: -9, leftEyeScaleY: -0.42, rightEyeScaleY: -0.33, leftEarRotate: -57, rightEarRotate: 18 },
  happy: {
    leftEarRotate: -8,
    rightEarRotate: 8,
    leftEyeSquint: 0.45,
    rightEyeSquint: 0.45,
    bodyScaleX: 0.02,
    bodyScaleY: -0.02,
  },
  curious: {
    bodyRotate: 6,
    leftEarRotate: -14,
    rightEarRotate: 6,
    leftEyeScaleY: 0.12,
    rightEyeScaleY: -0.08,
  },
  confused: {
    bodyRotate: -8,
    leftEarRotate: -16,
    rightEarRotate: -6,
    leftEyeScaleY: 0.14,
    rightEyeScaleY: -0.22,
    leftEyeRotate: -8,
    rightEyeRotate: 10,
  },
  surprised: {
    leftEarRotate: -18,
    rightEarRotate: 18,
    leftEyeScaleX: 0.16,
    leftEyeScaleY: 0.22,
    rightEyeScaleX: 0.16,
    rightEyeScaleY: 0.22,
    bodyScaleX: -0.04,
    bodyScaleY: 0.06,
  },
  sleepy: {
    leftEarRotate: 16,
    rightEarRotate: -16,
    leftEyeScaleY: -0.58,
    rightEyeScaleY: -0.58,
    eyeOffsetY: 1.8,
    bodyScaleX: 0.04,
    bodyScaleY: -0.05,
  },
  thinking: {
    bodyRotate: -5,
    leftEarRotate: -8,
    rightEarRotate: 12,
    leftEyeScaleY: -0.14,
    rightEyeScaleY: -0.04,
    eyeOffsetY: -2.0,
  },
  playful: {
    bodyRotate: 5,
    leftEarRotate: -14,
    rightEarRotate: 14,
    leftEyeSquint: 0.35,
    rightEyeSquint: 0.15,
    rightEyeScaleY: 0.1,
  },
  annoyed: {
    leftEarRotate: 20,
    rightEarRotate: -20,
    leftEyeRotate: 14,
    rightEyeRotate: -14,
    leftEyeScaleY: -0.26,
    rightEyeScaleY: -0.26,
    bodyScaleX: 0.04,
    bodyScaleY: -0.04,
  },
  excited: {
    leftEarRotate: -20,
    rightEarRotate: 20,
    leftEyeScaleY: 0.16,
    rightEyeScaleY: 0.16,
    leftEyeSquint: 0.28,
    rightEyeSquint: 0.28,
    bodyScaleX: -0.03,
    bodyScaleY: 0.05,
  },
  focused: {
    leftEarRotate: 4,
    rightEarRotate: -4,
    leftEyeScaleY: -0.18,
    rightEyeScaleY: -0.18,
    leftEyeScaleX: 0.06,
    rightEyeScaleX: 0.06,
  },
  proud: {
    bodyScaleX: -0.02,
    bodyScaleY: 0.05,
    leftEarRotate: -12,
    rightEarRotate: 12,
    leftEyeSquint: 0.5,
    rightEyeSquint: 0.5,
    eyeOffsetY: -1.2,
  },
  bored: {
    bodyRotate: -4,
    leftEarRotate: 14,
    rightEarRotate: -10,
    leftEyeScaleY: -0.34,
    rightEyeScaleY: -0.34,
    leftEyeSquint: 0.24,
    rightEyeSquint: 0.24,
    eyeOffsetY: 1.4,
    bodyScaleX: 0.03,
    bodyScaleY: -0.04,
  },
}

export function applyExpressionOverlay(pose: PipPose, expression: PipExpressionId): PipPose {
  if (expression === 'neutral') return pose
  const d = PIP_EXPRESSIONS[expression]
  return {
    ...pose,
    bodyRotate: pose.bodyRotate + (d.bodyRotate ?? 0),
    bodyScaleX: Math.max(0.72, Math.min(1.28, pose.bodyScaleX + (d.bodyScaleX ?? 0))),
    bodyScaleY: Math.max(0.72, Math.min(1.28, pose.bodyScaleY + (d.bodyScaleY ?? 0))),
    leftEarRotate: pose.leftEarRotate + (d.leftEarRotate ?? 0),
    rightEarRotate: pose.rightEarRotate + (d.rightEarRotate ?? 0),
    leftEyeScaleX: Math.max(0.5, Math.min(1.4, pose.leftEyeScaleX + (d.leftEyeScaleX ?? 0))),
    leftEyeScaleY: Math.max(0.1, Math.min(1.4, pose.leftEyeScaleY + (d.leftEyeScaleY ?? 0))),
    leftEyeRotate: pose.leftEyeRotate + (d.leftEyeRotate ?? 0),
    leftEyeSquint: Math.max(0, Math.min(0.85, pose.leftEyeSquint + (d.leftEyeSquint ?? 0))),
    rightEyeScaleX: Math.max(0.5, Math.min(1.4, pose.rightEyeScaleX + (d.rightEyeScaleX ?? 0))),
    rightEyeScaleY: Math.max(0.1, Math.min(1.4, pose.rightEyeScaleY + (d.rightEyeScaleY ?? 0))),
    rightEyeRotate: pose.rightEyeRotate + (d.rightEyeRotate ?? 0),
    rightEyeSquint: Math.max(0, Math.min(0.85, pose.rightEyeSquint + (d.rightEyeSquint ?? 0))),
    leftEyeY: pose.leftEyeY + (d.eyeOffsetY ?? 0),
    rightEyeY: pose.rightEyeY + (d.eyeOffsetY ?? 0),
  }
}
