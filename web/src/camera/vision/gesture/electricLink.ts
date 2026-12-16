import { clamp, lerp, type Point } from '../hands'
import type { DualPinchMetrics, PinchEndReason } from './pinch'

export type ElectricLinkPhase = 'IDLE' | 'LINKED' | 'FADING'

export const ELECTRIC_BURST_MS = 280
export const ELECTRIC_FADE_MS = 320

export interface ElectricLinkRenderState {
  readonly phase: ElectricLinkPhase
  readonly left: Point
  readonly right: Point
  readonly midpoint: Point
  readonly distance: number
  readonly intensity: number
  readonly burstProgress: number // 0..1 during initial contact discharge, >1 afterwards
  readonly fadeAlpha: number // 1 while LINKED, 1->0 while FADING
  readonly activeSince: number
}

export interface ElectricLinkTransition {
  readonly kind: 'started' | 'ended'
  readonly reason?: PinchEndReason
  readonly durationMs?: number
  readonly timestamp: number
}

/**
 * SGP-006 ELECTRIC_LINK controller built on top of SGP-005 DUAL_PINCH.
 * - Activates when both pinch anchors touch (distance <= contact threshold).
 * - Triggers a short outward discharge burst on contact.
 * - Stays linked as anchors separate until either pinch is released or tracking is lost.
 * - Fades out smoothly over ELECTRIC_FADE_MS on release or tracking loss.
 */
export class ElectricLinkController {
  private phase: ElectricLinkPhase = 'IDLE'
  private activeSince = 0
  private fadeStartedAt = 0
  private lastLeft: Point = { x: 0, y: 0 }
  private lastRight: Point = { x: 0, y: 0 }
  private lastDistance = 0

  getPhase(): ElectricLinkPhase {
    return this.phase
  }

  observe(
    dual: DualPinchMetrics | null,
    avgPalmWidth: number,
    now: number,
    endReason: PinchEndReason = 'released',
  ): ElectricLinkTransition | null {
    if (dual) {
      this.lastLeft = dual.left.position
      this.lastRight = dual.right.position
      this.lastDistance = dual.distance

      if (this.phase !== 'LINKED') {
        const touchThreshold = Math.max(0.048, avgPalmWidth * 0.52)
        if (dual.distance <= touchThreshold) {
          this.phase = 'LINKED'
          this.activeSince = now
          return { kind: 'started', timestamp: now }
        }
      }
      return null
    }

    // DUAL_PINCH ended while LINKED -> begin smooth fade-out
    if (this.phase === 'LINKED') {
      const durationMs = Math.max(0, now - this.activeSince)
      this.phase = 'FADING'
      this.fadeStartedAt = now
      return { kind: 'ended', reason: endReason, durationMs, timestamp: now }
    }

    this.tick(now)
    return null
  }

  tick(now: number): void {
    if (this.phase === 'FADING' && now - this.fadeStartedAt >= ELECTRIC_FADE_MS) {
      this.phase = 'IDLE'
    }
  }

  reset(now = Date.now(), reason: PinchEndReason = 'reset'): ElectricLinkTransition | null {
    const wasLinked = this.phase === 'LINKED'
    const durationMs = wasLinked ? Math.max(0, now - this.activeSince) : 0
    this.phase = 'IDLE'
    this.activeSince = 0
    this.fadeStartedAt = 0
    return wasLinked ? { kind: 'ended', reason, durationMs, timestamp: now } : null
  }

  getRenderState(now: number): ElectricLinkRenderState | null {
    this.tick(now)
    if (this.phase === 'IDLE') return null

    const fadeAlpha =
      this.phase === 'FADING'
        ? clamp(1 - (now - this.fadeStartedAt) / ELECTRIC_FADE_MS, 0, 1)
        : 1
    if (fadeAlpha <= 0) return null

    const burstProgress = Math.max(0, (now - this.activeSince) / ELECTRIC_BURST_MS)
    // Intensity rises cleanly as anchors separate, saturating smoothly at ~0.65 frame-height units
    const distanceFactor = clamp((this.lastDistance - 0.03) / 0.55, 0.25, 1)
    const intensity = clamp(distanceFactor * fadeAlpha, 0, 1)

    return {
      phase: this.phase,
      left: this.lastLeft,
      right: this.lastRight,
      midpoint: lerp(this.lastLeft, this.lastRight, 0.5),
      distance: this.lastDistance,
      intensity,
      burstProgress,
      fadeAlpha,
      activeSince: this.activeSince,
    }
  }
}
