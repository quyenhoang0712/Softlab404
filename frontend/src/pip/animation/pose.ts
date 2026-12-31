import type { PipPose } from '../types'

export type NumericPoseKey = Exclude<keyof PipPose, 'mlOverlay'>

export const NUMERIC_POSE_KEYS: readonly NumericPoseKey[] = [
  'bodyX',
  'bodyY',
  'bodyRotate',
  'bodyScaleX',
  'bodyScaleY',
  'bodyOpacity',
  'leftEarRotate',
  'leftEarY',
  'rightEarRotate',
  'rightEarY',
  'leftEyeX',
  'leftEyeY',
  'leftEyeScaleX',
  'leftEyeScaleY',
  'leftEyeRotate',
  'leftEyeSquint',
  'rightEyeX',
  'rightEyeY',
  'rightEyeScaleX',
  'rightEyeScaleY',
  'rightEyeRotate',
  'rightEyeSquint',
  'leftFootX',
  'leftFootY',
  'leftFootRotate',
  'rightFootX',
  'rightFootY',
  'rightFootRotate',
  'eyeScanProgress',
  'pixelScatter',
  'glitchOffset',
] as const

export function createNeutralPose(): PipPose {
  return {
    bodyX: 0,
    bodyY: 0,
    bodyRotate: 0,
    bodyScaleX: 1,
    bodyScaleY: 1,
    bodyOpacity: 1,

    leftEarRotate: 0,
    leftEarY: 0,
    rightEarRotate: 0,
    rightEarY: 0,

    leftEyeX: 0,
    leftEyeY: 0,
    leftEyeScaleX: 1,
    leftEyeScaleY: 1,
    leftEyeRotate: 0,
    leftEyeSquint: 0,

    rightEyeX: 0,
    rightEyeY: 0,
    rightEyeScaleX: 1,
    rightEyeScaleY: 1,
    rightEyeRotate: 0,
    rightEyeSquint: 0,

    leftFootX: 0,
    leftFootY: 0,
    leftFootRotate: 0,
    rightFootX: 0,
    rightFootY: 0,
    rightFootRotate: 0,

    eyeScanProgress: 0,
    pixelScatter: 0,
    glitchOffset: 0,
    mlOverlay: 'none',
  }
}

export function withPose(overrides: Partial<PipPose>): PipPose {
  return { ...createNeutralPose(), ...overrides }
}
