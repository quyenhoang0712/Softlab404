/**
 * Outside-the-game friendly hand watcher for the camera workspace.
 * A wave gets a wave + hello, a thumbs up gets a happy reaction — each at most once
 * every 20 seconds, and never while a game is running or while the visitor is drawing.
 */

import type { HandSign } from './handSigns.ts'

export const FRIENDLY_COOLDOWN_MS = 20_000
/** Brief grace window after drawing/pinching ends so releasing a stroke does not fire a reaction. */
export const POST_DRAW_GRACE_MS = 600

export type FriendlyKind = 'wave' | 'thumbs_up'

export interface FriendlyHandTrigger {
  readonly kind: FriendlyKind
  readonly atMs: number
}

export interface FriendlyObserveInput {
  readonly sign: HandSign
  readonly confidence: number
  readonly isDrawing: boolean
  readonly inGame: boolean
  readonly nowMs: number
}

const MIN_WAVE_CONFIDENCE = 0.65
const MIN_THUMBS_CONFIDENCE = 0.68

export class FriendlyHandReactor {
  private readonly cooldownMs: number
  private readonly postDrawGraceMs: number
  private lastWaveAt = -Infinity
  private lastThumbsAt = -Infinity
  private lastDrawingAt = -Infinity

  constructor(options: { cooldownMs?: number; postDrawGraceMs?: number } = {}) {
    this.cooldownMs = Math.max(1000, options.cooldownMs ?? FRIENDLY_COOLDOWN_MS)
    this.postDrawGraceMs = Math.max(0, options.postDrawGraceMs ?? POST_DRAW_GRACE_MS)
  }

  observe(input: FriendlyObserveInput): FriendlyHandTrigger | null {
    const { sign, confidence, isDrawing, inGame, nowMs } = input
    if (!Number.isFinite(nowMs)) return null

    if (isDrawing) {
      this.lastDrawingAt = nowMs
      return null
    }
    if (inGame) return null
    if (nowMs - this.lastDrawingAt < this.postDrawGraceMs) return null

    if (sign === 'waving' && confidence >= MIN_WAVE_CONFIDENCE) {
      if (nowMs - this.lastWaveAt >= this.cooldownMs) {
        this.lastWaveAt = nowMs
        return { kind: 'wave', atMs: nowMs }
      }
      return null
    }

    if (sign === 'thumbs_up' && confidence >= MIN_THUMBS_CONFIDENCE) {
      if (nowMs - this.lastThumbsAt >= this.cooldownMs) {
        this.lastThumbsAt = nowMs
        return { kind: 'thumbs_up', atMs: nowMs }
      }
      return null
    }

    return null
  }

  reset(): void {
    this.lastWaveAt = -Infinity
    this.lastThumbsAt = -Infinity
    this.lastDrawingAt = -Infinity
  }
}

export function createFriendlyHandReactor(options?: { cooldownMs?: number; postDrawGraceMs?: number }): FriendlyHandReactor {
  return new FriendlyHandReactor(options)
}
