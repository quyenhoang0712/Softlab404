import type { PipAnimationId } from '../types'

/**
 * Phase 9: Tutor State -> PIP Animation Engine mapping.
 * Tied strictly to real tutor lifecycle events (never fakes inference or training).
 */
export type PipTutorAnimationState =
  | 'listening'
  | 'understanding'
  | 'thinking'
  | 'explaining'
  | 'correcting'
  | 'demonstrating'
  | 'learning'
  | 'encouraging'
  | 'celebrating'
  | 'waiting'
  | 'sleeping'

export const TUTOR_STATE_TO_ANIMATION: Record<PipTutorAnimationState, PipAnimationId> = {
  listening: 'cursor_tracking',
  understanding: 'curious',
  thinking: 'thinking',
  explaining: 'learning',
  correcting: 'head_tilt',
  demonstrating: 'scanning',
  learning: 'training',
  encouraging: 'happy',
  celebrating: 'celebration',
  waiting: 'idle',
  sleeping: 'sleep',
}
