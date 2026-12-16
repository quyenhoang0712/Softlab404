import { clamp, dist, lerp, type Hand, type Point } from '../hands'

export const PINCH_ACTIVATE_THRESHOLD = 0.22
export const PINCH_RELEASE_THRESHOLD = 0.32
export const PINCH_CONFIRM_MS = 100
export const PINCH_MAX_GAP_MS = 260
const DISTANCE_EMA_ALPHA = 0.45

export type PinchEndReason = 'released' | 'tracking_loss' | 'camera_stop' | 'reset'
export type DualPinchPhase = 'IDLE' | 'SINGLE_PINCH' | 'DUAL_PINCH'

export interface PinchAnchor {
  readonly handLabel: 'Left' | 'Right'
  readonly position: Point
  readonly normalizedDistance: number
  readonly activeSince: number
}

export interface DualPinchMetrics {
  readonly left: PinchAnchor
  readonly right: PinchAnchor
  readonly distance: number
  readonly midpoint: Point
  readonly angleRad: number
  readonly angleDeg: number
  readonly activeSince: number
}

export interface DualPinchTransition {
  readonly kind: 'started' | 'ended'
  readonly prevPhase: DualPinchPhase
  readonly nextPhase: DualPinchPhase
  readonly remainingHand: 'Left' | 'Right' | null
  readonly reason?: PinchEndReason
  readonly durationMs?: number
  readonly timestamp: number
}

export interface PinchTransition {
  readonly kind: 'started' | 'ended'
  readonly handLabel: 'Left' | 'Right'
  readonly normalizedDistance: number
  readonly reason?: PinchEndReason
  readonly durationMs?: number
  readonly timestamp: number
}

interface PinchTrackState {
  active: boolean
  smoothedRatio: number
  candidateSince: number | null
  activeSince: number
  lastSeenAt: number
  anchor: Point
}

/**
 * Computes thumb tip (landmark 4) to index fingertip (landmark 8) distance
 * normalized by rotation-robust palm scale (max of palm width 5-17 and 0.72 * palm length 0-9)
 * in frame-height coordinates so side-angle pinches do not collapse the denominator.
 */
export function computePinchRatio(hand: Hand): number {
  const palmWidth = dist(hand.p[5], hand.p[17])
  const palmLength = dist(hand.p[0], hand.p[9])
  const palmScale = Math.max(palmWidth, palmLength * 0.72, 1e-6)
  return dist(hand.p[4], hand.p[8]) / palmScale
}

function isClosedFistFalsePinch(hand: Hand): boolean {
  const p = hand.p
  const indexTipDist = dist(p[8], p[0])
  const indexMcpDist = dist(p[5], p[0])
  // In a tightly curled fist, index tip folds behind/at knuckle radius rather than extending to meet the thumb.
  return indexTipDist < indexMcpDist * 1.05
}

export function isPinchPoseCandidate(hand: Hand): boolean {
  if (hand.label === '?' || hand.score < 0.6 || hand.palm < 0.032) return false
  if (isClosedFistFalsePinch(hand)) return false
  return computePinchRatio(hand) <= PINCH_ACTIVATE_THRESHOLD
}

/**
 * Per-hand independent SGP-004 PINCH tracker with hysteresis (0.22 / 0.32),
 * temporal EMA smoothing, 100ms monotonic confirmation, and low-latency anchor tracking.
 */
export class PinchTracker {
  private tracks = new Map<'Left' | 'Right', PinchTrackState>()
  private dualPhase: DualPinchPhase = 'IDLE'
  private dualSince = 0
  private pendingDualTransitions: DualPinchTransition[] = []

  private syncDualPhase(now: number, endedReason?: PinchEndReason) {
    const left = this.getAnchor('Left')
    const right = this.getAnchor('Right')
    const count = Number(Boolean(left)) + Number(Boolean(right))
    const nextPhase: DualPinchPhase = count === 2 ? 'DUAL_PINCH' : count === 1 ? 'SINGLE_PINCH' : 'IDLE'
    if (nextPhase === this.dualPhase) return

    const prevPhase = this.dualPhase
    this.dualPhase = nextPhase
    if (nextPhase === 'DUAL_PINCH') {
      this.dualSince = now
      this.pendingDualTransitions.push({
        kind: 'started',
        prevPhase,
        nextPhase,
        remainingHand: null,
        timestamp: now,
      })
    } else if (prevPhase === 'DUAL_PINCH') {
      const remainingHand = left ? 'Left' : right ? 'Right' : null
      this.pendingDualTransitions.push({
        kind: 'ended',
        prevPhase,
        nextPhase,
        remainingHand,
        reason: endedReason ?? 'released',
        durationMs: Math.max(0, now - this.dualSince),
        timestamp: now,
      })
      this.dualSince = 0
    }
  }

  consumeDualTransitions(): DualPinchTransition[] {
    if (!this.pendingDualTransitions.length) return []
    const out = this.pendingDualTransitions
    this.pendingDualTransitions = []
    return out
  }

  getDualPhase(): DualPinchPhase {
    return this.dualPhase
  }

  getDualPinchMetrics(): DualPinchMetrics | null {
    const left = this.getAnchor('Left')
    const right = this.getAnchor('Right')
    if (!left || !right) return null
    const distance = dist(left.position, right.position)
    const midpoint = lerp(left.position, right.position, 0.5)
    const angleRad = Math.atan2(right.position.y - left.position.y, right.position.x - left.position.x)
    return {
      left,
      right,
      distance,
      midpoint,
      angleRad,
      angleDeg: (angleRad * 180) / Math.PI,
      activeSince: this.dualSince,
    }
  }

  observe(hands: readonly Hand[], now: number): PinchTransition[] {
    const transitions: PinchTransition[] = []
    const seen = new Set<'Left' | 'Right'>()

    for (const hand of hands) {
      if (hand.label === '?' || hand.score < 0.6 || hand.palm < 0.032) continue
      const label = hand.label
      seen.add(label)

      // Closed fist is treated as open/non-pinch ratio so it can never activate or sustain a false pinch.
      const rawRatio = isClosedFistFalsePinch(hand) ? 1 : computePinchRatio(hand)
      const rawMid = lerp(hand.p[4], hand.p[8], 0.5)
      let track = this.tracks.get(label)

      if (!track || now - track.lastSeenAt > PINCH_MAX_GAP_MS) {
        if (track?.active) {
          transitions.push({
            kind: 'ended',
            handLabel: label,
            normalizedDistance: track.smoothedRatio,
            reason: 'tracking_loss',
            durationMs: Math.max(0, now - track.activeSince),
            timestamp: now,
          })
        }
        track = {
          active: false,
          smoothedRatio: rawRatio,
          candidateSince: rawRatio <= PINCH_ACTIVATE_THRESHOLD ? now : null,
          activeSince: 0,
          lastSeenAt: now,
          anchor: rawMid,
        }
        this.tracks.set(label, track)
      } else {
        const dtSec = Math.max(0.001, (now - track.lastSeenAt) / 1000)
        // Exponential smoothing for ratio (anti-flicker) and fast-tracking smoothing for anchor (low lag)
        track.smoothedRatio = track.smoothedRatio * (1 - DISTANCE_EMA_ALPHA) + rawRatio * DISTANCE_EMA_ALPHA
        const anchorAlpha = clamp(1 - Math.exp(-2 * Math.PI * 18 * dtSec), 0.35, 0.92)
        track.anchor = lerp(track.anchor, rawMid, anchorAlpha)
        track.lastSeenAt = now
      }

      if (!track.active) {
        if (track.smoothedRatio <= PINCH_ACTIVATE_THRESHOLD) {
          track.candidateSince ??= now
          if (now - track.candidateSince >= PINCH_CONFIRM_MS) {
            track.active = true
            track.activeSince = now
            track.anchor = rawMid
            transitions.push({
              kind: 'started',
              handLabel: label,
              normalizedDistance: Number(track.smoothedRatio.toFixed(4)),
              timestamp: now,
            })
          }
        } else {
          track.candidateSince = null
        }
      } else if (track.smoothedRatio >= PINCH_RELEASE_THRESHOLD) {
        track.active = false
        track.candidateSince = null
        transitions.push({
          kind: 'ended',
          handLabel: label,
          normalizedDistance: Number(track.smoothedRatio.toFixed(4)),
          reason: 'released',
          durationMs: Math.max(0, now - track.activeSince),
          timestamp: now,
        })
      }
    }

    // Check for tracking loss on unseen hands
    for (const [label, track] of Array.from(this.tracks.entries())) {
      if (seen.has(label)) continue
      if (now - track.lastSeenAt > PINCH_MAX_GAP_MS) {
        if (track.active) {
          transitions.push({
            kind: 'ended',
            handLabel: label,
            normalizedDistance: Number(track.smoothedRatio.toFixed(4)),
            reason: 'tracking_loss',
            durationMs: Math.max(0, now - track.activeSince),
            timestamp: now,
          })
        }
        this.tracks.delete(label)
      }
    }

    const endReason = transitions.find(t => t.kind === 'ended')?.reason
    this.syncDualPhase(now, endReason)
    return transitions
  }

  tick(now: number): PinchTransition[] {
    const transitions: PinchTransition[] = []
    for (const [label, track] of Array.from(this.tracks.entries())) {
      if (now - track.lastSeenAt > PINCH_MAX_GAP_MS) {
        if (track.active) {
          transitions.push({
            kind: 'ended',
            handLabel: label,
            normalizedDistance: Number(track.smoothedRatio.toFixed(4)),
            reason: 'tracking_loss',
            durationMs: Math.max(0, now - track.activeSince),
            timestamp: now,
          })
        }
        this.tracks.delete(label)
      }
    }
    this.syncDualPhase(now, 'tracking_loss')
    return transitions
  }

  getAnchor(label: 'Left' | 'Right' | '?'): PinchAnchor | null {
    if (label === '?') return null
    const track = this.tracks.get(label)
    if (!track || !track.active) return null
    return {
      handLabel: label,
      position: track.anchor,
      normalizedDistance: track.smoothedRatio,
      activeSince: track.activeSince,
    }
  }

  isPinching(label: 'Left' | 'Right' | '?'): boolean {
    if (label === '?') return false
    return Boolean(this.tracks.get(label)?.active)
  }

  getActiveAnchors(): PinchAnchor[] {
    const out: PinchAnchor[] = []
    for (const label of ['Left', 'Right'] as const) {
      const a = this.getAnchor(label)
      if (a) out.push(a)
    }
    return out
  }

  reset(now = Date.now(), reason: PinchEndReason = 'reset'): PinchTransition[] {
    const transitions: PinchTransition[] = []
    for (const [label, track] of this.tracks.entries()) {
      if (track.active) {
        transitions.push({
          kind: 'ended',
          handLabel: label,
          normalizedDistance: Number(track.smoothedRatio.toFixed(4)),
          reason,
          durationMs: Math.max(0, now - track.activeSince),
          timestamp: now,
        })
      }
    }
    this.tracks.clear()
    this.syncDualPhase(now, reason)
    return transitions
  }
}
